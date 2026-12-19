-- As tabelas de backup criadas com SELECT ... INTO em 19/12/2026 nasceram
-- sem RLS e com grants padrao do Supabase para anon/authenticated, ou seja,
-- legiveis e editaveis pela API publica. Backup e arquivo interno: fecha.
-- (DDL de protecao; nenhum dado e alterado, por isso sem novo backup.)
do $$
declare t text;
begin
  foreach t in array array[
    'confeitaria_loja_bkp_20261219',
    'confeitaria_produtos_bkp_20261219',
    'confeitaria_simulador_opcoes_bkp_20261219']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;
