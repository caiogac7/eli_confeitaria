// Pedido público: mensagem do WhatsApp e higienização do número da loja.
// Funções puras (sem DOM) para poder testar fora do navegador.

export const WHATSAPP_LOJA_FALLBACK = '5521991247600'; // (21) 99124-7600

// Aceita o valor dinâmico dos Dados da loja em qualquer formato
// ("(21) 99124-7600", "21991247600", "+55 21 99124-7600") e devolve
// só dígitos com DDI 55. Valor inválido cai no fallback oficial.
export function higienizarWhatsappLoja(valor) {
  const digitos = String(valor || '').replace(/\D/g, '');
  const comDdi = digitos.startsWith('55') ? digitos : '55' + digitos;
  // 55 + DDD (2) + número (8 ou 9 dígitos)
  if (comDdi.length === 12 || comDdi.length === 13) return comDdi;
  return WHATSAPP_LOJA_FALLBACK;
}

export const brlPedido = v =>
  'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');

export function dataBRPedido(iso) {
  if (!iso) return '';
  const [ano, mes, dia] = String(iso).slice(0, 10).split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : String(iso);
}

// Monta a mensagem exatamente na estrutura pedida: linhas opcionais
// vazias são omitidas e valores saem em R$ 0,00.
export function montarMensagemPedido(p) {
  const linhas = [
    `Olá, Eli! Fiz o pedido *#${p.numero}* pelo site Delícias da Eli:`,
    '',
    `*Cliente:* ${p.nome}`,
    `*Telefone:* ${p.telefone}`,
    '',
    '*Resumo da Encomenda:*',
    ...(p.itens || []).map(item => `- ${item}`),
    ''
  ];
  const data = [dataBRPedido(p.data), p.horario].filter(Boolean).join(' — ');
  if (data) linhas.push(`*Data desejada:* ${data}`);
  if (p.recebimento === 'entrega') {
    linhas.push(`*Recebimento:* Entrega${p.endereco ? ' — ' + p.endereco : ''}`);
  } else if (p.recebimento === 'retirada') {
    linhas.push('*Recebimento:* Retirada no ateliê (Providência, km 66)');
  }
  linhas.push(`*Observações:* ${p.observacoes?.trim() || 'Sem observações'}`);
  if (p.total != null && Number(p.total) > 0) {
    linhas.push(
      '',
      `*Total estimado:* ${brlPedido(p.total)}`,
      `*Sinal de 50% para confirmar:* ${brlPedido(Number(p.total) / 2)}`
    );
  }
  linhas.push(
    '',
    'Pode me confirmar a disponibilidade para essa data e a chave Pix do sinal?'
  );
  return linhas.join('\n');
}

export function montarUrlWhatsapp(numeroLoja, mensagem) {
  return `https://wa.me/${higienizarWhatsappLoja(numeroLoja)}?text=${encodeURIComponent(mensagem)}`;
}

// Linha do resumo para bolo montado no simulador, com adicional precificado
// quando houver (ex.: Massa: Chocolate (+R$ 7,00)).
export function linhaSimulacao(sim, quantidade = 1) {
  const comPreco = (rotulo, nome, preco) =>
    `${rotulo}: ${nome}${Number(preco) > 0 ? ` (+${brlPedido(preco)})` : ''}`;
  const partes = [
    `Bolo tamanho ${sim.tamanho}`,
    comPreco('Massa', sim.massa, sim.massa_preco),
    comPreco('Recheio', sim.recheio, sim.recheio_preco),
    comPreco('Cobertura', sim.cobertura, sim.cobertura_preco)
  ];
  const adicionais = (sim.adicionais || []).map(a =>
    typeof a === 'string' ? a : `${a.nome}${Number(a.preco) > 0 ? ` (+${brlPedido(a.preco)})` : ''}`);
  if (adicionais.length) partes.push(`Adicionais: ${adicionais.join(', ')}`);
  return (quantidade > 1 ? `${quantidade}× ` : '') + partes.join(' | ');
}
