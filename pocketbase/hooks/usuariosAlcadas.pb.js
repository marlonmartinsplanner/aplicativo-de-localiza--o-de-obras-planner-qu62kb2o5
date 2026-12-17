/// <reference path="../pb_data/types.d.ts" />
// Hook — trava de autoelevação de papel em `users` + guarda de escrita em
// `alcadas_abas` (só o papel "gerente" grava alçadas).
//
// Motivo: regras de coleção não suportam @request.data.* neste backend, então
// a trava antiga (0035) virou hook. Papéis de "gerente" reais do app:
// Marlon Martins e Carla Martins (masters por e-mail em src/lib/alcadas.ts).

// Runtime goja do PocketBase (JSVM): NADA no escopo do arquivo — cada callback
// carrega seus próprios helpers internos (pools de VM separados, código de
// escopo não é visto pelos handlers). Sempre record.id (nunca .getId()).

// Só o próprio usuário edita o próprio cadastro; e ninguém troca o próprio
// papel — troca de papel só por outro gerente/master.
onRecordUpdateRequest((e) => {
  const MASTERS_EMAIL = [
    'marlon_martins@construtoraplanner.com.br',
    'carla_martins@construtoraplanner.com.br',
  ]
  const emailDe = function (rec) {
    try {
      return String(rec.get('email') || '').toLowerCase()
    } catch (_) {
      return ''
    }
  }
  const auth = e.requestInfo().auth || null
  if (!auth) {
    e.next()
    return
  }
  const alvoId = String(e.record.id)
  if (alvoId !== String(auth.id)) {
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

// alçadas: cada um lê o próprio registro (regra da mig 0055); gravação só master.
onRecordCreateRequest((e) => {
  const MASTERS_EMAIL = [
    'marlon_martins@construtoraplanner.com.br',
    'carla_martins@construtoraplanner.com.br',
  ]
  const emailDe = function (rec) {
    try {
      return String(rec.get('email') || '').toLowerCase()
    } catch (_) {
      return ''
    }
  }
  if (!MASTERS_EMAIL.includes(emailDe(e.auth))) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')

onRecordUpdateRequest((e) => {
  const MASTERS_EMAIL = [
    'marlon_martins@construtoraplanner.com.br',
    'carla_martins@construtoraplanner.com.br',
  ]
  const emailDe = function (rec) {
    try {
      return String(rec.get('email') || '').toLowerCase()
    } catch (_) {
      return ''
    }
  }
  if (!MASTERS_EMAIL.includes(emailDe(e.auth))) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')

onRecordDeleteRequest((e) => {
  const MASTERS_EMAIL = [
    'marlon_martins@construtoraplanner.com.br',
    'carla_martins@construtoraplanner.com.br',
  ]
  const emailDe = function (rec) {
    try {
      return String(rec.get('email') || '').toLowerCase()
    } catch (_) {
      return ''
    }
  }
  if (!MASTERS_EMAIL.includes(emailDe(e.auth))) {
    throw new ForbiddenError('Somente usuários MASTER definem alçadas de acesso.')
  }
  e.next()
}, 'alcadas_abas')
