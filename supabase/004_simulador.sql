-- Simulador de preços de bolo (ideia reaproveitada do Delícias da Eli:
-- custo/margem e sinal de reserva; aqui tabela editável no painel)
create table if not exists public.confeitaria_simulador_opcoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('tamanho','massa','recheio','cobertura','adicional')),
  nome text not null check (char_length(nome) between 2 and 120),
  preco numeric(10,2) not null default 0 check (preco >= 0),
  preco_por_kg numeric(10,2) not null default 0 check (preco_por_kg >= 0),
  peso_kg numeric(6,3),
  fatias int,
  ordem int not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.confeitaria_simulador_opcoes enable row level security;
drop policy if exists "simulador publico" on public.confeitaria_simulador_opcoes;
create policy "simulador publico" on public.confeitaria_simulador_opcoes
  for select to anon, authenticated using (ativo = true);
drop policy if exists "autenticado gerencia simulador" on public.confeitaria_simulador_opcoes;
create policy "autenticado gerencia simulador" on public.confeitaria_simulador_opcoes
  for all to authenticated using (public.confeitaria_tem_acesso()) with check (public.confeitaria_tem_acesso());
grant select on public.confeitaria_simulador_opcoes to anon, authenticated;
grant insert, update, delete on public.confeitaria_simulador_opcoes to authenticated;

alter table public.confeitaria_encomendas add column if not exists valor_estimado numeric(10,2);
alter table public.confeitaria_encomendas add column if not exists detalhes jsonb;

insert into public.confeitaria_simulador_opcoes (tipo,nome,preco,preco_por_kg,peso_kg,fatias,ordem)
select * from (values
('tamanho','Pequeno (1 kg)',0,65.00,1.000,10,1),
('tamanho','Médio (2 kg)',0,62.00,2.000,20,2),
('tamanho','Grande (3 kg)',0,60.00,3.000,30,3),
('tamanho','Festa (5 kg)',0,58.00,5.000,50,4),
('massa','Chocolate',0,0,null,null,1),
('massa','Baunilha',0,0,null,null,2),
('massa','Cenoura',0,3.00,null,null,3),
('massa','Red velvet',0,8.00,null,null,4),
('recheio','Brigadeiro',0,0,null,null,1),
('recheio','Beijinho de coco',0,2.00,null,null,2),
('recheio','Morango com chantilly',0,10.00,null,null,3),
('recheio','Ninho com Nutella',0,14.00,null,null,4),
('recheio','Doce de leite',0,6.00,null,null,5),
('cobertura','Chantilly',0,0,null,null,1),
('cobertura','Ganache de chocolate',0,8.00,null,null,2),
('cobertura','Pasta americana',0,18.00,null,null,3),
('cobertura','Sem cobertura (naked cake)',0,0,null,null,4),
('adicional','Topo de bolo personalizado',25.00,0,null,null,1),
('adicional','Frutas frescas por cima',30.00,0,null,null,2),
('adicional','Flores naturais',35.00,0,null,null,3),
('adicional','Recheio extra',0,10.00,null,null,4)
) as v(tipo,nome,preco,preco_por_kg,peso_kg,fatias,ordem)
where not exists (select 1 from public.confeitaria_simulador_opcoes o where o.tipo=v.tipo and o.nome=v.nome);

select tipo,count(*) from public.confeitaria_simulador_opcoes group by tipo order by tipo;
