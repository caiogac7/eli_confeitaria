// Consulta pública de NFC-e a partir da URL do QR Code.
//
// Fluxo: recebe a URL lida do QR (ex.:
// https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=chave|2|1|1|hash),
// faz GET simulando navegador real (headers completos, cookies de sessão,
// redirecionamentos validados, retry curto) e extrai do HTML padrão
// SVRS/SEFAZ: emitente, dados da nota e itens (#tabResult).
//
// Limitação real, comprovada em 19/12/2026 com nota verdadeira: a SEFAZ-RJ
// bloqueia IP de datacenter (página de "sigilo fiscal" no consultadfe e
// desafio anti-bot JS no www4). Nenhum header muda isso: o bloqueio é pelo
// IP de origem. Por isso a resposta distingue o bloqueio (campo `bloqueio`)
// e orienta o fallback que funciona no aparelho do usuário: abrir a consulta
// no celular (IP residencial/móvel passa) ou enviar o PDF do DANFE, lido no
// navegador. Não há evasão de CAPTCHA nem rotação de proxy aqui.
//
// Segurança: só portal fiscal .gov.br (anti-SSRF), sem credenciais na URL,
// portas 80/443, redirecionamentos revalidados, cache por chave de acesso
// para não reconsultar a SEFAZ à toa.

import { texto, detectarBloqueio, parseHtmlNfce } from '../public/js/nfce-html.js';

export { detectarBloqueio, parseHtmlNfce };

const TERMOS = ['fazenda', 'sefaz', 'sefa', 'sefin', 'economia', 'receita',
  'nfce', 'nfe', 'portalsped', 'sat', 'dec', 'tributacao', 'svrs', 'sef'];

const HEADERS_NAVEGADOR = {
  'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) ' +
    'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1'
};

// Cache em memória da função (instância quente): chave -> {quando, dados}
const cache = new Map();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function validarUrl(bruta) {
  let u;
  try { u = new URL(String(bruta || '').trim()); } catch { return null; }
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !['80', '443'].includes(u.port)) return null;
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.includes(':') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) || !host.endsWith('.gov.br')) return null;
  return TERMOS.some(t => host.includes(t)) ? u : null;
}

// Extrai os parâmetros do QR Code: p=chave|versao|ambiente|idCSC|hash
// (versão 2) ou p=chave|versao|ambiente|diaEmissao|valor|digest|idCSC|hash (v1).
export function parametrosQr(url) {
  const p = url.searchParams.get('p') || '';
  const partes = p.split('|');
  const chave = (partes[0] || '').replace(/\D/g, '');
  return {
    chave: /^\d{44}$/.test(chave) ? chave : '',
    versao: partes[1] || '',
    ambiente: partes[2] || ''
  };
}

// Para o RJ há dois portais que respondem pela mesma consulta; tentamos o
// endereço do QR e, se ele bloquear, o outro. Demais estados: só a URL dada.
export function montarTentativas(url) {
  const lista = [url.toString()];
  const p = url.searchParams.get('p');
  if (p && /(^|\.)fazenda\.rj\.gov\.br$/i.test(url.hostname)) {
    const q = `?p=${encodeURIComponent(p)}`;
    for (const base of [
      'https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode',
      'http://www4.fazenda.rj.gov.br/consultaNFCe/QRCode'
    ]) {
      const candidato = base + q;
      const jaTem = lista.some(u => {
        const x = new URL(u);
        return x.protocol === new URL(base).protocol && x.hostname === new URL(base).hostname;
      });
      if (!jaTem) lista.push(candidato);
    }
  }
  return lista;
}

const MENSAGENS_BLOQUEIO = {
  ip: 'A SEFAZ-RJ bloqueou a consulta automática: ela barra o endereço de ' +
    'servidor (página de sigilo fiscal), então os itens não vêm por aqui. ' +
    'No seu celular a consulta abre normal — toque em "Abrir consulta da ' +
    'nota" para conferir, e para importar use o PDF do DANFE no campo ' +
    'acima (lê os itens no aparelho) ou lance na prévia manual.',
  antibot: 'O portal da SEFAZ pediu uma verificação anti-robô que servidor ' +
    'não passa. Abra a consulta no seu celular para conferir e importe ' +
    'pelo PDF do DANFE ou pela prévia manual.',
  captcha: 'O portal da SEFAZ pediu CAPTCHA nesta consulta. Abra a ' +
    'consulta no seu celular, resolva lá, e importe pelo PDF do DANFE ' +
    'ou pela prévia manual.',
  login: 'O portal pediu login gov.br para esta consulta. Importe pelo ' +
    'PDF do DANFE ou pela prévia manual.',
  'chave-uf': 'O portal consultado disse que a chave não é de NFC-e ' +
    'daquela UF. Confira se o QR Code é da nota certa ou importe pelo PDF.'
};

// GET com cookies de sessão, redirecionamentos revalidados e 1 retry curto
// em falha de rede/timeout (sem martelar a SEFAZ).
async function buscarHtml(urlInicial) {
  let ultimoErro = null;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    if (tentativa) await new Promise(r => setTimeout(r, 700));
    const cookies = new Map();
    let atual = urlInicial;
    try {
      for (let salto = 0; salto <= 4; salto++) {
        const headers = { ...HEADERS_NAVEGADOR };
        if (cookies.size)
          headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
        if (salto) headers.Referer = urlInicial;
        const r = await fetch(atual, {
          redirect: 'manual', headers,
          signal: AbortSignal.timeout(15000)
        });
        for (const bruto of r.headers.getSetCookie?.() || []) {
          const [par] = bruto.split(';');
          const i = par.indexOf('=');
          if (i > 0) cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
        }
        if (r.status >= 300 && r.status < 400) {
          const destino = r.headers.get('location');
          const proxima = destino && validarUrl(new URL(destino, atual).toString());
          if (!proxima) throw new Error('redirecionamento inválido do portal');
          atual = proxima.toString();
          continue;
        }
        const html = await r.text();
        return { status: r.status, html, urlFinal: atual };
      }
      throw new Error('redirecionamentos demais no portal');
    } catch (e) {
      ultimoErro = e;
      const rede = /fetch failed|timeout|aborted|ECONN|socket|network/i
        .test(`${e.message} ${e.cause?.code || ''}`);
      if (!rede) break;
    }
  }
  throw ultimoErro || new Error('falha de rede');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
  const corpo = req.body || {};
  const urlBruta = String(corpo.url || '').trim();
  const chaveSolta = (urlBruta.replace(/\D/g, '').match(/\d{44}/) || [])[0] || '';

  // Fallback manual avançado: HTML da consulta salvo/colado pelo usuário
  // (aberto no celular, onde a SEFAZ não bloqueia) é parseado igual.
  if (typeof corpo.html === 'string' && corpo.html.length > 200) {
    const dados = parseHtmlNfce(corpo.html, chaveSolta);
    if (!dados.itens.length)
      return res.status(200).json({ ok: false, itens: [], ...dados.nota,
        erro: 'Não achei a tabela de itens nesse HTML. Cole a página completa da consulta da nota.' });
    return res.status(200).json({ ok: true, fonte: 'html-colado', ...dados,
      chave_acesso: dados.nota.chave_acesso, valor_total: dados.nota.valor_total });
  }

  const url = validarUrl(urlBruta);
  if (!url) return res.status(400).json({
    ok: false, itens: [], chave_acesso: chaveSolta || null,
    erro: chaveSolta && !/^https?:\/\//i.test(urlBruta)
      ? 'Só a chave de acesso não consulta a SEFAZ: a busca automática ' +
        'precisa da URL completa do QR Code (com o código de segurança ' +
        'da nota). Escaneie o QR Code ou cole o link inteiro.'
      : 'URL não reconhecida como consulta de NFC-e de portal fiscal ' +
        '(.gov.br). Cole a URL completa do QR Code.'
  });

  const { chave } = parametrosQr(url);
  const chaveFinal = chave || chaveSolta;
  if (chaveFinal) {
    const guardado = cache.get(chaveFinal);
    if (guardado && Date.now() - guardado.quando < CACHE_TTL_MS)
      return res.status(200).json({ ...guardado.dados, cache: true });
  }

  const tentativas = [];
  for (const candidato of montarTentativas(url)) {
    try {
      const { status, html, urlFinal } = await buscarHtml(candidato);
      const bloqueio = detectarBloqueio(html);
      const dados = bloqueio ? null : parseHtmlNfce(html, chaveFinal);
      tentativas.push({ url: candidato, status, bloqueio, itens: dados?.itens.length || 0 });
      if (dados?.itens.length) {
        const resposta = {
          ok: true, fonte: 'sefaz', url_consulta: urlFinal,
          ...dados,
          chave_acesso: dados.nota.chave_acesso || chaveFinal || null,
          valor_total: dados.nota.valor_total
        };
        if (chaveFinal) cache.set(chaveFinal, { quando: Date.now(), dados: resposta });
        return res.status(200).json(resposta);
      }
      if (bloqueio && bloqueio !== 'chave-uf') {
        // Bloqueio de IP/anti-bot não muda trocando de portal do mesmo
        // estado a partir do mesmo servidor; tenta o próximo uma vez e
        // depois responde o motivo real.
        continue;
      }
      if (bloqueio === 'chave-uf') break;
    } catch (e) {
      tentativas.push({ url: candidato, erro: e.cause?.code || e.message });
    }
  }

  const bloqueio = tentativas.find(t => t.bloqueio)?.bloqueio;
  return res.status(200).json({
    ok: false, itens: [], chave_acesso: chaveFinal || null,
    url_consulta: url.toString(),
    bloqueio: bloqueio || null,
    tentativas,
    erro: bloqueio
      ? MENSAGENS_BLOQUEIO[bloqueio]
      : 'Não consegui ler os itens no portal da SEFAZ (sem resposta ou ' +
        'layout diferente do esperado). Abra a consulta no celular para ' +
        'conferir e importe pelo PDF do DANFE ou pela prévia manual.'
  });
}
