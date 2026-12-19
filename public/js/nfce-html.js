// Parser da consulta pública de NFC-e (HTML padrão SVRS/SEFAZ e texto
// copiado da página). Compartilhado entre o backend (api/nfce.js) e o
// painel no aparelho do usuário: quando a SEFAZ bloqueia o servidor, a
// consulta aberta no celular pode ser colada aqui e parseada igual.

const num = t => {
  const achado = String(t || '').replace(/R\$/gi, '')
    .match(/-?\d[\d.]*(?:,\d+)?|-?\d+\.\d+/g);
  const limpo = achado ? achado[achado.length - 1] : '';
  if (!limpo) return 0;
  const n = Number(limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
  return Number.isFinite(n) ? n : 0;
};

const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', agrave: 'à',
  acirc: 'â', ecirc: 'ê', ocirc: 'ô', atilde: 'ã', otilde: 'õ', ccedil: 'ç' };
export const texto = html => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, nome) => ENTIDADES[nome.toLowerCase()] ?? m)
  .replace(/\s+/g, ' ')
  .trim();

const pegarClasse = (html, classe) => {
  const m = html.match(new RegExp(
    `class="[^"]*\\b${classe}\\b[^"]*"[^>]*>([\\s\\S]*?)</`, 'i'));
  return m ? texto(m[1]) : '';
};

// Detecta as páginas de bloqueio conhecidas para responder o motivo real,
// em vez de "0 itens". Retorna null quando a página parece ser a nota.
export function detectarBloqueio(html) {
  const t = texto(html);
  if (/dados sigilosos|sigilo fiscal|endereços IP|proteção máxima/i.test(t) &&
      !/tabResult/i.test(html)) return 'ip';
  if (/bobcmn|TSPD|_Incapsula_|challenge-platform|just a moment/i.test(html)) return 'antibot';
  if (/recaptcha|hcaptcha|g-recaptcha|não sou um robô|código da imagem/i.test(html) &&
      !/tabResult/i.test(html)) return 'captcha';
  if (/sso\.acesso\.gov\.br|Acesse sua conta.*gov\.br/i.test(html)) return 'login';
  if (/não se refere a uma NFC|chave de acesso informada não/i.test(t)) return 'chave-uf';
  return null;
}

function extrairItens(html) {
  const itens = [];
  const tabela = (html.match(/<table[^>]*id="tabResult"[^>]*>([\s\S]*?)<\/table>/i) || [])[1] || html;
  const linhas = tabela.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const linha of linhas) {
    if (!/txtTit|Rqtd|RUN|RvlUnit/i.test(linha)) continue;
    const descricao = pegarClasse(linha, 'txtTit') || pegarClasse(linha, 'txtTit2');
    if (!descricao) continue;
    const codigo = (pegarClasse(linha, 'RCod')
      .match(/c[óo]digo\s*:?\s*([\w-]+)/i) || [])[1] || '';
    const quantidade = num(pegarClasse(linha, 'Rqtd')) || 1;
    const unidade = ((pegarClasse(linha, 'RUN')
      .match(/UN\s*:?\s*([A-Za-z0-9]+)/i) || [])[1] || 'UN').toUpperCase();
    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(m => texto(m[1]));
    let valorTotal = num(pegarClasse(linha, 'valor')) || num(celulas[celulas.length - 1]);
    let valorUnitario = num(pegarClasse(linha, 'RvlUnit'));
    if (!valorUnitario && valorTotal > 0) valorUnitario = +(valorTotal / quantidade).toFixed(4);
    if (!valorTotal && valorUnitario > 0) valorTotal = +(quantidade * valorUnitario).toFixed(2);
    if (valorTotal > 0 || valorUnitario > 0)
      itens.push({ codigo, descricao, quantidade, unidade, valorUnitario, valorTotal });
  }
  return itens;
}

// Parser completo do HTML da consulta (layout SVRS e derivados estaduais).
export function parseHtmlNfce(html, chaveEsperada = '') {
  const t = texto(html);
  let itens = extrairItens(html);
  if (!itens.length) itens = extrairItensTexto(t);

  const razaoSocial = pegarClasse(html, 'txtTopo') ||
    (t.match(/^(.{3,80}?)\s+CNPJ\s*:/i) || [])[1]?.trim() || '';
  const cnpj = (t.match(/CNPJ\s*:?\s*([\d./-]{14,18})/i) || [])[1] || '';
  // Endereço: linhas .text do cabeçalho que não são CNPJ/IE
  const linhasTexto = [...html.matchAll(/class="[^"]*\btext\b[^"]*"[^>]*>([\s\S]*?)</gi)]
    .map(m => texto(m[1])).filter(Boolean);
  const endereco = linhasTexto
    .filter(l => !/CNPJ|Inscri|I\.?E\.?\s*:/i.test(l) && l !== razaoSocial)
    .join(', ');

  const chave = chaveEsperada ||
    (t.replace(/\D/g, ' ').match(/\b\d{44}\b/) || [])[0] || '';
  const emissao = (t.match(
    /(?:data(?:\s+de)?\s+emiss[ãa]o|emitida em)\s*:?\s*(\d{2}\/\d{2}\/\d{4}(?:\s+\d{2}:\d{2}(?::\d{2})?)?)/i) || [])[1] || '';
  const numero = (t.match(/n[úu]mero\s*:?\s*([\d.]+)/i) || [])[1] || '';
  const serie = (t.match(/s[ée]rie\s*:?\s*(\d+)/i) || [])[1] || '';

  // Bloco de totais (#totalNota): rótulo seguido do valor
  const totalRotulo = rotulo => {
    const m = t.match(new RegExp(`${rotulo}[^0-9-]*(-?[\\d.]+,\\d{2})`, 'i'));
    return m ? num(m[1]) : 0;
  };
  let valorTotal = totalRotulo('valor total(?:\\s+r\\$)?\\s*:?') ||
    num(pegarClasse(html, 'txtMax'));
  if (!valorTotal) valorTotal = itens.reduce((s, i) => s + i.valorTotal, 0);
  const descontos = totalRotulo('descontos?(?:\\s+r\\$)?\\s*:?');
  const formaPagamento = (t.match(
    /forma de pagamento\s*:?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ /-]{2,40}?)(?=\s+R\$|\s+\d|\s+(?:n[úu]mero|s[ée]rie|data|chave|valor|descontos?)\b|\s*$)/i) || [])[1]?.trim() || '';

  return {
    emitente: { razao_social: razaoSocial, cnpj, endereco },
    nota: {
      chave_acesso: chave || null,
      numero, serie, emissao,
      valor_total: +valorTotal.toFixed(2),
      descontos: +descontos.toFixed(2),
      forma_pagamento: formaPagamento
    },
    itens
  };
}


// Itens a partir do texto copiado da página da consulta (selecionar tudo >
// copiar no celular). No layout SVRS cada item vira:
// "DESCRIÇÃO (Código: 030738) Qtde.:4 UN: UN Vl. Unit.: 1,00 4,00"
export function extrairItensTexto(t) {
  const itens = [];
  const re = /([^\n]{2,120}?)\s*\(c[óo]digo\s*:?\s*([\w-]+)\)\s*qtde\.?\s*:?\s*([\d.,]+)\s*un\s*:?\s*([A-Za-z]{1,6})\s*vl\.?\s*unit\.?\s*:?\s*([\d.,]+)(?:\s*vl\.?\s*total)?\s+([\d.,]+)/gi;
  for (const m of String(t || '').matchAll(re)) {
    const descricao = m[1].replace(/\s+/g, ' ').trim()
      .replace(/^.*CNPJ\s*:?\s*[\d./-]+\s*/i, '')
      .replace(/^.*?(?:valor total|qtd\.? total de itens|itens|descri[çc][ãa]o)\s*:?\s*/i, '')
      .trim();
    const quantidade = num(m[3]) || 1;
    const valorUnitario = num(m[5]);
    const valorTotal = num(m[6]) || +(quantidade * valorUnitario).toFixed(2);
    if (descricao && (valorTotal > 0 || valorUnitario > 0))
      itens.push({ codigo: m[2], descricao, quantidade,
        unidade: m[4].toUpperCase(), valorUnitario, valorTotal });
  }
  return itens;
}
