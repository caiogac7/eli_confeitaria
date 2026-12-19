export default async function handler(req,res){
 const url=process.env.SUPABASE_URL||'https://ncpdgcxoziekwuralwzx.supabase.co', key=process.env.SUPABASE_ANON_KEY||'sb_publishable_0NmG26Vg5tCuFwi4jZzvqw_3o_4NxV6'; // publishable: pública, protegida por RLS
 const r=await fetch(`${url}/rest/v1/confeitaria_produtos?select=nome,categoria,descricao,preco,unidade,imagem_url&ativo=eq.true&order=ordem.asc`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});
 if(!r.ok) return res.status(502).json({erro:"Não foi possível carregar o cardápio"});
 res.setHeader("Cache-Control","s-maxage=60, stale-while-revalidate=300");
 return res.status(200).json(await r.json());
}
