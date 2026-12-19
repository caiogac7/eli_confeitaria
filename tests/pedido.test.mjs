import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  higienizarWhatsappLoja, montarMensagemPedido, montarUrlWhatsapp, linhaSimulacao
} from '../public/js/pedido.js';

test('whatsapp da loja higienizado com DDI 55 e fallback oficial', () => {
  assert.equal(higienizarWhatsappLoja('(21) 99124-7600'), '5521991247600');
  assert.equal(higienizarWhatsappLoja('+55 21 99124-7600'), '5521991247600');
  assert.equal(higienizarWhatsappLoja('21991247600'), '5521991247600');
  assert.equal(higienizarWhatsappLoja(''), '5521991247600');
  assert.equal(higienizarWhatsappLoja('abc'), '5521991247600');
});

test('mensagem do pedido na estrutura pedida, com acentos e valores', () => {
  const msg = montarMensagemPedido({
    numero: 1001, nome: 'Maria Silva', telefone: '(21) 99999-9999',
    itens: ['Bolo tamanho M (40 fatias) | Massa: Chocolate (+R$ 7,00) | Recheio: Dois Amores | Cobertura: Chantilly'],
    data: '2026-12-24', horario: 'tarde, às 15:00', recebimento: 'retirada',
    observacoes: '', total: 237
  });
  assert.match(msg, /Olá, Eli! Fiz o pedido \*#1001\* pelo site Delícias da Eli:/);
  assert.match(msg, /\*Cliente:\* Maria Silva/);
  assert.match(msg, /\*Data desejada:\* 24\/12\/2026 — tarde, às 15:00/);
  assert.match(msg, /\*Recebimento:\* Retirada no ateliê \(Providência, km 66\)/);
  assert.match(msg, /\*Observações:\* Sem observações/);
  assert.match(msg, /\*Total estimado:\* R\$ 237,00/);
  assert.match(msg, /\*Sinal de 50% para confirmar:\* R\$ 118,50/);
  assert.match(msg, /chave Pix do sinal\?$/);
});

test('entrega com endereço e linhas opcionais vazias omitidas', () => {
  const msg = montarMensagemPedido({
    numero: 1002, nome: 'João', telefone: '21988887777',
    itens: ['2× Docinhos tradicionais (cento) — R$ 280,00'],
    data: '2026-12-25', horario: '', recebimento: 'entrega',
    endereco: 'Rua das Flores, 10 — Várzea', observacoes: 'Sem glúten', total: 280
  });
  assert.match(msg, /\*Recebimento:\* Entrega — Rua das Flores, 10 — Várzea/);
  assert.match(msg, /\*Observações:\* Sem glúten/);
  assert.doesNotMatch(msg, /— \n/);
});

test('url wa.me codifica a mensagem inteira preservando acentos', () => {
  const url = montarUrlWhatsapp('(21) 99124-7600', 'Olá, Eli!\nPedido *#1001* — Providência');
  assert.ok(url.startsWith('https://wa.me/5521991247600?text='));
  assert.equal(decodeURIComponent(url.split('?text=')[1]),
    'Olá, Eli!\nPedido *#1001* — Providência');
});

test('linha da simulação precifica massa, recheio gourmet e adicionais', () => {
  const linha = linhaSimulacao({
    tamanho: 'M (40 fatias)', massa: 'Chocolate', massa_preco: 7,
    recheio: 'Ninho com Nutella (gourmet)', recheio_preco: 20,
    cobertura: 'Chantilly', cobertura_preco: 0,
    adicionais: [{ nome: 'Gotas de chocolate (por camada)', preco: 5 }]
  });
  assert.equal(linha,
    'Bolo tamanho M (40 fatias) | Massa: Chocolate (+R$ 7,00) | ' +
    'Recheio: Ninho com Nutella (gourmet) (+R$ 20,00) | Cobertura: Chantilly | ' +
    'Adicionais: Gotas de chocolate (por camada) (+R$ 5,00)');
});
