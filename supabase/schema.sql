create extension if not exists pgcrypto;
create table if not exists public.confeitaria_produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 120),
  categoria text not null check (categoria in ('bolos','doces','kits')),
  descricao text not null default '',
  preco numeric(10,2) not null check (preco >= 0),
  unidade text not null default 'unidade',
  imagem_url text,
  ativo boolean not null default true,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create table if not exists public.confeitaria_encomendas (
  id uuid primary key default gen_random_uuid(),
  nome_cliente text not null check (char_length(nome_cliente) between 2 and 120),
  whatsapp text not null check (char_length(whatsapp) between 8 and 30),
  produto text not null check (char_length(produto) between 2 and 160),
  quantidade int not null default 1 check (quantidade between 1 and 100),
  data_entrega date,
  observacoes text check (char_length(coalesce(observacoes,'')) <= 1000),
  status text not null default 'nova' check (status in ('nova','confirmada','em_producao','entregue','cancelada')),
  criado_em timestamptz not null default now()
);
alter table public.confeitaria_produtos enable row level security;
alter table public.confeitaria_encomendas enable row level security;
drop policy if exists "produtos ativos sao publicos" on public.confeitaria_produtos;
create policy "produtos ativos sao publicos" on public.confeitaria_produtos for select to anon, authenticated using (ativo = true);
drop policy if exists "qualquer pessoa pode encomendar" on public.confeitaria_encomendas;
create policy "qualquer pessoa pode encomendar" on public.confeitaria_encomendas for insert to anon, authenticated with check (status = 'nova');
grant select on public.confeitaria_produtos to anon, authenticated;
grant insert on public.confeitaria_encomendas to anon, authenticated;
insert into public.confeitaria_produtos (nome,categoria,descricao,preco,unidade,ordem)
select * from (values
('Bolo de chocolate com brigadeiro','bolos','Massa fofinha de chocolate, recheio e cobertura de brigadeiro. Preço de exemplo — confirmar tamanhos.',65.00,'bolo médio',1),
('Bolo de cenoura com chocolate','bolos','Clássico caseiro com cobertura de chocolate. Preço de exemplo.',45.00,'bolo médio',2),
('Bolo de morango com chantilly','bolos','Massa branca, morangos e chantilly leve. Preço de exemplo.',75.00,'bolo médio',3),
('Brigadeiros gourmet','doces','Caixa com brigadeiros enrolados na hora. Preço de exemplo.',35.00,'caixa com 12',4),
('Beijinhos','doces','Docinhos de coco macios. Preço de exemplo.',30.00,'caixa com 12',5),
('Kit festa simples','kits','Bolo médio + docinhos para comemorar sem preocupação. Preço de exemplo.',120.00,'kit',6)
) as v(nome,categoria,descricao,preco,unidade,ordem)
where not exists (select 1 from public.confeitaria_produtos p where p.nome = v.nome);
select nome,categoria,preco from public.confeitaria_produtos order by ordem;
