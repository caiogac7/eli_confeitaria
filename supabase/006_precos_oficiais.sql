-- Preços oficiais da tabela Delícias da Eli (PDF enviado por Caio em
-- 19/12/2026, tabela de 26/02/2026). Substitui os preços de exemplo onde a
-- tabela cobre: tortas PP/P/M/G, massa, recheios, docinhos e contato da loja.
-- Coberturas do simulador NÃO estão na tabela: continuam como exemplo.
-- Regra do Caio: backup com SELECT ... INTO antes de UPDATE/DELETE.
-- Backup (equivalente ao SELECT ... INTO do Caio, idempotente)
create table if not exists public.confeitaria_produtos_bkp_20261219 as
  select * from public.confeitaria_produtos;
create table if not exists public.confeitaria_simulador_opcoes_bkp_20261219 as
  select * from public.confeitaria_simulador_opcoes;
create table if not exists public.confeitaria_loja_bkp_20261219 as
  select * from public.confeitaria_loja;

-- Contato oficial da tabela (WhatsApp, endereço de retirada)
update public.confeitaria_loja set
  nome_loja = 'Delícias da Eli',
  whatsapp_encomendas = '(21) 99124-7600',
  endereco_retirada = 'Estrada Rio Bahia, km 66 — Providência',
  cidade = 'Teresópolis', uf = 'RJ', atualizado_em = now()
where id = 1;

-- Cardápio: desativa os exemplos e entra o oficial
update public.confeitaria_produtos set ativo = false
where nome in ('Bolo de chocolate com brigadeiro','Bolo de cenoura com chocolate',
  'Bolo de morango com chantilly','Brigadeiros gourmet','Beijinhos','Kit festa simples');

insert into public.confeitaria_produtos (nome,categoria,descricao,preco,unidade,ordem,ativo)
select * from (values
('Torta PP','bolos','Serve em média 15 fatias. Massa branca com recheio tradicional. Massa de chocolate +R$ 7,00; recheio gourmet a partir de +R$ 20,00.',115.00,'15 fatias',1,true),
('Torta P','bolos','Serve em média 30 fatias. Massa branca com recheio tradicional. Massa de chocolate +R$ 7,00; recheio gourmet a partir de +R$ 20,00.',175.00,'30 fatias',2,true),
('Torta M','bolos','Serve em média 40 fatias. Massa branca com recheio tradicional. Massa de chocolate +R$ 7,00; recheio gourmet a partir de +R$ 20,00.',230.00,'40 fatias',3,true),
('Torta G','bolos','Serve em média 55 fatias. Massa branca com recheio tradicional. Massa de chocolate +R$ 7,00; recheio gourmet a partir de +R$ 20,00.',260.00,'55 fatias',4,true),
('Docinhos tradicionais (cento)','doces','Brigadeiro, beijinho ou cajuzinho. Escolha até três sabores por cento.',140.00,'cento',5,true),
('Docinhos gourmet (cento)','doces','Ferrero Rocher, Kinder Bueno, M&M, Ninho com Nutella, brigadeiro meio amargo, ao leite ou branco. Escolha até três sabores por cento.',210.00,'cento',6,true)
) as v(nome,categoria,descricao,preco,unidade,ordem,ativo)
where not exists (select 1 from public.confeitaria_produtos p where p.nome = v.nome);

update public.confeitaria_produtos p set preco = v.preco, ativo = true
from (values
('Torta PP',115.00),('Torta P',175.00),('Torta M',230.00),('Torta G',260.00),
('Docinhos tradicionais (cento)',140.00),('Docinhos gourmet (cento)',210.00)
) as v(nome,preco) where p.nome = v.nome;

-- Simulador: tamanhos, massas e recheios oficiais; exemplos fora da tabela saem
update public.confeitaria_simulador_opcoes set ativo = false
where (tipo = 'tamanho' and nome not in ('PP (15 fatias)','P (30 fatias)','M (40 fatias)','G (55 fatias)'))
   or (tipo = 'massa' and nome not in ('Branca','Chocolate'))
   or (tipo = 'adicional' and nome not in ('Gotas de chocolate (por camada)'));

insert into public.confeitaria_simulador_opcoes (tipo,nome,preco,preco_por_kg,peso_kg,fatias,ordem,ativo)
select * from (values
('tamanho','PP (15 fatias)',115.00,0,null::numeric,15,1,true),
('tamanho','P (30 fatias)',175.00,0,null::numeric,30,2,true),
('tamanho','M (40 fatias)',230.00,0,null::numeric,40,3,true),
('tamanho','G (55 fatias)',260.00,0,null::numeric,55,4,true),
('massa','Branca',0,0,null::numeric,null::int,1,true),
('massa','Chocolate',7.00,0,null::numeric,null::int,2,true),
('recheio','Dois Amores',0,0,null::numeric,null::int,1,true),
('recheio','Brigadeiro de Chocolate',0,0,null::numeric,null::int,2,true),
('recheio','Brigadeiro de Ninho',0,0,null::numeric,null::int,3,true),
('recheio','Coco',0,0,null::numeric,null::int,4,true),
('recheio','Brigadeiro de Amendoim',0,0,null::numeric,null::int,5,true),
('recheio','Prestígio',0,0,null::numeric,null::int,6,true),
('recheio','Ninho com Ameixa (gourmet)',20.00,0,null::numeric,null::int,7,true),
('recheio','Ninho com Abacaxi (gourmet)',20.00,0,null::numeric,null::int,8,true),
('recheio','Ninho com Morango (gourmet)',20.00,0,null::numeric,null::int,9,true),
('recheio','Ninho com Nutella (gourmet)',20.00,0,null::numeric,null::int,10,true),
('recheio','Brigadeiro de Doce de Leite (gourmet)',20.00,0,null::numeric,null::int,11,true),
('adicional','Gotas de chocolate (por camada)',5.00,0,null::numeric,null::int,1,true)
) as v(tipo,nome,preco,preco_por_kg,peso_kg,fatias,ordem,ativo)
where not exists (select 1 from public.confeitaria_simulador_opcoes o
                  where o.tipo = v.tipo and o.nome = v.nome);

-- Opções que já existiam com preço de exemplo recebem o preço oficial
update public.confeitaria_simulador_opcoes o set preco = v.preco, preco_por_kg = 0,
  fatias = v.fatias, ordem = v.ordem, ativo = true
from (values
('tamanho','PP (15 fatias)',115.00,15,1),('tamanho','P (30 fatias)',175.00,30,2),
('tamanho','M (40 fatias)',230.00,40,3),('tamanho','G (55 fatias)',260.00,55,4),
('massa','Branca',0,null::int,1),('massa','Chocolate',7.00,null::int,2),
('recheio','Dois Amores',0,null::int,1),('recheio','Brigadeiro de Chocolate',0,null::int,2),
('recheio','Brigadeiro de Ninho',0,null::int,3),('recheio','Coco',0,null::int,4),
('recheio','Brigadeiro de Amendoim',0,null::int,5),('recheio','Prestígio',0,null::int,6),
('recheio','Ninho com Ameixa (gourmet)',20.00,null::int,7),
('recheio','Ninho com Abacaxi (gourmet)',20.00,null::int,8),
('recheio','Ninho com Morango (gourmet)',20.00,null::int,9),
('recheio','Ninho com Nutella (gourmet)',20.00,null::int,10),
('recheio','Brigadeiro de Doce de Leite (gourmet)',20.00,null::int,11),
('adicional','Gotas de chocolate (por camada)',5.00,null::int,1)
) as v(tipo,nome,preco,fatias,ordem)
where o.tipo = v.tipo and o.nome = v.nome;

-- Recheios antigos de exemplo que não são os da tabela saem do simulador
-- (coberturas ficam: a tabela não fala de cobertura, seguem como exemplo)
update public.confeitaria_simulador_opcoes set ativo = false
where tipo = 'recheio' and nome not in (
  'Dois Amores','Brigadeiro de Chocolate','Brigadeiro de Ninho','Coco',
  'Brigadeiro de Amendoim','Prestígio','Ninho com Ameixa (gourmet)',
  'Ninho com Abacaxi (gourmet)','Ninho com Morango (gourmet)',
  'Ninho com Nutella (gourmet)','Brigadeiro de Doce de Leite (gourmet)');

select 'ok' as resultado,
  (select count(*) from public.confeitaria_produtos where ativo) as produtos_ativos,
  (select count(*) from public.confeitaria_simulador_opcoes where ativo) as opcoes_ativas,
  (select whatsapp_encomendas from public.confeitaria_loja where id=1) as whatsapp_loja;
