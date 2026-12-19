// Cliente Supabase leve (REST + Auth), sem dependências.
// A chave em config.js é a publishable/anon: pública por desenho, protegida por RLS.
const { supabaseUrl, supabaseAnonKey } = window.ELI_CONFIG;
const CHAVE_SESSAO = 'eli_sessao';

export function sessao() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch { return null; }
}
function salvarSessao(s) {
  if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
  else localStorage.removeItem(CHAVE_SESSAO);
}
export function usuario() { return sessao()?.user || null; }
export function sair() { salvarSessao(null); }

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
