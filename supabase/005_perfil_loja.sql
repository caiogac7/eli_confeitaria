-- Meu perfil (dados pessoais editáveis) + dados da loja usados no site.
-- Perfil: cada usuário autorizado só lê/edita o próprio registro (pelo e-mail
-- do login). Loja: leitura pública (site mostra WhatsApp/retirada), escrita
-- só para os e-mails autorizados (Eli e Caio).
create extension if not exists pgcrypto;

create table if not exists public.confeitaria_perfis (
  email text primary key check (email = lower(email)),
  nome_exibicao text check (char_length(coalesce(nome_exibicao,'')) <= 120),
  telefone text check (char_length(coalesce(telefone,'')) <= 30),
  cep text check (char_length(coalesce(cep,'')) <= 12),
  rua text check (char_length(coalesce(rua,'')) <= 200),
  numero text check (char_length(coalesce(numero,'')) <= 30),
  complemento text check (char_length(coalesce(complemento,'')) <= 120),
  bairro text check (char_length(coalesce(bairro,'')) <= 120),
  cidade text check (char_length(coalesce(cidade,'')) <= 120),
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.confeitaria_perfis enable row level security;

drop policy if exists "autorizado le proprio perfil" on public.confeitaria_perfis;
create policy "autorizado le proprio perfil" on public.confeitaria_perfis
  for select to authenticated
  using (public.confeitaria_tem_acesso()
         and email = lower(coalesce(auth.jwt() ->> 'email','')));
drop policy if exists "autorizado cria proprio perfil" on public.confeitaria_perfis;
create policy "autorizado cria proprio perfil" on public.confeitaria_perfis
  for insert to authenticated
  with check (public.confeitaria_tem_acesso()
         and email = lower(coalesce(auth.jwt() ->> 'email','')));
drop policy if exists "autorizado edita proprio perfil" on public.confeitaria_perfis;
create policy "autorizado edita proprio perfil" on public.confeitaria_perfis
  for update to authenticated
  using (public.confeitaria_tem_acesso()
         and email = lower(coalesce(auth.jwt() ->> 'email','')))
  with check (public.confeitaria_tem_acesso()
         and email = lower(coalesce(auth.jwt() ->> 'email','')));
grant select, insert, update on public.confeitaria_perfis to authenticated;

create table if not exists public.confeitaria_loja (
  id int primary key check (id = 1),
  nome_loja text not null default 'Delícias da Eli'
    check (char_length(nome_loja) between 2 and 120),
  whatsapp_encomendas text check (char_length(coalesce(whatsapp_encomendas,'')) <= 30),
  endereco_retirada text check (char_length(coalesce(endereco_retirada,'')) <= 300),
  cidade text check (char_length(coalesce(cidade,'')) <= 120),
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  atualizado_em timestamptz not null default now()
);
alter table public.confeitaria_loja enable row level security;

drop policy if exists "loja publica" on public.confeitaria_loja;
create policy "loja publica" on public.confeitaria_loja
  for select to anon, authenticated using (true);
drop policy if exists "autorizado edita loja" on public.confeitaria_loja;
create policy "autorizado edita loja" on public.confeitaria_loja
  for insert to authenticated
  with check (public.confeitaria_tem_acesso());
drop policy if exists "autorizado atualiza loja" on public.confeitaria_loja;
create policy "autorizado atualiza loja" on public.confeitaria_loja
  for update to authenticated
  using (public.confeitaria_tem_acesso())
  with check (public.confeitaria_tem_acesso());
grant select on public.confeitaria_loja to anon, authenticated;
grant insert, update on public.confeitaria_loja to authenticated;

insert into public.confeitaria_loja (id, nome_loja, cidade, uf)
values (1, 'Delícias da Eli', 'Teresópolis', 'RJ')
on conflict (id) do nothing;

select 'ok' as resultado,
  (select count(*) from public.confeitaria_loja) as loja,
  (select count(*) from public.confeitaria_perfis) as perfis;
