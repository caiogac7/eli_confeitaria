import { rest, entrar, cadastrar, recuperarSenha, sair, usuario, entrarComGoogle,
  processarRetornoOAuth, garantirSessao, temAcesso, perfilDoUsuario,
  brl, esc, dataBR } from '/js/supabase.js';
import { linhasDoPdf, extrairDanfe } from '/js/nfce-pdf.js';
import { parseHtmlNfce, detectarBloqueio } from '/js/nfce-html.js';
import { ligarCep } from '/js/cep.js';

const $ = id => document.getElementById(id);
const STATUS = { nova: 'Nova', confirmada: 'Confirmada', em_producao: 'Em produção', pronta: 'Pronta', entregue: 'Entregue', cancelada: 'Cancelada' };
let estoque = [], previaNfce = null, vinculosNfce = [];

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 4200);
}
const erro = e => toast('Erro: ' + e.message);

// ---------- Login ----------
function htmlPerfil(u) {
  const p = perfilDoUsuario(u);
  return `${p.foto ? `<img src="${esc(p.foto)}" alt="Foto de ${esc(p.nome || p.email)}" referrerpolicy="no-referrer">` : ''}
    <div><div class="nome">Olá${p.nome ? ', ' + esc(p.nome.split(' ')[0]) : ''}!</div>
    <div class="email">${esc(p.email)}</div></div>`;
}
async function mostrarPainel() {
  const u = await garantirSessao() || usuario();
  $('tela-negado').classList.add('oculto');
  if (!u) { $('tela-login').classList.remove('oculto'); $('tela-painel').classList.add('oculto'); $('sair').classList.add('oculto'); return; }
  // Trava de e-mails autorizados (também vale no banco, via RLS):
  // conta Google/e-mail fora da lista não enxerga o painel.
  if (!(await temAcesso())) {
    $('tela-login').classList.add('oculto'); $('tela-painel').classList.add('oculto');
    $('sair').classList.remove('oculto'); $('tela-negado').classList.remove('oculto');
    const p = perfilDoUsuario(u);
    $('negado-perfil').innerHTML = p.foto
      ? `<img src="${esc(p.foto)}" alt="" referrerpolicy="no-referrer"><div class="nome">${esc(p.nome)}</div><div class="email">${esc(p.email)}</div>`
      : `<div class="email">${esc(p.email)}</div>`;
    return;
  }
  $('tela-login').classList.add('oculto'); $('tela-painel').classList.remove('oculto'); $('sair').classList.remove('oculto');
  $('boas-vindas').innerHTML = htmlPerfil(u);
  await carregarTudo();
}
$('btn-google').addEventListener('click', () => {
  $('google-resultado').textContent = 'Abrindo o Google…';
  entrarComGoogle();
});
$('btn-sair-negado').addEventListener('click', async () => { await sair(); mostrarPainel(); });
$('form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  try { await entrar(f.email.trim().toLowerCase(), f.senha); mostrarPainel(); }
  catch (err) { $('login-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`; }
});
$('btn-cadastrar').addEventListener('click', async () => {
  const f = Object.fromEntries(new FormData($('form-login')).entries());
  if (!f.email || !f.senha) return toast('Preencha e-mail e senha primeiro.');
  try {
    await cadastrar(f.email.trim().toLowerCase(), f.senha);
    toast('Conta criada! Entrando…'); mostrarPainel();
  } catch (err) { $('login-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`; }
});
$('btn-recuperar').addEventListener('click', async () => {
  const email = document.querySelector('[name=email]').value.trim().toLowerCase();
  if (!email) return toast('Digite seu e-mail primeiro.');
  try { await recuperarSenha(email); toast('Se o e-mail tiver conta, o link de recuperação foi enviado.'); }
  catch (err) { erro(err); }
});
$('sair').addEventListener('click', async e => { e.preventDefault(); await sair(); mostrarPainel(); });

// ---------- Abas ----------
document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.aba').forEach(x => x.classList.toggle('ativa', x === b));
  for (const nome of ['pedidos', 'estoque', 'nfce', 'precos', 'cardapio', 'perfil'])
    $('aba-' + nome).classList.toggle('oculto', nome !== b.dataset.aba);
}));

// ---------- Pedidos ----------
async function carregarPedidos() {
  const filtro = $('filtro-status').value;
  const busca = $('busca-pedido').value.replace(/\D/g, '');
  let q = 'confeitaria_encomendas?select=*&order=criado_em.desc';
  if (filtro) q += `&status=eq.${filtro}`;
  if (busca) q += `&numero_pedido=eq.${busca}`;
  const lista = await rest(q);
  $('lista-pedidos').innerHTML = lista.length ? lista.map(p => `<tr>
    <td data-label="Nº do pedido"><span class="numero-pedido">#${esc(p.numero_pedido ?? '—')}</span></td>
    <td data-label="Cliente"><strong>${esc(p.nome_cliente)}</strong><br>${esc(p.whatsapp)}</td>
    <td data-label="Pedido">${esc(p.produto)} × ${p.quantidade}${p.detalhes?.itens?.length ? `<br><small>${p.detalhes.itens.map(esc).join('<br>')}</small>` : ''}${p.observacoes ? `<br><small>${esc(p.observacoes)}</small>` : ''}</td>
    <td data-label="Entrega">${p.data_entrega ? esc(p.data_entrega.split('-').reverse().join('/')) : '—'}${p.horario_desejado ? `<br><small>${esc(p.horario_desejado)}</small>` : ''}<br><small>${p.recebimento === 'entrega' ? 'Entrega' + (p.endereco_entrega ? ' — ' + esc(p.endereco_entrega) : '') : 'Retirada no ateliê'}</small></td>
    <td data-label="Valor estimado">${p.valor_estimado ? `${brl(p.valor_estimado)}<br><small>sinal 50%: ${brl(p.valor_sinal ?? p.valor_estimado / 2)}</small>` : '—'}</td>
    <td data-label="Status"><select data-pedido="${p.id}">${Object.entries(STATUS).map(([v, r]) =>
      `<option value="${v}" ${v === p.status ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
    <td data-label="Recebido">${dataBR(p.criado_em)}</td></tr>`).join('')
    : '<tr><td colspan="7">Nenhum pedido encontrado.</td></tr>';
  document.querySelectorAll('[data-pedido]').forEach(sel => sel.addEventListener('change', async () => {
    try {
      await rest(`confeitaria_encomendas?id=eq.${sel.dataset.pedido}`,
        { method: 'PATCH', body: { status: sel.value, atualizado_em: new Date().toISOString() } });
      toast('Pedido atualizado para ' + STATUS[sel.value] + '.'); carregarResumo();
    } catch (e) { erro(e); }
  }));
  return lista;
}
$('filtro-status').addEventListener('change', () => carregarPedidos().catch(erro));
$('busca-pedido').addEventListener('input', () => carregarPedidos().catch(erro));
$('recarregar-pedidos').addEventListener('click', () => carregarTudo().catch(erro));

// ---------- Estoque ----------
async function carregarEstoque() {
  estoque = await rest('confeitaria_estoque?select=*&ativo=eq.true&order=nome.asc');
  $('lista-estoque').innerHTML = estoque.length ? estoque.map(i => {
    const baixo = Number(i.quantidade) <= Number(i.estoque_minimo);
    const diasValidade = i.validade
      ? Math.ceil((new Date(i.validade + 'T12:00:00') - Date.now()) / 86400000) : null;
    const seloValidade = diasValidade === null ? ''
      : diasValidade < 0 ? ' <span class="badge baixo">vencido</span>'
      : diasValidade <= 30 ? ` <span class="badge baixo">vence em ${diasValidade}d</span>` : '';
    return `<tr><td data-label="Código interno"><span class="badge">#${esc(i.codigo_interno ?? '—')}</span></td>
    <td data-label="Item"><strong>${esc(i.nome)}</strong>${i.codigo_nfce ? `<br><small>cód. nota: ${esc(i.codigo_nfce)}</small>` : ''}</td>
    <td data-label="Saldo">${Number(i.quantidade)} ${esc(i.unidade)} ${baixo ? '<span class="badge baixo">estoque baixo</span>' : ''}</td>
    <td data-label="Custo médio">${brl(i.custo_medio)}</td><td data-label="Último custo">${brl(i.ultimo_custo)}</td><td data-label="Estoque mínimo">${Number(i.estoque_minimo)}</td>
    <td data-label="Validade">${i.validade ? esc(i.validade.split('-').reverse().join('/')) : '—'}${seloValidade}</td>
    <td data-label="Movimentar"><div class="linha-acoes">
      <button class="botao pequeno" data-mov="entrada" data-id="${i.id}">+ Entrada</button>
      <button class="botao pequeno secundario" data-mov="saida" data-id="${i.id}">− Saída</button>
      <button class="botao pequeno secundario" data-mov="ajuste" data-id="${i.id}">Ajustar</button>
    </div></td></tr>`;
  }).join('') : '<tr><td colspan="8">Nenhum item. Adicione acima ou importe uma NFC-e.</td></tr>';
  document.querySelectorAll('[data-mov]').forEach(b => b.addEventListener('click', () => movimentar(b.dataset.id, b.dataset.mov)));
  const movs = await rest('confeitaria_movimentacoes?select=*,confeitaria_estoque(nome,unidade)&order=criado_em.desc&limit=30');
  $('lista-movimentacoes').innerHTML = movs.length ? movs.map(m => `<tr>
    <td data-label="Quando">${dataBR(m.criado_em)}</td><td data-label="Item">${esc(m.confeitaria_estoque?.nome || '')}</td>
    <td data-label="Tipo"><span class="badge ${m.tipo === 'entrada' ? 'ok' : ''}">${esc(m.tipo)}</span></td>
    <td data-label="Qtd">${Number(m.quantidade)}</td><td data-label="Origem">${esc(m.origem)}</td><td data-label="Obs.">${esc(m.observacao || '')}</td></tr>`).join('')
    : '<tr><td colspan="6">Sem movimentações ainda.</td></tr>';
}
async function movimentar(id, tipo) {
  const item = estoque.find(i => i.id === id);
  const rotulo = tipo === 'ajuste' ? `Saldo atual: ${item.quantidade}. Qual é o saldo correto?`
    : `Quantidade de ${tipo} de ${item.nome} (${item.unidade}):`;
  const qtd = Number(String(prompt(rotulo) || '').replace(',', '.'));
  if (!qtd && qtd !== 0) return;
  let custo = null;
  if (tipo === 'entrada') {
    custo = Number(String(prompt('Custo por unidade (R$), deixe vazio para manter:') || '').replace(',', '.')) || null;
  }
  try {
    await rest('rpc/confeitaria_registrar_movimentacao', { method: 'POST', body: {
      p_item_id: id, p_tipo: tipo, p_quantidade: qtd, p_custo_unitario: custo,
      p_origem: tipo === 'ajuste' ? 'ajuste' : 'manual' } });
    toast('Movimentação registrada.'); carregarEstoque(); carregarResumo();
  } catch (e) { erro(e); }
}
$('form-item').addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  try {
    const [item] = await rest('confeitaria_estoque', { method: 'POST', body: {
      nome: f.nome.trim(), unidade: f.unidade, quantidade: 0,
      estoque_minimo: Number(f.estoque_minimo) || 0, validade: f.validade || null } });
    if (Number(f.quantidade) > 0) {
      await rest('rpc/confeitaria_registrar_movimentacao', { method: 'POST', body: {
        p_item_id: item.id, p_tipo: 'entrada', p_quantidade: Number(f.quantidade),
        p_custo_unitario: Number(f.custo) || null, p_origem: 'manual', p_observacao: 'Saldo inicial' } });
    }
    toast('Item adicionado ao estoque.'); e.target.reset(); carregarEstoque(); carregarResumo();
  } catch (err) { erro(err); }
});

// ---------- NFC-e ----------
// Câmera em tela cheia com a traseira (getUserMedia). No Safari do iPhone
// o vídeo ao vivo nem sempre foca bem, então há sempre a alternativa de
// foto pela câmera nativa (input capture), decodificada da imagem.
let streamCamera = null, lendoQr = false, detectorNativo = null;

function decodificarQuadro(canvas) {
  if (!window.jsQR) return '';
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(img.data, img.width, img.height,
    { inversionAttempts: 'attemptBoth' })?.data || '';
}

async function abrirCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Este navegador não abre a câmera ao vivo. Use "Tirar foto do QR".');
    return $('foto-qr').click();
  }
  try {
    streamCamera = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' },
        width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
  } catch (e) {
    toast('Não consegui abrir a câmera (' + e.message + '). Abrindo a câmera nativa para foto.');
    return $('foto-qr').click();
  }
  const video = $('camera-video');
  video.srcObject = streamCamera;
  $('camera-overlay').classList.remove('oculto');
  try { await video.play(); } catch { /* autoplay com muted+playsinline */ }
  const track = streamCamera.getVideoTracks()[0];
  try {
    await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
  } catch { /* Safari pode não aceitar; foco automático padrão segue */ }
  $('btn-camera-lanterna').classList.toggle('oculto',
    !track.getCapabilities?.().torch);
  if ('BarcodeDetector' in window) {
    try { detectorNativo = new window.BarcodeDetector({ formats: ['qr_code'] }); }
    catch { detectorNativo = null; }
  }
  lendoQr = true;
  const canvas = document.createElement('canvas');
  let ultimo = 0;
  const loop = async agora => {
    if (!lendoQr) return;
    if (agora - ultimo > 110 && video.readyState >= 2 && video.videoWidth) {
      ultimo = agora;
      let texto = '';
      if (detectorNativo) {
        try { texto = (await detectorNativo.detect(video))[0]?.rawValue || ''; }
        catch { detectorNativo = null; }
      }
      if (!texto) {
        const escala = Math.min(1, 1280 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * escala);
        canvas.height = Math.round(video.videoHeight * escala);
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        texto = decodificarQuadro(canvas);
      }
      if (texto) { fecharCamera(); return buscarNfce(texto); }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function fecharCamera() {
  lendoQr = false;
  streamCamera?.getTracks().forEach(t => t.stop());
  streamCamera = null;
  $('camera-video').srcObject = null;
  $('camera-overlay').classList.add('oculto');
}
$('btn-camera').addEventListener('click', abrirCamera);
$('btn-camera-fechar').addEventListener('click', fecharCamera);
$('btn-foto-qr').addEventListener('click', () => $('foto-qr').click());
$('btn-camera-foto').addEventListener('click', () => { fecharCamera(); $('foto-qr').click(); });
$('btn-camera-lanterna').addEventListener('click', async e => {
  const track = streamCamera?.getVideoTracks()[0];
  if (!track) return;
  const ligada = e.target.dataset.ligada === '1';
  try {
    await track.applyConstraints({ advanced: [{ torch: !ligada }] });
    e.target.dataset.ligada = ligada ? '0' : '1';
  } catch { toast('Lanterna não disponível neste aparelho.'); }
});
$('camera-video').addEventListener('click', async () => {
  // Toque para focar (quando o aparelho aceita)
  try {
    await streamCamera?.getVideoTracks()[0]
      ?.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
  } catch { /* sem suporte */ }
});

// Foto tirada pela câmera nativa: decodifica o QR da imagem em vários
// tamanhos (foto do iPhone é grande; reduzir ajuda o leitor).
$('foto-qr').addEventListener('change', async e => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (!arquivo) return;
  $('nfce-resultado').textContent = 'Lendo o QR da foto…';
  try {
    const bitmap = await createImageBitmap(arquivo);
    let texto = '';
    for (const larguraMax of [1920, 1280, 800]) {
      const escala = Math.min(1, larguraMax / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * escala);
      canvas.height = Math.round(bitmap.height * escala);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      texto = decodificarQuadro(canvas);
      if (texto) break;
    }
    if (!texto) throw new Error('Não achei QR Code nessa foto. Tire outra, ' +
      'mais perto e com o código inteiro dentro do quadro, ou cole a URL abaixo.');
    buscarNfce(texto);
  } catch (err) {
    $('nfce-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`;
  }
});
$('form-nfce').addEventListener('submit', e => {
  e.preventDefault();
  buscarNfce(new FormData(e.target).get('url'));
});
// PDF do DANFE: lê os itens no próprio navegador (pdf.js), sem depender da
// consulta da SEFAZ, que bloqueia servidor. A chave vem do PDF, então a
// proteção contra importar a mesma nota duas vezes continua valendo.
$('nfce-pdf').addEventListener('change', async e => {
  const arquivo = e.target.files?.[0];
  if (!arquivo) return;
  $('nfce-resultado').textContent = 'Lendo o PDF da nota…';
  try {
    const pdfjs = await import('https://unpkg.com/pdfjs-dist@4.2.67/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc =
      'https://unpkg.com/pdfjs-dist@4.2.67/build/pdf.worker.mjs';
    const doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
    const linhas = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pagina = await doc.getPage(p);
      linhas.push(...linhasDoPdf((await pagina.getTextContent()).items));
    }
    const dados = extrairDanfe(linhas);
    if (!dados.itens.length) throw new Error(
      'Não achei itens nesse PDF. Confira se é o DANFE da NFC-e (com a tabela de itens) ou lance manualmente na prévia.');
    previaNfce = {
      chave_acesso: dados.chave_acesso, url_consulta: null,
      valor_total: dados.valor_total,
      itens: dados.itens.map(i => ({ ...i, importar: true }))
    };
    $('nfce-resultado').textContent =
      `Nota lida do PDF: ${previaNfce.itens.length} item(ns), total ${brl(previaNfce.valor_total)}. Confira a prévia e confirme.`;
    mostrarPrevia();
  } catch (err) {
    $('nfce-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`;
  } finally { e.target.value = ''; }
});
async function buscarNfce(entrada) {
  const texto = String(entrada || '').trim();
  if (!texto) return toast('Cole a URL do QR Code ou a chave de 44 dígitos.');
  const chave = (texto.replace(/\D/g, '').match(/\d{44}/) || [])[0] || '';
  const ehUrl = /^https?:\/\//i.test(texto);
  // Só a chave de 44 dígitos NÃO consulta a SEFAZ: a consulta automática
  // precisa da URL completa do QR Code (traz o código de segurança da nota).
  // Antes isso caía numa prévia vazia dizendo "Nota lida: 0 itens".
  let dados = null;
  if (ehUrl) {
    // 1) Tenta consultar direto do aparelho: o IP do celular/residencial é
    // o que a SEFAZ aceita. Só funciona se o portal permitir CORS; se não
    // permitir, cai para o servidor sem o usuário fazer nada.
    $('nfce-resultado').textContent = 'Consultando a nota a partir do seu aparelho…';
    try {
      const r = await fetch(texto, { credentials: 'omit',
        signal: AbortSignal.timeout(9000) });
      const html = await r.text();
      if (r.ok && !detectarBloqueio(html)) {
        const lido = parseHtmlNfce(html, chave);
        if (lido.itens.length) dados = { ok: true, fonte: 'aparelho',
          ...lido, chave_acesso: lido.nota.chave_acesso || chave,
          valor_total: lido.nota.valor_total, url_consulta: texto };
      }
    } catch { /* CORS/rede: segue para o servidor */ }
    // 2) Servidor (api/nfce): funciona nos portais que não bloqueiam IP de
    // datacenter; no RJ ele detecta o bloqueio e devolve o motivo real.
    if (!dados) {
      $('nfce-resultado').textContent = 'Buscando a nota no portal da SEFAZ…';
      try {
        const r = await fetch('/api/nfce', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: texto }) });
        dados = await r.json();
      } catch { dados = { erro: 'Não consegui falar com o servidor de consulta. Tente de novo ou lance os itens manualmente na prévia.' }; }
    }
  } else if (chave) {
    dados = { erro: 'Você colou só a chave de acesso. A busca automática precisa da URL completa do QR Code da nota (é ela que traz o código de segurança que a SEFAZ exige). Escaneie o QR Code com a câmera ou cole o link inteiro; se não tiver, lance os itens manualmente na prévia abaixo — a chave fica registrada e a nota não importa duas vezes.' };
  } else {
    dados = { erro: 'Não reconheci uma URL de consulta nem uma chave de 44 dígitos no texto colado. Cole a URL completa do QR Code ou escaneie o código.' };
  }
  previaNfce = {
    chave_acesso: dados?.chave_acesso || chave,
    url_consulta: dados?.url_consulta || (ehUrl ? texto : null),
    valor_total: dados?.valor_total || null,
    emitente: dados?.emitente || null,
    nota: dados?.nota || null,
    itens: (dados?.itens || []).map(i => ({ ...i, importar: true }))
  };
  // Bloqueio da SEFAZ (IP de servidor, anti-robô, captcha): a consulta abre
  // no celular do usuário, então oferecemos abrir lá e importar pelo PDF.
  $('nfce-resultado').innerHTML = dados?.erro
    ? `<span class="erro">${esc(dados.erro)}</span>` +
      (previaNfce.url_consulta ? ` <a href="${esc(previaNfce.url_consulta)}" target="_blank" rel="noopener">Abrir consulta da nota</a>` : '') +
      (dados?.bloqueio ? ' <button type="button" class="botao secundario" id="nfce-usar-pdf">Enviar o PDF da nota</button>' : '')
    : `Nota lida${previaNfce.emitente?.razao_social ? ` de ${esc(previaNfce.emitente.razao_social)}` : ''}: ` +
      `${previaNfce.itens.length} item(ns), total ${brl(previaNfce.valor_total)}` +
      `${previaNfce.nota?.forma_pagamento ? `, ${esc(previaNfce.nota.forma_pagamento)}` : ''}. Confira a prévia e confirme.`;
  $('nfce-usar-pdf')?.addEventListener('click', () => $('nfce-pdf').click());
  // Sem beco sem saída: se a consulta automática não trouxe itens, abre a
  // caixa de importar do conteúdo da consulta aberta no celular.
  $('nfce-colar').classList.toggle('oculto', !(dados?.erro && ehUrl));
  if (!previaNfce.itens.length) previaNfce.itens.push(itemManual());
  mostrarPrevia();
}
// Importa do texto/HTML copiado da consulta aberta no celular ou da
// página salva. Mantém chave/URL do QR já lido (bloqueio de duplicada).
function importarConteudoConsulta(conteudo) {
  const textoColado = String(conteudo || '').trim();
  if (textoColado.length < 40)
    return toast('Cole o conteúdo completo da página da nota primeiro.');
  const chavePrevia = previaNfce?.chave_acesso || '';
  const lido = parseHtmlNfce(textoColado, chavePrevia);
  if (!lido.itens.length)
    return toast('Não achei itens nesse conteúdo. Confira se copiou a página inteira da consulta, com a tabela de itens.');
  previaNfce = {
    chave_acesso: lido.nota.chave_acesso || chavePrevia,
    url_consulta: previaNfce?.url_consulta || null,
    valor_total: lido.nota.valor_total,
    emitente: lido.emitente, nota: lido.nota,
    itens: lido.itens.map(i => ({ ...i, importar: true }))
  };
  $('nfce-resultado').textContent =
    `Nota lida da consulta${lido.emitente?.razao_social ? ` de ${lido.emitente.razao_social}` : ''}: ` +
    `${previaNfce.itens.length} item(ns), total ${brl(previaNfce.valor_total)}. Confira a prévia e confirme.`;
  $('nfce-colar').classList.add('oculto');
  mostrarPrevia();
}
$('nfce-importar-colado').addEventListener('click', () =>
  importarConteudoConsulta($('nfce-texto-colado').value));
$('nfce-arquivo-pagina').addEventListener('change', async e => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (arquivo) importarConteudoConsulta(await arquivo.text());
});
const itemManual = () => ({ codigo: '', descricao: '', quantidade: 1, unidade: 'UN', valorUnitario: 0, valorTotal: 0, importar: true, manual: true });
// Vínculo lembrado: por código do produto na nota; sem código, pela descrição.
const normalizarDescricao = d => String(d || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const chaveVinculo = i => i.codigo ? `cod:${String(i.codigo).trim()}`
  : `desc:${normalizarDescricao(i.descricao)}`;
async function carregarVinculos() {
  try { vinculosNfce = await rest('confeitaria_nfce_vinculos?select=*'); }
  catch { vinculosNfce = []; }
}
const vinculoLembrado = i => vinculosNfce.find(v => v.chave === chaveVinculo(i));
function mostrarPrevia() {
  $('nfce-previa').classList.remove('oculto');
  $('nfce-info').textContent = previaNfce.chave_acesso
    ? `Chave de acesso: ${previaNfce.chave_acesso}` : 'Sem chave de acesso (importação manual).';
  $('nfce-itens').innerHTML = previaNfce.itens.map((i, idx) => `<tr>
    <td data-label="Importar?"><input type="checkbox" data-campo="importar" data-idx="${idx}" ${i.importar ? 'checked' : ''}></td>
    <td data-label="Código na nota"><input data-campo="codigo" data-idx="${idx}" value="${esc(i.codigo || '')}" placeholder="—" style="width:96px"></td>
    <td data-label="Descrição na nota"><input data-campo="descricao" data-idx="${idx}" value="${esc(i.descricao)}" placeholder="Descrição do item"></td>
    <td data-label="Quantidade"><input data-campo="quantidade" data-idx="${idx}" type="number" step="0.001" min="0" value="${i.quantidade}"></td>
    <td data-label="Unidade"><input data-campo="unidade" data-idx="${idx}" value="${esc(i.unidade)}" style="width:70px"></td>
    <td data-label="Valor unitário"><input data-campo="valorUnitario" data-idx="${idx}" type="number" step="0.0001" min="0" value="${i.valorUnitario}"></td>
    <td data-label="Total do item">${brl(i.quantidade * i.valorUnitario)}</td>
    <td data-label="Vincular ao insumo"><select data-campo="item_id" data-idx="${idx}">
      <option value="" ${!sugerirItem(i) ? 'selected' : ''}>➕ Criar insumo novo</option>
      ${estoque.map(e => `<option value="${e.id}" ${sugerirItem(i) === e.id ? 'selected' : ''}>#${esc(e.codigo_interno ?? '—')} ${esc(e.nome)} (${esc(e.unidade)})</option>`).join('')}
    </select>${vinculoLembrado(i) ? '<br><span class="badge ok">vínculo lembrado</span>' : ''}</td></tr>`).join('');
  document.querySelectorAll('#nfce-itens [data-campo]').forEach(el =>
    el.addEventListener('change', () => {
      const i = previaNfce.itens[Number(el.dataset.idx)];
      const campo = el.dataset.campo;
      i[campo] = campo === 'importar' ? el.checked
        : ['quantidade', 'valorUnitario'].includes(campo) ? Number(el.value) || 0 : el.value;
      if (campo === 'item_id') i.vinculoManual = true; // escolha explícita vence o lembrado
      if (campo === 'quantidade' || campo === 'valorUnitario') mostrarPrevia();
    }));
}
function sugerirItem(itemNota) {
  if (itemNota.vinculoManual) return itemNota.item_id || '';
  const lembrado = vinculoLembrado(itemNota);
  if (lembrado && estoque.some(e => e.id === lembrado.item_id)) return lembrado.item_id;
  if (itemNota.codigo) {
    const porCodigo = estoque.find(e => e.codigo_nfce &&
      String(e.codigo_nfce) === String(itemNota.codigo));
    if (porCodigo) return porCodigo.id;
  }
  const desc = (itemNota.descricao || '').toLowerCase();
  const achado = estoque.find(e => desc && (desc.includes(e.nome.toLowerCase()) || e.nome.toLowerCase().includes(desc.slice(0, 12))));
  return achado?.id || '';
}
$('nfce-adicionar-manual').addEventListener('click', () => { previaNfce.itens.push(itemManual()); mostrarPrevia(); });
$('nfce-confirmar').addEventListener('click', async () => {
  const itens = previaNfce.itens.filter(i => i.importar && i.descricao.trim() && i.quantidade > 0);
  if (!itens.length) return toast('Nenhum item válido para importar.');
  try {
    let notaId = null;
    if (previaNfce.chave_acesso) {
      const existentes = await rest(`confeitaria_notas_importadas?select=id&chave_acesso=eq.${previaNfce.chave_acesso}`);
      if (existentes.length) return toast('Essa nota já foi importada antes. Nada foi duplicado.');
      const [nota] = await rest('confeitaria_notas_importadas', { method: 'POST', body: {
        chave_acesso: previaNfce.chave_acesso, url_consulta: previaNfce.url_consulta,
        valor_total: previaNfce.valor_total || itens.reduce((s, i) => s + i.quantidade * i.valorUnitario, 0),
        itens, importado_por: usuario()?.id } });
      notaId = nota.id;
    }
    for (const i of itens) {
      let itemId = i.vinculoManual ? i.item_id : sugerirItem(i);
      if (!itemId) {
        const unidade = (i.unidade || 'un').toLowerCase();
        const [novo] = await rest('confeitaria_estoque', { method: 'POST', body: {
          nome: i.descricao.trim().slice(0, 160), unidade, quantidade: 0,
          codigo_nfce: i.codigo ? String(i.codigo) : null } });
        itemId = novo.id;
      } else if (i.codigo) {
        // Guarda o código da nota no insumo vinculado (se ainda não tiver).
        const atual = estoque.find(e => e.id === itemId);
        if (atual && !atual.codigo_nfce)
          await rest(`confeitaria_estoque?id=eq.${itemId}`,
            { method: 'PATCH', body: { codigo_nfce: String(i.codigo) } }).catch(() => {});
      }
      // Lembra o vínculo para a próxima importação do mesmo produto.
      await rest('confeitaria_nfce_vinculos?on_conflict=chave', { method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: { chave: chaveVinculo(i), codigo: i.codigo ? String(i.codigo) : null,
          descricao: i.descricao.trim().slice(0, 200), item_id: itemId,
          atualizado_em: new Date().toISOString() } }).catch(() => {});
      await rest('rpc/confeitaria_registrar_movimentacao', { method: 'POST', body: {
        p_item_id: itemId, p_tipo: 'entrada', p_quantidade: i.quantidade,
        p_custo_unitario: i.valorUnitario || null, p_origem: 'nfce', p_nota_id: notaId,
        p_observacao: 'Importado da NFC-e' } });
    }
    toast(`${itens.length} item(ns) entraram no estoque.`);
    previaNfce = null; $('nfce-previa').classList.add('oculto');
    carregarEstoque(); carregarNotas(); carregarResumo(); carregarVinculos();
  } catch (e) { erro(e); }
});
async function carregarNotas() {
  const lista = await rest('confeitaria_notas_importadas?select=*&order=criado_em.desc&limit=20');
  $('lista-notas').innerHTML = lista.length ? lista.map(n => `<tr>
    <td data-label="Chave"><small>${esc(n.chave_acesso)}</small></td><td data-label="Total">${brl(n.valor_total)}</td>
    <td data-label="Itens">${Array.isArray(n.itens) ? n.itens.length : 0}</td><td data-label="Importada em">${dataBR(n.criado_em)}</td></tr>`).join('')
    : '<tr><td colspan="4">Nenhuma nota importada ainda.</td></tr>';
}

// ---------- Preços do simulador ----------
const TIPOS = { tamanho: 'Tamanho', massa: 'Massa', recheio: 'Recheio', cobertura: 'Cobertura', adicional: 'Adicional' };
async function carregarPrecos() {
  const lista = await rest('confeitaria_simulador_opcoes?select=*&order=tipo.asc,ordem.asc');
  $('lista-precos').innerHTML = lista.map(o => `<tr data-opcao="${o.id}">
    <td data-label="Tipo">${TIPOS[o.tipo]}</td>
    <td data-label="Nome"><input data-c="nome" value="${esc(o.nome)}"></td>
    <td data-label="Preço fixo (R$)"><input data-c="preco" type="number" step="0.01" min="0" value="${o.preco}" style="width:100px"></td>
    <td data-label="Preço por kg (R$)"><input data-c="preco_por_kg" type="number" step="0.01" min="0" value="${o.preco_por_kg}" style="width:100px"></td>
    <td data-label="Peso (kg)"><input data-c="peso_kg" type="number" step="0.001" min="0" value="${o.peso_kg ?? ''}" style="width:90px"></td>
    <td data-label="Fatias"><input data-c="fatias" type="number" min="0" value="${o.fatias ?? ''}" style="width:80px"></td>
    <td data-label="Ativo"><input data-c="ativo" type="checkbox" ${o.ativo ? 'checked' : ''}></td>
    <td><button class="botao pequeno" data-salvar="${o.id}">Salvar</button></td></tr>`).join('');
  document.querySelectorAll('[data-salvar]').forEach(b => b.addEventListener('click', async () => {
    const tr = b.closest('tr'); const dados = {};
    tr.querySelectorAll('[data-c]').forEach(el => {
      dados[el.dataset.c] = el.type === 'checkbox' ? el.checked
        : el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    });
    try {
      await rest(`confeitaria_simulador_opcoes?id=eq.${b.dataset.salvar}`, { method: 'PATCH', body: dados });
      toast('Preço atualizado. O simulador do site já usa o novo valor.');
    } catch (e) { erro(e); }
  }));
}
$('form-preco').addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  try {
    await rest('confeitaria_simulador_opcoes', { method: 'POST', body: {
      tipo: f.tipo, nome: f.nome.trim(), preco: Number(f.preco) || 0,
      preco_por_kg: Number(f.preco_por_kg) || 0,
      peso_kg: f.peso_kg ? Number(f.peso_kg) : null, fatias: f.fatias ? Number(f.fatias) : null } });
    toast('Opção adicionada ao simulador.'); e.target.reset(); carregarPrecos();
  } catch (err) { erro(err); }
});

// ---------- Cardápio ----------
async function carregarCardapio() {
  const lista = await rest('confeitaria_produtos?select=*&order=ordem.asc');
  $('lista-cardapio').innerHTML = lista.map(p => `<tr data-produto="${p.id}">
    <td data-label="Nome"><input data-c="nome" value="${esc(p.nome)}"></td>
    <td data-label="Categoria">${esc(p.categoria)}</td>
    <td data-label="Preço (R$)"><input data-c="preco" type="number" step="0.01" min="0" value="${p.preco}" style="width:100px"></td>
    <td data-label="Unidade"><input data-c="unidade" value="${esc(p.unidade)}" style="width:110px"></td>
    <td data-label="Ativo"><input data-c="ativo" type="checkbox" ${p.ativo ? 'checked' : ''}></td>
    <td><button class="botao pequeno" data-salvar-produto="${p.id}">Salvar</button></td></tr>`).join('');
  document.querySelectorAll('[data-salvar-produto]').forEach(b => b.addEventListener('click', async () => {
    const tr = b.closest('tr'); const dados = {};
    tr.querySelectorAll('[data-c]').forEach(el => {
      dados[el.dataset.c] = el.type === 'checkbox' ? el.checked
        : el.type === 'number' ? Number(el.value) : el.value;
    });
    try {
      await rest(`confeitaria_produtos?id=eq.${b.dataset.salvarProduto}`, { method: 'PATCH', body: dados });
      toast('Cardápio atualizado.');
    } catch (e) { erro(e); }
  }));
}
$('form-produto').addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  try {
    await rest('confeitaria_produtos', { method: 'POST', body: {
      nome: f.nome.trim(), categoria: f.categoria, descricao: f.descricao || '',
      preco: Number(f.preco), unidade: f.unidade || 'unidade' } });
    toast('Produto adicionado.'); e.target.reset(); carregarCardapio();
  } catch (err) { erro(err); }
});

// ---------- Meu perfil / dados da loja ----------
const CAMPOS_PERFIL = ['nome_exibicao', 'telefone', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
const CAMPOS_LOJA = ['nome_loja', 'whatsapp_encomendas', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'endereco_retirada', 'cidade', 'uf'];
function preencherFormulario(formId, dados, campos) {
  const form = $(formId);
  for (const campo of campos) {
    const el = form.elements[campo];
    if (el) el.value = dados?.[campo] || '';
  }
}
function lerFormulario(formId, campos) {
  const f = Object.fromEntries(new FormData($(formId)).entries());
  const dados = {};
  for (const campo of campos) {
    let v = String(f[campo] || '').trim();
    if (campo === 'uf') v = v.toUpperCase().slice(0, 2);
    dados[campo] = v || null;
  }
  return dados;
}
async function carregarPerfil() {
  const u = usuario();
  const email = (u?.email || '').toLowerCase();
  $('form-perfil').elements.email.value = email;
  const [perfil] = await rest(`confeitaria_perfis?select=*&email=eq.${encodeURIComponent(email)}`);
  // Sem perfil salvo ainda: nome vem do Google como ponto de partida.
  preencherFormulario('form-perfil',
    perfil || { nome_exibicao: perfilDoUsuario(u).nome }, CAMPOS_PERFIL);
  const [loja] = await rest('confeitaria_loja?select=*&id=eq.1');
  preencherFormulario('form-loja', loja || { nome_loja: 'Delícias da Eli' }, CAMPOS_LOJA);
}
$('form-perfil').addEventListener('submit', async e => {
  e.preventDefault();
  const email = (usuario()?.email || '').toLowerCase();
  if (!email) return toast('Faça login de novo para salvar o perfil.');
  const dados = { email, ...lerFormulario('form-perfil', CAMPOS_PERFIL),
    atualizado_em: new Date().toISOString() };
  try {
    await rest('confeitaria_perfis?on_conflict=email',
      { method: 'POST', body: dados, prefer: 'resolution=merge-duplicates,return=representation' });
    $('perfil-resultado').textContent = 'Dados salvos.';
    toast('Seus dados foram salvos.');
  } catch (err) {
    $('perfil-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`;
  }
});
$('form-loja').addEventListener('submit', async e => {
  e.preventDefault();
  const dados = { id: 1, ...lerFormulario('form-loja', CAMPOS_LOJA),
    atualizado_em: new Date().toISOString() };
  if (!dados.nome_loja) return toast('Informe o nome da loja.');
  // Endereço exibido no site montado a partir dos campos (se rua preenchida).
  if (dados.rua) dados.endereco_retirada = [
    [dados.rua, dados.numero].filter(Boolean).join(', '),
    dados.complemento, dados.bairro].filter(Boolean).join(' — ');
  try {
    await rest('confeitaria_loja?on_conflict=id',
      { method: 'POST', body: dados, prefer: 'resolution=merge-duplicates,return=representation' });
    $('loja-resultado').textContent = 'Dados da loja salvos. O site já mostra os novos valores.';
    toast('Dados da loja salvos.');
  } catch (err) {
    $('loja-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`;
  }
});

// CEP automático (Correios/ViaCEP) nos dois formulários de endereço.
for (const formId of ['form-perfil', 'form-loja']) {
  ligarCep($(formId), {
    aoEncontrar: e => toast(`CEP encontrado: ${e.rua || e.cidade}${e.bairro ? ', ' + e.bairro : ''}. Confira e preencha o número.`),
    aoNaoEncontrar: () => toast('CEP não encontrado na base dos Correios. Preencha o endereço manualmente.')
  });
}

// ---------- Resumo ----------
async function carregarResumo() {
  try {
    const [pedidos, itens] = await Promise.all([
      rest('confeitaria_encomendas?select=status'),
      rest('confeitaria_estoque?select=quantidade,estoque_minimo,custo_medio&ativo=eq.true')]);
    const novas = pedidos.filter(p => p.status === 'nova').length;
    const abertos = pedidos.filter(p => !['entregue', 'cancelada'].includes(p.status)).length;
    const baixos = itens.filter(i => Number(i.quantidade) <= Number(i.estoque_minimo)).length;
    const valorEstoque = itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.custo_medio), 0);
    $('resumo').innerHTML = `
      <div class="card"><div class="numero">${novas}</div>pedidos novos</div>
      <div class="card"><div class="numero">${abertos}</div>pedidos em aberto</div>
      <div class="card"><div class="numero">${baixos}</div>itens com estoque baixo</div>
      <div class="card"><div class="numero">${brl(valorEstoque)}</div>valor em estoque</div>`;
    if (!pedidos.length && !itens.length)
      toast('Nenhum pedido ou item ainda. Assim que houver encomenda, ela aparece aqui.');
  } catch (e) { erro(e); }
}
async function carregarTudo() {
  await Promise.allSettled([carregarPedidos(), carregarEstoque(), carregarNotas(), carregarPrecos(), carregarCardapio(), carregarPerfil(), carregarResumo(), carregarVinculos()]);
}
// Volta do login com Google: grava a sessão (nome/foto automáticos) e entra.
processarRetornoOAuth()
  .then(u => { if (u) toast('Login com Google confirmado.'); })
  .catch(err => { $('google-resultado').innerHTML = `<span class="erro">${esc(err.message)}</span>`; })
  .finally(() => mostrarPainel());
