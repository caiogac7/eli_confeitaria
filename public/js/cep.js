// CEP automático pela base dos Correios via ViaCEP: ao completar 8 dígitos,
// preenche rua, bairro, cidade e UF; número e complemento ficam para a pessoa.
export const soDigitos = v => String(v || '').replace(/\D/g, '');
export const formatarCep = v => {
  const d = soDigitos(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export async function buscarCep(cep, fetchImpl = fetch) {
  const digitos = soDigitos(cep);
  if (digitos.length !== 8) return null;
  const r = await fetchImpl(`https://viacep.com.br/ws/${digitos}/json/`,
    { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Não consegui consultar o CEP agora.');
  const d = await r.json();
  if (d.erro) return null;
  return {
    cep: formatarCep(d.cep || digitos),
    rua: d.logradouro || '',
    bairro: d.bairro || '',
    cidade: d.localidade || '',
    uf: (d.uf || '').toUpperCase()
  };
}

// Liga um campo de CEP ao formulário: formata enquanto digita e, ao fechar
// 8 dígitos, busca e preenche os campos do mapa {rua, bairro, cidade, uf}
// (nomes dos inputs), focando o campo de número em seguida.
export function ligarCep(form, { aoEncontrar, aoNaoEncontrar } = {}) {
  const campoCep = form?.elements?.cep;
  if (!campoCep) return;
  let ultimoBuscado = '';
  const consultar = async () => {
    const digitos = soDigitos(campoCep.value);
    campoCep.value = formatarCep(digitos);
    if (digitos.length !== 8 || digitos === ultimoBuscado) return;
    ultimoBuscado = digitos;
    campoCep.setAttribute('aria-busy', 'true');
    try {
      const endereco = await buscarCep(digitos);
      if (!endereco) return aoNaoEncontrar?.();
      for (const campo of ['rua', 'bairro', 'cidade', 'uf']) {
        const el = form.elements[campo];
        if (el && endereco[campo]) el.value = endereco[campo];
      }
      aoEncontrar?.(endereco);
      form.elements.numero?.focus();
    } catch { aoNaoEncontrar?.(); }
    finally { campoCep.removeAttribute('aria-busy'); }
  };
  campoCep.addEventListener('input', consultar);
  campoCep.addEventListener('blur', consultar);
}
