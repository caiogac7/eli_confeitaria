// Consulta pública de NFC-e a partir da URL do QR Code.
// Lógica reaproveitada da Edge Function consultar-nfce do projeto delicias-da-eli:
// só aceita portal fiscal .gov.br (anti-SSRF), segue poucos redirecionamentos
// validados e extrai itens do layout padrão (#tabResult) das SEFAZ.
const TERMOS = ['fazenda','sefaz','sefa','sefin','economia','receita','nfce','nfe','portalsped','sat','dec','tributacao','svrs','sef'];

function validarUrl(bruta) {
  let u; try { u = new URL(String(bruta || '').trim()); } catch { return null; }
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !['80', '443'].includes(u.port)) return null;
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(host) || !host.endsWith('.gov.br')) return null;
  return TERMOS.some(t => host.includes(t)) ? u : null;
}
const num = t => {
  const bruto = String(t || '').replace(/R\$/gi, '');
  const achado = bruto.match(/-?\d[\d.]*(?:,\d+)?|-?\d+\.\d+/g);
  const limpo = achado ? achado[achado.length - 1] : '';
  if (!limpo) return 0;
  const n = Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
  return Number.isFinite(n) ? n : 0;
};
const texto = html => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
const pegar = (html, classe) => {
  const m = html.match(new RegExp(`class="[^"]*${classe}[^"]*"[^>]*>([\\s\\S]*?)</`, 'i'));
  return m ? texto(m[1]) : '';
};

function extrairItens(html) {
  const itens = [];
  const linhas = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const linha of linhas) {
    if (!/txtTit|Rqtd|RUN|RvlUnit/i.test(linha)) continue;
    const descricao = pegar(linha, 'txtTit') || pegar(linha, 'txtTit2');
    if (!descricao) continue;
    const codigo = (pegar(linha, 'RCod').match(/(\d[\dA-Za-z-]*)/) || [])[1] || '';
    const quantidade = num(pegar(linha, 'Rqtd')) || 1;
    const unidade = ((pegar(linha, 'RUN').match(/UN\s*:?\s*([A-Za-z0-9]+)/i) || [])[1] || 'UN').toUpperCase();
    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => texto(m[1]));
    let valorTotal = num(pegar(linha, 'valor')) || num(celulas[celulas.length - 1]);
    let valorUnitario = num(pegar(linha, 'RvlUnit'));
    if (!valorUnitario && valorTotal > 0) valorUnitario = +(valorTotal / quantidade).toFixed(4);
    if (!valorTotal && valorUnitario > 0) valorTotal = +(quantidade * valorUnitario).toFixed(2);
    if (valorTotal > 0 || valorUnitario > 0)
      itens.push({ descricao, codigo, quantidade, unidade, valorUnitario, valorTotal });
  }
  return itens;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
  const urlBruta = (req.body || {}).url || '';
  const chave = (String(urlBruta).match(/(\d{44})/) || [])[1] || '';
  const url = validarUrl(urlBruta);
  if (!url) return res.status(400).json({
    erro: chave && !/^https?:\/\//i.test(String(urlBruta).trim())
      ? 'Só a chave de acesso não consulta a SEFAZ: a busca automática precisa da URL completa do QR Code (com o código de segurança da nota). Escaneie o QR Code ou cole o link inteiro.'
      : 'URL não reconhecida como consulta de NFC-e de portal fiscal (.gov.br). Cole a URL completa do QR Code.',
    chave_acesso: chave || null
  });
  let atual = url, html = '';
  try {
    for (let salto = 0; salto <= 3; salto++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      let r;
      try {
        r = await fetch(atual.toString(), {
          redirect: 'manual', signal: ctrl.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
            Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9'
          }
        });
      } finally { clearTimeout(timer); }
      if (r.status >= 300 && r.status < 400) {
        const destino = r.headers.get('location');
        const proxima = destino && validarUrl(new URL(destino, atual).toString());
        if (!proxima) throw new Error('Redirecionamento inválido do portal da SEFAZ.');
        atual = proxima; continue;
      }
      if (!r.ok) throw new Error(`Portal da SEFAZ respondeu ${r.status}.`);
      html = await r.text(); break;
    }
  } catch (e) {
    return res.status(502).json({
      erro: `Não consegui ler a nota no portal (${e.message}). Abra a consulta pelo link e lance os itens manualmente na prévia.`,
      chave_acesso: chave || null, url_consulta: url.toString()
    });
  }
  const itens = extrairItens(html);
  const chaveFinal = chave || (html.replace(/\s+/g, '').match(/\d{44}/) || [])[0] || '';
  const total = itens.reduce((s, i) => s + i.valorTotal, 0);
  if (!itens.length) return res.status(200).json({
    ok: false, chave_acesso: chaveFinal || null, url_consulta: atual.toString(), itens: [],
    erro: 'A página da nota abriu, mas os itens não vieram no formato esperado (a SEFAZ pode pedir captcha ou mudou o layout). Use a prévia manual: adicione os itens da nota.'
  });
  return res.status(200).json({
    ok: true, chave_acesso: chaveFinal || null, url_consulta: atual.toString(),
    itens, valor_total: +total.toFixed(2)
  });
}
