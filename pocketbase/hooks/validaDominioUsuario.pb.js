/**
 * Hook de servidor — RESTRITO AO DOMÍNIO CORPORATIVO.
 * Recusa a criação de usuários fora de @construtoraplanner.com.br.
 * Usuários já existentes continuam logando normalmente (só "create" é validado).
 */
onRecordCreate((e) => {
  const email = String(e.record.get('email') || '').toLowerCase()
  if (!email.endsWith('@construtoraplanner.com.br')) {
    throw new BadRequestError(
      'Cadastro permitido apenas com e-mail corporativo (@construtoraplanner.com.br).',
    )
  }
  e.next()
}, 'users')
