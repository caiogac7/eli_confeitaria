// Cliente Supabase leve (REST + Auth), sem dependências.
// A chave em config.js é a publishable/anon: pública por desenho, protegida por RLS.
const { supabaseUrl, supabaseAnonKey } = globalThis.ELI_CONFIG || {};
const CHAVE_SESSAO = 'eli_sessao';

export function sessao() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch { return null; }
}
function salvarSessao(s) {
  try {
    if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else localStorage.removeItem(CHAVE_SESSAO);
  } catch { /* sem localStorage (ex.: teste) */ }
}
export function usuario() { return sessao()?.user || null; }

// Nome e foto vindos do perfil (Google preenche user_metadata automaticamente).
export function perfilDoUsuario(u) {
  const m = u?.user_metadata || {};
  return {
    nome: m.full_name || m.name || '',
    foto: m.avatar_url || m.picture || '',
    email: u?.email || ''
  };
}

export async function sair() {
  const s = sessao();
  salvarSessao(null);
  if (s?.access_token) {
    try {
      await fetch(`${supabaseUrl}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${s.access_token}` }
      });
    } catch { /* sessão local já foi apagada */ }
  }
}

async function authFetch(caminho, corpo) {
  const r = await fetch(`${supabaseUrl}/auth/v1/${caminho}`, {
    method: 'POST',
    headers: { apikey: supabaseAnonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'Não foi possível entrar.');
  return j;
}
export async function entrar(email, senha) {
  const j = await authFetch('token?grant_type=password', { email, password: senha });
  salvarSessao(j); return j.user;
}
export async function cadastrar(email, senha) {
  const j = await authFetch('signup', { email, password: senha });
  if (j.access_token) { salvarSessao(j); return j.user; }
  // confirmação por e-mail pendente
  return entrar(email, senha);
}
export async function recuperarSenha(email) {
  await authFetch('recover', { email });
}

// ---------- Login com Google (OAuth via Supabase Auth) ----------
// Redireciona para o Google; na volta, o Supabase entrega a sessão no
// fragmento (#access_token=...) da URL do painel, com nome e foto do perfil
// em user_metadata. A trava de e-mails autorizados continua no banco (RLS).
export function entrarComGoogle() {
  const destino = `${location.origin}/painel`;
  const url = `${supabaseUrl}/auth/v1/authorize?provider=google`
    + `&redirect_to=${encodeURIComponent(destino)}`
    + '&prompt=select_account';
  location.assign(url);
}

// Lê o retorno do OAuth no fragmento da URL. Retorna null se não houver
// retorno; lança Error com a mensagem se o Google/Supabase recusou.
export function parseHashOAuth(hash) {
  const bruto = String(hash || '').replace(/^#/, '');
  if (!bruto) return null;
  const p = new URLSearchParams(bruto);
  if (p.get('error') || p.get('error_description')) {
    return { erro: p.get('error_description') || p.get('error') };
  }
  const access_token = p.get('access_token');
  if (!access_token) return null;
  return {
    access_token,
    refresh_token: p.get('refresh_token') || null,
    token_type: p.get('token_type') || 'bearer',
    expires_in: Number(p.get('expires_in')) || null,
    expires_at: Number(p.get('expires_at')) || null
  };
}

async function buscarUsuario(accessToken) {
  const r = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${accessToken}` }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.message || 'Não foi possível confirmar o login com o Google.');
  return j;
}

// Chamar ao abrir o painel: se a URL trouxer o retorno do Google, grava a
// sessão (com nome/foto do perfil) e limpa o fragmento da barra de endereço.
export async function processarRetornoOAuth() {
  const retorno = parseHashOAuth(location.hash);
  if (!retorno) return null;
  history.replaceState(null, '', location.pathname + location.search);
  if (retorno.erro) throw new Error(retorno.erro);
  const user = await buscarUsuario(retorno.access_token);
  salvarSessao({ ...retorno, user });
  return user;
}

// Renova a sessão se o token venceu (vale para Google e e-mail/senha).
export async function garantirSessao() {
  const s = sessao();
  if (!s?.access_token) return null;
  const venceEm = s.expires_at
    || (s.expires_in ? Math.floor(Date.now() / 1000) + s.expires_in : null);
  if (!venceEm || venceEm - Math.floor(Date.now() / 1000) > 60) return s.user || null;
  if (!s.refresh_token) { salvarSessao(null); return null; }
  try {
    const j = await authFetch('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    salvarSessao(j);
    return j.user;
  } catch {
    salvarSessao(null);
    return null;
  }
}

// Confere no banco se o e-mail logado está na lista de autorizados.
export async function temAcesso() {
  try {
    const r = await rest('rpc/confeitaria_tem_acesso', { method: 'POST', body: {} });
    return r === true;
  } catch { return false; }
}

export async function rest(caminho, opcoes = {}) {
  const s = sessao();
  const r = await fetch(`${supabaseUrl}/rest/v1/${caminho}`, {
    method: opcoes.method || 'GET',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${s?.access_token || supabaseAnonKey}`,
      'Content-Type': 'application/json',
      Prefer: opcoes.prefer || 'return=representation'
    },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined
  });
  const texto = await r.text();
  let j = null; try { j = texto ? JSON.parse(texto) : null; } catch { /* vazio */ }
  if (!r.ok) throw new Error(j?.message || j?.hint || `Erro ${r.status} ao falar com o banco.`);
  return j;
}

export const brl = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dataBR = v => v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—';
