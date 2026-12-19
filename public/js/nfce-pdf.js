// Parser do DANFE NFC-e em PDF (texto extraído com pdf.js no navegador).
// A consulta automática na SEFAZ-RJ bloqueia IPs de datacenter (a função na
// Vercel recebe timeout/bloqueio), então o PDF da nota é o caminho confiável:
// o usuário envia o PDF e os itens são lidos aqui, sem sair do navegador.
const numBR = t => {
  const n = Number(String(t || '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

// Agrupa os itens de texto do pdf.js em linhas (mesmo Y), ordenadas por X.
export function linhasDoPdf(itensTexto) {
  const linhas = [];
  const ordenados = [...itensTexto]
    .filter(i => i.str && i.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
  for (const item of ordenados) {
    const y = item.transform[5];
    const linha = linhas.find(l => Math.abs(l.y - y) <= 2);
    if (linha) linha.partes.push(item);
    else linhas.push({ y, partes: [item] });
  }
  return linhas.map(l => l.partes
    .sort((a, b) => a.transform[4] - b.transform[4])
    .map(p => p.str.trim()).join(' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

const RE_ITEM = /^(\d+)\s+(\S+)\s+(.+?)\s+([\d.]+,\d+|\d+)\s+([A-Za-z]{1,6})\s+([\d.]+,\d+)\s+([\d.]+,\d+)$/;
const NAO_CONTINUACAO = /^(VALOR|DESCONTOS|PAGAMENTOS|FORMA|QTDADE|Prot\.|Informação|Cartão|Dinheiro|Pix|#|CÓDIGO)/i;

// Recebe as linhas de texto do DANFE e devolve { chave_acesso, itens, valor_total }.
export function extrairDanfe(linhas) {
  const texto = linhas.join('\n');
  const chave = (texto.replace(/\D/g, ' ').match(/\b\d{44}\b/) || [])[0]
    || (texto.match(/\d{44}/) || [])[0] || '';
  const itens = [];
  for (let i = 0; i < linhas.length; i++) {
    const m = linhas[i].match(RE_ITEM);
    if (!m) continue;
    const item = {
      codigo: m[2],
      descricao: m[3].trim(),
      quantidade: numBR(m[4]) || 1,
      unidade: m[5].toUpperCase(),
      valorUnitario: numBR(m[6]),
      valorTotal: numBR(m[7])
    };
    // Descrição quebrada em duas linhas no DANFE (ex.: marca na linha de baixo)
    const proxima = linhas[i + 1] || '';
    if (proxima && !RE_ITEM.test(proxima) && !NAO_CONTINUACAO.test(proxima)
        && proxima.length <= 60 && !/\d+,\d{2}\s*$/.test(proxima)) {
      item.descricao = `${item.descricao} ${proxima}`.trim();
      i++;
    }
    if (item.valorTotal > 0 || item.valorUnitario > 0) itens.push(item);
  }
  let valorTotal = itens.reduce((s, i) => s + i.valorTotal, 0);
  const mTotal = texto.match(/VALOR TOTAL(?: R\$)?\s+([\d.]+,\d{2})/);
  if (mTotal) valorTotal = numBR(mTotal[1]);
  return { chave_acesso: chave || null, itens, valor_total: +valorTotal.toFixed(2) };
}
