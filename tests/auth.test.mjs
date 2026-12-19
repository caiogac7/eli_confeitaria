import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHashOAuth, perfilDoUsuario } from '../public/js/supabase.js';

test('retorno do Google traz tokens da sessao', () => {
  const r = parseHashOAuth('#access_token=abc&refresh_token=def&expires_in=3600&expires_at=123&token_type=bearer&type=signup');
  assert.equal(r.access_token, 'abc');
  assert.equal(r.refresh_token, 'def');
  assert.equal(r.expires_at, 123);
});
test('sem fragmento nao e retorno OAuth', () => {
  assert.equal(parseHashOAuth(''), null);
  assert.equal(parseHashOAuth('#pedidos'), null);
});
test('erro do Google vira mensagem', () => {
  assert.match(parseHashOAuth('#error=access_denied&error_description=User+cancelled').erro, /cancelled/);
});
test('perfil importa nome e foto do Google', () => {
  const p = perfilDoUsuario({ email: 'elicc322@gmail.com',
    user_metadata: { full_name: 'Eli Oliveira', avatar_url: 'https://exemplo/foto.jpg' } });
  assert.equal(p.nome, 'Eli Oliveira');
  assert.equal(p.foto, 'https://exemplo/foto.jpg');
  assert.equal(p.email, 'elicc322@gmail.com');
});
test('perfil sem foto nao quebra', () => {
  assert.deepEqual(perfilDoUsuario({ email: 'a@b.com', user_metadata: {} }),
    { nome: '', foto: '', email: 'a@b.com' });
});
