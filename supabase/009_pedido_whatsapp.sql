-- Pedido público com número amigável (#1001...) + WhatsApp da Eli.
-- O cliente anônimo NÃO insere nem lê a tabela direto: cria o pedido pela
-- função RPC SECURITY DEFINER criar_pedido_publico, que valida os campos,
-- grava com status 'nova' e devolve só o numero_pedido gerado.
-- Regra do Caio: backup com SELECT ... INTO antes do UPDATE de backfill.

create table if not exists public.confeitaria_encomendas_bkp_20261219_pedido as
  select * from public.confeitaria_encomendas;
alter table public.confeitaria_encomendas_bkp_20261219_pedido enable row level security;
revoke all on public.confeitaria_encomendas_bkp_20261219_pedido from anon, authenticated;

create sequence if not exists public.confeitaria_pedido_numero_seq
  start with 1001 increment by 1;

alter table public.confeitaria_encomendas
  add column if not exists numero_pedido bigint,
  add column if not exists horario_desejado text
    check (char_length(coalesce(horario_desejado,'')) <= 60),
  add column if not exists recebimento text
    check (recebimento is null or recebimento in ('retirada','entrega')),
  add column if not exists endereco_entrega text
    check (char_length(coalesce(endereco_entrega,'')) <= 300),
  add column if not exists valor_sinal numeric(10,2)
    check (valor_sinal is null or valor_sinal >= 0);

-- Backfill de pedidos antigos (backup feito acima), em ordem de chegada.
update public.confeitaria_encomendas e
set numero_pedido = nextval('public.confeitaria_pedido_numero_seq')
where e.numero_pedido is null;

alter table public.confeitaria_encomendas
  alter column numero_pedido set default nextval('public.confeitaria_pedido_numero_seq'),
  alter column numero_pedido set not null;
alter sequence public.confeitaria_pedido_numero_seq
  owned by public.confeitaria_encomendas.numero_pedido;
create unique index if not exists confeitaria_encomendas_numero_uidx
  on public.confeitaria_encomendas (numero_pedido);

create or replace function public.criar_pedido_publico(
  p_nome_cliente text,
  p_whatsapp text,
  p_produto text,
  p_quantidade int default 1,
  p_data_entrega date default null,
  p_horario_desejado text default null,
  p_recebimento text default 'retirada',
  p_endereco_entrega text default null,
  p_observacoes text default null,
  p_valor_estimado numeric default null,
  p_detalhes jsonb default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_nome text := trim(coalesce(p_nome_cliente,''));
  v_whats text := trim(coalesce(p_whatsapp,''));
  v_produto text := trim(coalesce(p_produto,''));
  v_qtd int := coalesce(p_quantidade, 1);
  v_recebimento text := coalesce(nullif(trim(coalesce(p_recebimento,'')),''), 'retirada');
  v_endereco text := nullif(trim(coalesce(p_endereco_entrega,'')),'');
  v_numero bigint;
begin
  if char_length(v_nome) not between 2 and 120 then
    raise exception 'Informe seu nome.'; end if;
  if char_length(regexp_replace(v_whats,'\D','','g')) not between 8 and 15
     or char_length(v_whats) > 30 then
    raise exception 'Informe um WhatsApp válido com DDD.'; end if;
  if char_length(v_produto) not between 2 and 160 then
    raise exception 'Escolha o produto.'; end if;
  if v_qtd not between 1 and 100 then
    raise exception 'Quantidade inválida.'; end if;
  if v_recebimento not in ('retirada','entrega') then
    raise exception 'Escolha retirada ou entrega.'; end if;
  if v_recebimento = 'entrega' and v_endereco is null then
    raise exception 'Informe o endereço de entrega.'; end if;
  if char_length(coalesce(p_observacoes,'')) > 1000 then
    raise exception 'Observações muito longas.'; end if;
  if p_valor_estimado is not null
     and (p_valor_estimado < 0 or p_valor_estimado > 100000) then
    raise exception 'Valor estimado inválido.'; end if;

  insert into public.confeitaria_encomendas (
    nome_cliente, whatsapp, produto, quantidade, data_entrega,
    horario_desejado, recebimento, endereco_entrega, observacoes,
    status, valor_estimado, valor_sinal, detalhes)
  values (
    v_nome, v_whats, v_produto, v_qtd, p_data_entrega,
    nullif(trim(coalesce(p_horario_desejado,'')),''), v_recebimento,
    case when v_recebimento = 'entrega' then v_endereco else null end,
    nullif(trim(coalesce(p_observacoes,'')),''), 'nova',
    p_valor_estimado,
    case when p_valor_estimado is null then null
         else round(p_valor_estimado / 2, 2) end,
    p_detalhes)
  returning numero_pedido into v_numero;
  return v_numero;
end $$;
revoke all on function public.criar_pedido_publico(
  text,text,text,int,date,text,text,text,text,numeric,jsonb) from public;
grant execute on function public.criar_pedido_publico(
  text,text,text,int,date,text,text,text,text,numeric,jsonb)
  to anon, authenticated;

-- Fecha a tabela para o público: sem SELECT/INSERT direto do anon
-- (a criação passa só pela RPC acima). Painel autorizado segue lendo
-- e atualizando status pelas policies existentes.
drop policy if exists "qualquer pessoa pode encomendar" on public.confeitaria_encomendas;
revoke all on public.confeitaria_encomendas from anon;
revoke insert, delete, truncate, references, trigger
  on public.confeitaria_encomendas from authenticated;
grant select, update on public.confeitaria_encomendas to authenticated;

select 'ok' as resultado,
  (select count(*) from public.confeitaria_encomendas) as pedidos,
  (select last_value from public.confeitaria_pedido_numero_seq) as sequencia;
