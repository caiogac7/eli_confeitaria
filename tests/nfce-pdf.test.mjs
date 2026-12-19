import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairDanfe, linhasDoPdf } from '../public/js/nfce-pdf.js';

// Linhas no formato do DANFE NFC-e (caso real de 19/12/2026, chave fictícia)
const linhas = [
  'DANFE NFC-E Nota Fiscal Eletrônica para Consumidor Final',
  'Chave de Acesso',
  '33000000000000000000650010000000011000000010',
  'QTDADE TOTAL DE ITENS 1',
  'VALOR TOTAL R$ 4,00',
  '# CÓDIGO DESCRIÇÃO QUANT. UN. VL.UNIT. VL.TOTAL',
  '1 030738 BASTAO COLA QUENTE FINO 30CM UND 4,00 UN 1,00 4,00',
  'SUMMIT 907769',
  'VALOR PRODUTOS/SERVIÇOS 4,00',
  'VALOR TOTAL 4,00'
];

test('extrai item, total e chave do DANFE em PDF', () => {
  const dados = extrairDanfe(linhas);
  assert.equal(dados.chave_acesso, '33000000000000000000650010000000011000000010');
  assert.equal(dados.valor_total, 4);
  assert.equal(dados.itens.length, 1);
  assert.deepEqual(dados.itens[0], {
    codigo: '030738',
    descricao: 'BASTAO COLA QUENTE FINO 30CM UND SUMMIT 907769',
    quantidade: 4, unidade: 'UN', valorUnitario: 1, valorTotal: 4
  });
});

test('sem itens retorna lista vazia (não inventa nota lida)', () => {
  const dados = extrairDanfe(['Chave de Acesso', '33000000000000000000650010000000011000000010']);
  assert.equal(dados.itens.length, 0);
});

test('agrupa itens de texto do pdf.js em linhas', () => {
  const itens = [
    { str: '1', transform: [1, 0, 0, 1, 3, 85] },
    { str: 'ITEM X', transform: [1, 0, 0, 1, 49, 85] },
    { str: 'VALOR TOTAL', transform: [1, 0, 0, 1, 3, 44] }
  ];
  assert.deepEqual(linhasDoPdf(itens), ['1 ITEM X', 'VALOR TOTAL']);
});
