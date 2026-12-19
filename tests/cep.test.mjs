import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarCep, formatarCep } from '../public/js/cep.js';

test('formata e busca CEP na base dos Correios (ViaCEP)', async () => {
  assert.equal(formatarCep('25960000'), '25960-000');
  const fake = async url => {
    assert.match(url, /viacep\.com\.br\/ws\/25960000\/json/);
    return { ok: true, json: async () => ({ cep: '25960-000',
      logradouro: 'Avenida Delfim Moreira', bairro: 'Várzea',
      localidade: 'Teresópolis', uf: 'RJ' }) };
  };
  assert.deepEqual(await buscarCep('25960-000', fake), {
    cep: '25960-000', rua: 'Avenida Delfim Moreira', bairro: 'Várzea',
    cidade: 'Teresópolis', uf: 'RJ' });
  assert.equal(await buscarCep('123', fake), null);
});
