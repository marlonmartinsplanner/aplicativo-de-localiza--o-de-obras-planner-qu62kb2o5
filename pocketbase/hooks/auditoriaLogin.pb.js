/// <reference path="../pb_data/types.d.ts" />
// Hook — AUDITORIA DE LOGIN.
// Grava um registro em `auditoria_logins` a cada tentativa de autenticação por
// senha (sucesso OU falha) na coleção `users`, cobrindo também logins feitos
// fora da UI (app mobile, cliente de API etc.). Captura e-mail tentado,
// resultado, método, IP e user-agent.
//
// Runtime goja do PocketBase (JSVM): NADA no escopo do arquivo — cada callback
// carrega seus próprios helpers internos (pools de VM separados, código de
// escopo não é visto pelos handlers). Sempre record.id (nunca .getId()).

onRecordAuthWithPasswordRequest((e) => {
  const email = String((e.record && e.record.get('email')) || e.requestInfo().body.identity || '')
    .toLowerCase()
    .trim()

  // IP e user-agent — "sem esforço": o evento expõe o RequestEvent.
  let ip = ''
  try {
    ip = String(e.remoteIP() || '')
  } catch (_) {}
  let userAgent = ''
  try {
    userAgent = String(e.request.header.get('User-Agent') || '').slice(0, 300)
  } catch (_) {}

  const reg = new Record('auditoria_logins')
  reg.set('email', email || '(sem e-mail)')
  reg.set('sucesso', true)
  reg.set('metodo', 'senha')
  reg.set('ip', ip)
  reg.set('userAgent', userAgent)
  try {
    reg.set('usuario', e.record.id)
  } catch (_) {}
  try {
    e.app.save(reg)
  } catch (err) {
    // Auditoria nunca deve bloquear o login — só loga a falha de gravação.
    console.error('auditoriaLogin: falha ao gravar registro de login', err)
  }

  e.next()
}, 'users')
