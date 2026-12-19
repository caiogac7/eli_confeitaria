# Delícias da Eli — site e sistema da confeitaria

Site público: https://eliconfeitaria.vercel.app
Painel (login): https://eliconfeitaria.vercel.app/painel

Ideias, nome, regras e parser de NFC-e reaproveitados do projeto
`caiogac7/delicias-da-eli` (vitrine + gestão, custo/margem, sinal de reserva,
importação de NFC-e por QR Code, mobile-first, pt-BR, America/Sao_Paulo).

## O que funciona

- **Site**: preços oficiais PP/P/M/G na primeira dobra, cardápio vindo do banco, **simulador de preços de bolo**
  (tamanho/peso/fatias, massa, recheio, cobertura, adicionais, preço estimado,
  preço por fatia e sinal de 50%), botão que transforma a simulação em
  encomenda já preenchida, formulário de encomenda gravando no banco.
- **Painel logado** (`/painel`): resumo, **pedidos** com número em destaque,
  busca pelo número e mudança de status
  (nova → confirmada → em produção → pronta → entregue/cancelada),
  **estoque** de insumos com entrada/saída/ajuste, custo médio e último custo,
  estoque mínimo com alerta, validade e histórico de movimentações,
  **importação de NFC-e** por PDF do DANFE (lido no navegador), câmera
  (QR Code) ou URL completa do QR, com prévia editável, vínculo com item
  existente ou novo e bloqueio de nota duplicada, **preços do simulador**
  editáveis, **cardápio** editável e **Meu perfil** (nome, telefone/WhatsApp
  e endereço completos de cada usuário autorizado, mais WhatsApp de
  encomendas e endereço de retirada da loja, mostrados no site).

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

1. Painel → aba **Importar NFC-e** → **envie o PDF do DANFE** (caminho
   confiável: itens lidos no próprio aparelho), escaneie o QR Code ou cole a
   URL completa do QR. Só a chave de 44 dígitos não consulta a SEFAZ — falta
   o código de segurança que vai na URL do QR; nesse caso a tela avisa e a
   prévia manual fica disponível, com a chave registrada.
2. Pela URL, `api/nfce.js` busca a consulta pública da SEFAZ simulando
   navegador (headers, cookies, redirecionamentos validados, retry curto,
   cache por chave; só portais fiscais `.gov.br`) e extrai emitente, nota
   (chave, emissão, total, descontos, pagamento) e itens do `#tabResult`.
   Limitação comprovada com nota real em 19/12/2026: a SEFAZ-RJ bloqueia IP
   de datacenter (página de sigilo fiscal no `consultadfe` e desafio
   anti-robô no `www4`), então a consulta vinda do servidor da Vercel é
   barrada pelo IP, não pelo código. Nesse caso a tela diz o motivo real e
   oferece abrir a consulta no celular (IP residencial/móvel passa) e
   importar pelo PDF. O painel tenta primeiro consultar direto do aparelho
   (funciona onde o portal permite CORS), depois pelo servidor; se ambos
   falharem, abre a caixa para colar o conteúdo copiado da consulta aberta
   no celular ou enviar a página salva (.html/.txt), parseado no aparelho
   pelo mesmo parser (`public/js/nfce-html.js`). A leitura do QR usa câmera
   traseira em tela cheia (getUserMedia + jsQR/BarcodeDetector, toque para
   focar, lanterna quando houver) com alternativa de foto pela câmera
   nativa (`capture=environment`), decodificada da imagem. Sem evasão de CAPTCHA nem proxy pago; se um dia houver
   um IP residencial autorizado para consultar, o parser já está pronto.
3. Confira a prévia: descrição, quantidade, unidade, valor unitário e em qual
   item de estoque cada linha entra (existente ou novo).
4. **Confirmar importação**: gera entrada no estoque, atualiza custo médio e
   último custo, e registra a chave da nota para não importar duplicado.

## Trocar conteúdo

- **Preços do simulador e cardápio**: direto no painel (abas próprias).
- **Nome/WhatsApp/endereço**: editáveis no painel, aba **Meu perfil** >
  Dados da loja; o site mostra no rodapé com link de WhatsApp. Valores atuais
  vieram da tabela oficial (WhatsApp e Estrada Rio Bahia, km 66, Providência).
  Fotos: campo `imagem_url` em `confeitaria_produtos` (ainda sem fotos).
- **Preços oficiais** (tabela de 26/02/2026, aplicada em 19/12/2026):
  tortas PP 15 fatias R$ 115, P 30 fatias R$ 175, M 40 fatias R$ 230,
  G 55 fatias R$ 260 (massa branca + recheio tradicional); massa de
  chocolate +R$ 7; recheio gourmet a partir de +R$ 20; gotas de chocolate
  +R$ 5/camada; docinhos tradicionais R$ 140/cento e gourmet R$ 210/cento.
  Coberturas do simulador não estão na tabela e seguem como exemplo.

## Técnica

- Front estático em `public/` (HTML/CSS/JS puro), funções em `api/`
  (`produtos`, `encomenda`, `nfce`) na Vercel. Commit na `main` publica.
- Banco Supabase (projeto compartilhado com o Controle de Finanças; tabelas
  prefixadas `confeitaria_`, sem tocar nas tabelas de finanças).
  Migrations em `supabase/`: `schema.sql`, `002_sistema.sql`,
  `003_acesso.sql`, `004_simulador.sql`, `005_perfil_loja.sql`,
  `006_precos_oficiais.sql`, `007_vinculos_codigos_cep.sql` (código interno,
código da nota, vínculo lembrado e endereço da loja) e
`008_proteger_backups.sql` (RLS + revoke nas tabelas `*_bkp_*`, que
nasceram expostas à API pública) e `009_pedido_whatsapp.sql` (número
sequencial do pedido, turno/recebimento/sinal e RPC pública).
- A chave em `public/js/config.js` é a **publishable/anon** do Supabase:
  pública por desenho, protegida por RLS. Nunca colocar `service_role`/secret
  no código. Se um dia cadastrarem `SUPABASE_URL`/`SUPABASE_ANON_KEY` na
  Vercel, as funções `api/` passam a usar as variáveis.
- Regra do Caio: backup com `SELECT ... INTO` antes de UPDATE/DELETE/TRUNCATE
  em massa no banco.
