/// <reference path="../pb_data/types.d.ts" />
// Hook — trava de autoelevação de papel em `users` + guarda de escrita em
// `alcadas_abas` (só o papel "gerente" grava alçadas).
//
// Motivo: regras de coleção não suportam @request.data.* neste backend, então
// a trava antiga (0035) virou hook. Papéis de "gerente" reais do app:
// Marlon Martins e Carla Martins (masters por e-mail em src/lib/alcadas.ts).

const MASTERS_EMAIL = [
  'marlon_martins@construtoraplanner.com.br',
  'carla_martins@construtoraplanner.com.br',
]

function emailDe(record) {
  try {
    return String(record.get('email') || '').toLowerCase()
  } catch (_) {
    return ''
  }
}

function ehMasterRecord(record) {
  return MASTERS_EMAIL.includes(emailDe(record))
}

// Só o próprio usuário edita o próprio cadastro; e ninguém troca o próprio
// papel — troca de papel só por outro gerente/master (futuro painel de admin).
onRecordUpdateRequest((e) => {
  const auth = e.requestInfo().auth || null
  if (!auth) {
    e.next()
    return
  }
  const alvoId = String(e.record.getId())
  if (alvoId !== String(auth.getId())) {
    throw new BadRequestError('Você só pode editar o seu próprio cadastro.')
  }
  const papelEnviado = e.record.get('papel')
  const papelAnterior = e.record.original().get('papel') || ''
  const papelMudou = String(papelEnviado || '') !== String(papelAnterior)
  if (papelMudou && !MASTERS_EMAIL.includes(emailDe(auth))) {
    throw new ForbiddenError('Somente usuários MASTER podem alterar papel de acesso.')
  }
  e.next()
}, 'users')

// alçadas: leitura livre para autenticados; gravação só master/gerente.
onRecordCreateRequest((e) => {
  if (!ehMasterRecord(e.auth)) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')

onRecordUpdateRequest((e) => {
  if (!ehMasterRecord(e.auth)) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')

onRecordDeleteRequest((e) => {
  if (!ehMasterRecord(e.auth)) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')
