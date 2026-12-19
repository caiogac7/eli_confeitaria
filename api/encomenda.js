// Cria pedido público pela RPC criar_pedido_publico (SECURITY DEFINER):
// grava status 'nova', gera o numero_pedido sequencial e devolve só ele.
// O anon não tem SELECT/INSERT direto na tabela de pedidos.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ erro: "Método não permitido" });
  const url = process.env.SUPABASE_URL || 'https://ncpdgcxoziekwuralwzx.supabase.co';
  const key = process.env.SUPABASE_ANON_KEY || 'sb_publishable_0NmG26Vg5tCuFwi4jZzvqw_3o_4NxV6'; // publishable: pública, protegida por RLS
  const b = req.body || {};
  const limpo = (v, n) => String(v || "").trim().slice(0, n);
  const dados = {
    p_nome_cliente: limpo(b.nome_cliente, 120),
    p_whatsapp: limpo(b.whatsapp, 30),
    p_produto: limpo(b.produto, 160),
    p_quantidade: Math.min(100, Math.max(1, parseInt(b.quantidade) || 1)),
    p_data_entrega: b.data_entrega || null,
    p_horario_desejado: limpo(b.horario_desejado, 60) || null,
    p_recebimento: b.recebimento === 'entrega' ? 'entrega' : 'retirada',
    p_endereco_entrega: limpo(b.endereco_entrega, 300) || null,
    p_observacoes: limpo(b.observacoes, 1000) || null,
    p_valor_estimado: Number(b.valor_estimado) > 0 ? Number(b.valor_estimado) : null,
    p_detalhes: b.detalhes && typeof b.detalhes === "object" ? b.detalhes : null
  };
  if (dados.p_nome_cliente.length < 2 || dados.p_whatsapp.replace(/\D/g, "").length < 8
      || dados.p_produto.length < 2) {
    return res.status(400).json({ erro: "Preencha nome, WhatsApp e produto." });
  }
  if (dados.p_recebimento === 'entrega' && !dados.p_endereco_entrega) {
    return res.status(400).json({ erro: "Informe o endereço de entrega." });
  }
  const r = await fetch(`${url}/rest/v1/rpc/criar_pedido_publico`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(dados)
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Number(j)) {
    return res.status(502).json({ erro: "Não foi possível salvar o pedido. Tente de novo." });
  }
  return res.status(201).json({
    ok: true, numero_pedido: Number(j),
    mensagem: `Pedido #${Number(j)} registrado! A Eli confirma pelo WhatsApp.`
  });
}
