import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validarUrl, parametrosQr, montarTentativas, detectarBloqueio, parseHtmlNfce
} from '../api/nfce.js';

// HTML no layout padrão SVRS/SEFAZ (dados fictícios no formato da nota real)
const HTML_NOTA = `
<div id="conteudo"><div class="txtCenter">
<div class="txtTopo">TEM TUDO QUINTANDINHA COMERCIO DE BAZAR LTDA.</div>
<div class="text">CNPJ: 42.219.053/0001-48</div>
<div class="text">RUA GENERAL RONDON, 1010, QUITANDINHA, Petropolis, RJ</div>
</div>
<table id="tabResult">
<tr><td><span class="txtTit">BASTAO COLA QUENTE FINO 30CM UND</span>
<span class="RCod">(Código: 030738)</span>
<span class="Rqtd">Qtde.:4</span><span class="RUN">UN: UN</span>
<span class="RvlUnit">Vl. Unit.: 1,00</span></td>
<td class="txtItem">Vl. Total</td><td><span class="valor">4,00</span></td></tr>
</table>
<div id="totalNota">
<div><label>Qtd. total de itens:</label><span class="totalNumb">1</span></div>
<div><label>Valor total R$:</label><span class="totalNumb txtMax">4,00</span></div>
<div><label>Descontos R$:</label><span class="totalNumb">0,00</span></div>
<div><label>Forma de pagamento:</label><span class="totalNumb">Cartão de Débito</span></div>
</div>
<div id="infos"><ul><li>Número: 50240 Série: 3 Data de emissão: 19/12/2026 13:44:11</li>
<li>Chave de acesso: 3326 1242 2190 5300 0148 6500 3000 0502 4013 9709 1490</li></ul></div>
</div>`;

test('parseia emitente, nota e itens do layout SVRS', () => {
  const d = parseHtmlNfce(HTML_NOTA, '33261242219053000148650030000502401397091490');
  assert.equal(d.emitente.razao_social, 'TEM TUDO QUINTANDINHA COMERCIO DE BAZAR LTDA.');
  assert.equal(d.emitente.cnpj, '42.219.053/0001-48');
  assert.match(d.emitente.endereco, /RUA GENERAL RONDON/);
  assert.equal(d.nota.valor_total, 4);
  assert.equal(d.nota.descontos, 0);
  assert.equal(d.nota.emissao, '19/12/2026 13:44:11');
  assert.equal(d.nota.forma_pagamento, 'Cartão de Débito');
  assert.deepEqual(d.itens, [{
    codigo: '030738', descricao: 'BASTAO COLA QUENTE FINO 30CM UND',
    quantidade: 4, unidade: 'UN', valorUnitario: 1, valorTotal: 4
  }]);
});

test('detecta bloqueio de IP da SEFAZ-RJ em vez de fingir 0 itens', () => {
  const bloqueio = `<body>SECRETARIA DE ESTADO DE FAZENDA DO RIO DE JANEIRO
    As operadoras possuem endereços IP listados em catálogos internacionais.
    Como a Secretaria está comprometida com a proteção máxima dos dados
    sigilosos dos contribuintes, nosso serviço bloqueou o acesso.</body>`;
  assert.equal(detectarBloqueio(bloqueio), 'ip');
  assert.equal(detectarBloqueio('<script>window["bobcmn"]="x/TSPD/1"</script>'), 'antibot');
  assert.equal(detectarBloqueio(HTML_NOTA), null);
});

test('valida URL do QR e monta tentativas dos dois portais do RJ', () => {
  const url = validarUrl('https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=33261242219053000148650030000502401397091490|2|1|1|ABC');
  assert.ok(url);
  assert.equal(parametrosQr(url).chave, '33261242219053000148650030000502401397091490');
  const tentativas = montarTentativas(url);
  assert.equal(tentativas.length, 2);
  assert.match(tentativas[1], /www4\.fazenda\.rj\.gov\.br/);
  assert.equal(validarUrl('https://evil.example.com/nfce?p=1'), null);
  assert.equal(validarUrl('33261242219053000148650030000502401397091490'), null);
});

test('parseia texto copiado da página da consulta no celular', () => {
  const colado = `TEM TUDO QUINTANDINHA COMERCIO DE BAZAR LTDA. CNPJ: 42.219.053/0001-48
    BASTAO COLA QUENTE FINO 30CM UND (Código: 030738) Qtde.:4 UN: UN Vl. Unit.: 1,00 4,00
    Qtd. total de itens: 1 Valor total R$: 4,00 Descontos R$: 0,00
    Forma de pagamento: Cartão de Débito Número: 50240 Série: 3
    Data de emissão: 19/12/2026 13:44:11`;
  const d = parseHtmlNfce(colado, '33261242219053000148650030000502401397091490');
  assert.equal(d.itens.length, 1);
  assert.equal(d.itens[0].descricao, 'BASTAO COLA QUENTE FINO 30CM UND');
  assert.equal(d.itens[0].quantidade, 4);
  assert.equal(d.nota.valor_total, 4);
  assert.equal(d.emitente.cnpj, '42.219.053/0001-48');
});
