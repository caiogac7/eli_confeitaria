# Delícias da Eli — site e sistema da confeitaria

Site público: https://eliconfeitaria.vercel.app
Painel (login): https://eliconfeitaria.vercel.app/painel

Ideias, nome, regras e parser de NFC-e reaproveitados do projeto
`caiogac7/delicias-da-eli` (vitrine + gestão, custo/margem, sinal de reserva,
importação de NFC-e por QR Code, mobile-first, pt-BR, America/Sao_Paulo).

## O que funciona

- **Site**: cardápio vindo do banco, **simulador de preços de bolo**
  (tamanho/peso/fatias, massa, recheio, cobertura, adicionais, preço estimado,
  preço por fatia e sinal de 50%), botão que transforma a simulação em
  encomenda já preenchida, formulário de encomenda gravando no banco.
- **Painel logado** (`/painel`): resumo, **pedidos** com mudança de status
  (nova → confirmada → em produção → pronta → entregue/cancelada),
  **estoque** de insumos com entrada/saída/ajuste, custo médio e último custo,
  estoque mínimo com alerta, validade e histórico de movimentações,
  **importação de NFC-e** por câmera (QR Code), URL ou chave, com prévia
  editável, vínculo com item existente ou novo e bloqueio de nota duplicada,
  **preços do simulador** editáveis e **cardápio** editável.

## Primeiro acesso (Eli e Caio)

Só os e-mails autorizados entram no painel (tabela
`confeitaria_usuarios_autorizados`): `elicc322@gmail.com` e
`caiogarcia2020@gmail.com`. Para liberar outro e-mail, inserir nessa tabela
via SQL no Supabase.

1. Abrir `/painel` e clicar em **"Entrar com Google"**, escolhendo a conta
   do e-mail autorizado. Nome e foto do perfil entram automaticamente;
   não precisa criar senha.
2. Reserva: e-mail e senha — na primeira vez, digitar o e-mail autorizado,
   criar uma senha e clicar em **"Primeiro acesso: criar minha conta"**.
   "Esqueci minha senha" envia link de recuperação.

O provedor Google já está habilitado no Supabase e o redirect
`https://eliconfeitaria.vercel.app/painel` está na lista de URLs permitidas
(Authentication > URL Configuration). Conta Google fora da lista de
autorizados vê a tela de acesso negado e não enxerga dados (RLS).

Quem criar conta com e-mail não autorizado não enxerga pedidos nem estoque
(bloqueio por RLS no banco).

## Importar estoque pela NFC-e

1. Painel → aba **Importar NFC-e** → **Escanear QR Code** (câmera do celular)
   ou cole a URL do QR / a chave de 44 dígitos.
2. O sistema busca os itens na consulta pública da SEFAZ (só portais fiscais
   `.gov.br`). Se a SEFAZ pedir captcha ou mudar o layout, a prévia abre para
   lançar os itens manualmente, com link para a consulta da nota.
3. Confira a prévia: descrição, quantidade, unidade, valor unitário e em qual
   item de estoque cada linha entra (existente ou novo).
4. **Confirmar importação**: gera entrada no estoque, atualiza custo médio e
   último custo, e registra a chave da nota para não importar duplicado.

## Trocar conteúdo

- **Preços do simulador e cardápio**: direto no painel (abas próprias).
- **Nome/WhatsApp/fotos**: nome atual "Delícias da Eli" (do projeto antigo);
  WhatsApp oficial ainda não cadastrado — quando tiver, colocar no rodapé e na
  confirmação em `public/index.html`. Fotos: campo `imagem_url` em
  `confeitaria_produtos`.
- **Sabores/preços oficiais**: os atuais são de exemplo; editar no painel.

## Técnica

- Front estático em `public/` (HTML/CSS/JS puro), funções em `api/`
  (`produtos`, `encomenda`, `nfce`) na Vercel. Commit na `main` publica.
- Banco Supabase (projeto compartilhado com o Controle de Finanças; tabelas
  prefixadas `confeitaria_`, sem tocar nas tabelas de finanças).
  Migrations em `supabase/`: `schema.sql`, `002_sistema.sql`,
  `003_acesso.sql`, `004_simulador.sql`.
- A chave em `public/js/config.js` é a **publishable/anon** do Supabase:
  pública por desenho, protegida por RLS. Nunca colocar `service_role`/secret
  no código. Se um dia cadastrarem `SUPABASE_URL`/`SUPABASE_ANON_KEY` na
  Vercel, as funções `api/` passam a usar as variáveis.
- Regra do Caio: backup com `SELECT ... INTO` antes de UPDATE/DELETE/TRUNCATE
  em massa no banco.
