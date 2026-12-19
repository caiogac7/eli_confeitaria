export default async function handler(req,res){
 if(req.method!=="POST") return res.status(405).json({erro:"Método não permitido"});
 const url=process.env.SUPABASE_URL||'https://ncpdgcxoziekwuralwzx.supabase.co', key=process.env.SUPABASE_ANON_KEY||'sb_publishable_0NmG26Vg5tCuFwi4jZzvqw_3o_4NxV6'; // publishable: pública, protegida por RLS
 const b=req.body||{};
 const limpo=(v,n)=>String(v||"").trim().slice(0,n);
 const dados={nome_cliente:limpo(b.nome_cliente,120),whatsapp:limpo(b.whatsapp,30),produto:limpo(b.produto,160),quantidade:Math.min(100,Math.max(1,parseInt(b.quantidade)||1)),data_entrega:b.data_entrega||null,observacoes:limpo(b.observacoes,1000)||null,status:"nova",valor_estimado:(Number(b.valor_estimado)>0?Number(b.valor_estimado):null),detalhes:(b.detalhes&&typeof b.detalhes==="object"?b.detalhes:null)};
 if(dados.nome_cliente.length<2||dados.whatsapp.replace(/\D/g,"").length<8||dados.produto.length<2) return res.status(400).json({erro:"Preencha nome, WhatsApp e produto."});
 const r=await fetch(`${url}/rest/v1/confeitaria_encomendas`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(dados)});
 if(!r.ok) return res.status(502).json({erro:"Não foi possível salvar a encomenda. Tente de novo."});
 return res.status(201).json({ok:true,mensagem:"Encomenda registrada! A Eli confirma pelo WhatsApp."});
}
