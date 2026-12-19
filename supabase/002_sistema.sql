-- Sistema Eli Confeitaria: pedidos completos, estoque, movimentações e NFC-e
create extension if not exists pgcrypto;

-- status 'pronta' nos pedidos
alter table public.confeitaria_encomendas drop constraint if exists confeitaria_encomendas_status_check;
alter table public.confeitaria_encomendas add constraint confeitaria_encomendas_status_check
  check (status in ('nova','confirmada','em_producao','pronta','entregue','cancelada'));
alter table public.confeitaria_encomendas add column if not exists atualizado_em timestamptz not null default now();

create table if not exists public.confeitaria_estoque (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 160),
  unidade text not null default 'un' check (char_length(unidade) between 1 and 20),
  quantidade numeric(14,3) not null default 0,
  custo_medio numeric(12,4) not null default 0 check (custo_medio >= 0),
  ultimo_custo numeric(12,4) not null default 0 check (ultimo_custo >= 0),
  estoque_minimo numeric(14,3) not null default 0 check (estoque_minimo >= 0),
  validade date,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists confeitaria_estoque_nome_unidade_uidx
  on public.confeitaria_estoque (lower(nome), lower(unidade)) where ativo;

create table if not exists public.confeitaria_notas_importadas (
  id uuid primary key default gen_random_uuid(),
  chave_acesso text not null unique check (chave_acesso ~ '^[0-9]{44}$'),
  url_consulta text,
  emitente text,
  data_emissao timestamptz,
  valor_total numeric(12,2),
  itens jsonb not null default '[]'::jsonb,
  importado_por uuid,
  criado_em timestamptz not null default now()
);

create table if not exists public.confeitaria_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.confeitaria_estoque(id) on delete restrict,
  tipo text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade numeric(14,3) not null,
  custo_unitario numeric(12,4),
  origem text not null default 'manual' check (origem in ('manual','nfce','ajuste')),
  nota_id uuid references public.confeitaria_notas_importadas(id) on delete set null,
  observacao text check (char_length(coalesce(observacao,'')) <= 500),
  criado_por uuid,
  criado_em timestamptz not null default now()
);
create index if not exists confeitaria_mov_item_idx on public.confeitaria_movimentacoes(item_id, criado_em desc);

alter table public.confeitaria_estoque enable row level security;
alter table public.confeitaria_movimentacoes enable row level security;
alter table public.confeitaria_notas_importadas enable row level security;

-- Pedidos: público insere; só autenticado lê/atualiza
drop policy if exists "autenticado le encomendas" on public.confeitaria_encomendas;
create policy "autenticado le encomendas" on public.confeitaria_encomendas
  for select to authenticated using (true);
drop policy if exists "autenticado atualiza encomendas" on public.confeitaria_encomendas;
create policy "autenticado atualiza encomendas" on public.confeitaria_encomendas
  for update to authenticated using (true) with check (true);
grant select, update on public.confeitaria_encomendas to authenticated;

-- Produtos: autenticado gerencia cardápio
drop policy if exists "autenticado gerencia produtos" on public.confeitaria_produtos;
create policy "autenticado gerencia produtos" on public.confeitaria_produtos
  for all to authenticated using (true) with check (true);
grant insert, update, delete on public.confeitaria_produtos to authenticated;

-- Estoque/movimentações/notas: só autenticado
drop policy if exists "autenticado gerencia estoque" on public.confeitaria_estoque;
create policy "autenticado gerencia estoque" on public.confeitaria_estoque
  for all to authenticated using (true) with check (true);
drop policy if exists "autenticado gerencia movimentacoes" on public.confeitaria_movimentacoes;
create policy "autenticado gerencia movimentacoes" on public.confeitaria_movimentacoes
  for all to authenticated using (true) with check (true);
drop policy if exists "autenticado gerencia notas" on public.confeitaria_notas_importadas;
create policy "autenticado gerencia notas" on public.confeitaria_notas_importadas
  for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.confeitaria_estoque to authenticated;
grant select, insert, update, delete on public.confeitaria_movimentacoes to authenticated;
grant select, insert, update, delete on public.confeitaria_notas_importadas to authenticated;

-- Função transacional: registrar movimentação e atualizar saldo/custo
create or replace function public.confeitaria_registrar_movimentacao(
  p_item_id uuid, p_tipo text, p_quantidade numeric,
  p_custo_unitario numeric default null, p_origem text default 'manual',
  p_nota_id uuid default null, p_observacao text default null)
returns public.confeitaria_estoque
language plpgsql security invoker set search_path = public as $$
declare v_item public.confeitaria_estoque; v_nova_qtd numeric; v_delta numeric;
begin
  if auth.uid() is null then raise exception 'login necessario'; end if;
  select * into v_item from public.confeitaria_estoque where id = p_item_id for update;
  if not found then raise exception 'item nao encontrado'; end if;
  if p_tipo = 'entrada' then v_delta := abs(p_quantidade);
  elsif p_tipo = 'saida' then v_delta := -abs(p_quantidade);
  elsif p_tipo = 'ajuste' then v_delta := p_quantidade - v_item.quantidade;
  else raise exception 'tipo invalido'; end if;
  v_nova_qtd := v_item.quantidade + v_delta;
  insert into public.confeitaria_movimentacoes(item_id,tipo,quantidade,custo_unitario,origem,nota_id,observacao,criado_por)
  values (p_item_id,p_tipo,case when p_tipo='ajuste' then v_delta else abs(p_quantidade) end,
          p_custo_unitario,p_origem,p_nota_id,p_observacao,auth.uid());
  update public.confeitaria_estoque set
    quantidade = v_nova_qtd,
    custo_medio = case when p_tipo='entrada' and p_custo_unitario is not null and v_nova_qtd > 0
      then ((v_item.quantidade * v_item.custo_medio) + (abs(p_quantidade) * p_custo_unitario)) / v_nova_qtd
      else custo_medio end,
    ultimo_custo = case when p_tipo='entrada' and p_custo_unitario is not null then p_custo_unitario else ultimo_custo end,
    atualizado_em = now()
  where id = p_item_id returning * into v_item;
  return v_item;
end $$;
revoke all on function public.confeitaria_registrar_movimentacao(uuid,text,numeric,numeric,text,uuid,text) from public, anon;
grant execute on function public.confeitaria_registrar_movimentacao(uuid,text,numeric,numeric,text,uuid,text) to authenticated;

select 'ok' as resultado,
 (select count(*) from public.confeitaria_produtos) as produtos,
 (select count(*) from public.confeitaria_estoque) as itens_estoque;
