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

## Publicação (pendente de 1 passo manual)
Em 19/12/2026 o conector da Vercel recusou criar projeto novo (403: sem permissão para criar projeto) e o app do GitHub recusou criar o repositório `eli-confeitaria` (403: recurso não acessível pela integração). O código está pronto nesta pasta. Para publicar:
1. Criar o repositório `eli-confeitaria` no GitHub e subir estes arquivos (ou liberar a criação no app do Muse), OU criar o projeto `eli-confeitaria` na Vercel importando esta pasta.
2. Na Vercel, cadastrar `SUPABASE_URL` = `https://ncpdgcxoziekwuralwzx.supabase.co` e `SUPABASE_ANON_KEY` = chave anon do projeto Supabase (Project Settings → API), nos ambientes Production/Preview.
3. Deploy. A URL sai como `eli-confeitaria-*.vercel.app`.
