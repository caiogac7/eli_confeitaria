# Eli Confeitaria

Site da confeitaria da Eli Oliveira Oliveira (Teresópolis, RJ), primeira versão.

## O que tem
- Página inicial, cardápio e formulário de encomenda (`public/index.html`)
- Cardápio vindo do Supabase (`api/produtos.js`), com reserva embutida se o banco falhar
- Encomendas salvas no Supabase (`api/encomenda.js`)
- Banco: tabelas `confeitaria_produtos` e `confeitaria_encomendas` (SQL em `supabase/schema.sql`), com RLS: público só lê produtos ativos e só insere encomenda; ninguém lê encomendas pelo site.

## Como trocar as informações
- **Nome da loja**: procurar "Eli Confeitaria" em `public/index.html`.
- **WhatsApp oficial**: ainda não cadastrado; quando tiver, adicionar botão/link `https://wa.me/55DDDNUMERO` no cabeçalho e no rodapé. Nunca usar número de exemplo.
- **Sabores e preços reais**: editar a tabela `confeitaria_produtos` no Supabase (Table Editor), ou rodar um `UPDATE` — sempre com backup `SELECT ... INTO` antes, regra do Caio.
- **Fotos**: colocar a URL da foto na coluna `imagem_url` do produto (a exibição da foto entra na próxima versão) ou trocar os emojis dos cards.

## Como ver as encomendas
Supabase → projeto → Table Editor → `confeitaria_encomendas`. Colunas: nome, WhatsApp, produto, quantidade, data desejada, observações, status (`nova` → `confirmada` → `em_producao` → `entregue`/`cancelada`).

## Variáveis de ambiente (Vercel)
`SUPABASE_URL` e `SUPABASE_ANON_KEY` (chave pública/anon; a segurança é o RLS). Nunca colocar a chave `service_role` no site.

## Pendências desta primeira versão
Nome comercial definitivo, WhatsApp oficial, sabores/preços reais, fotos dos bolos e área de entrega/taxa.

## Publicação
Site no ar em https://eliconfeitaria.vercel.app (projeto Vercel `eli_confeitaria`, repo `caiogac7/eli_confeitaria`, publicado em 19/12/2026).

Para ligar o banco em produção, cadastrar na Vercel (projeto `eli_confeitaria` → Settings → Environment Variables, ambientes Production/Preview):
- `SUPABASE_URL` = `https://ncpdgcxoziekwuralwzx.supabase.co`
- `SUPABASE_ANON_KEY` = chave anon do projeto Supabase (Project Settings → API)

Depois, redeploy de produção. Enquanto as variáveis não existirem, `/api/produtos` responde "Banco ainda não configurado" e o cardápio usa a reserva embutida.
