-- Acesso restrito: só e-mails autorizados entram no painel da confeitaria.
-- (O projeto Supabase é compartilhado com o Controle de Finanças, por isso
--  não desativamos o cadastro geral; o bloqueio é por lista de e-mails + RLS.)
create table if not exists public.confeitaria_usuarios_autorizados (
  email text primary key check (email = lower(email)),
  nome text,
  criado_em timestamptz not null default now()
);
alter table public.confeitaria_usuarios_autorizados enable row level security;
-- sem policies: ninguém lê/escreve pela API; só via SQL administrativo

insert into public.confeitaria_usuarios_autorizados(email,nome) values
  ('caiogarcia2020@gmail.com','Caio'),
  ('elicc322@gmail.com','Eli')
on conflict (email) do nothing;

create or replace function public.confeitaria_tem_acesso()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.confeitaria_usuarios_autorizados u
    where u.email = lower(coalesce(auth.jwt() ->> 'email',''))
  );
$$;
revoke all on function public.confeitaria_tem_acesso() from public;
grant execute on function public.confeitaria_tem_acesso() to authenticated;

-- Reaplica policies do painel exigindo acesso autorizado
drop policy if exists "autenticado le encomendas" on public.confeitaria_encomendas;
create policy "autenticado le encomendas" on public.confeitaria_encomendas
  for select to authenticated using (public.confeitaria_tem_acesso());
drop policy if exists "autenticado atualiza encomendas" on public.confeitaria_encomendas;
create policy "autenticado atualiza encomendas" on public.confeitaria_encomendas
  for update to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());
drop policy if exists "autenticado gerencia produtos" on public.confeitaria_produtos;
create policy "autenticado gerencia produtos" on public.confeitaria_produtos
  for all to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());
drop policy if exists "autenticado gerencia estoque" on public.confeitaria_estoque;
create policy "autenticado gerencia estoque" on public.confeitaria_estoque
  for all to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());
drop policy if exists "autenticado gerencia movimentacoes" on public.confeitaria_movimentacoes;
create policy "autenticado gerencia movimentacoes" on public.confeitaria_movimentacoes
  for all to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());
drop policy if exists "autenticado gerencia notas" on public.confeitaria_notas_importadas;
create policy "autenticado gerencia notas" on public.confeitaria_notas_importadas
  for all to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());

select email from public.confeitaria_usuarios_autorizados order by email;
