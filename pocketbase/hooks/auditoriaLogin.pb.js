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

// A tentativa de autenticação por senha — seja sucesso, seja senha errada ou
// identidade inexistente — passa por AQUI (o handler roda antes da validação,
// e o que determina o resultado é `e.record` + `validatePassword`).
onRecordAuthWithPasswordRequest((e) => {
  try {
    const temRegistro = !!(e.record && e.record.id)
    // validatePassword pode chegar como bool ou como par (bool, erro) na ponte
    // Go→JS — normaliza antes de decidir o resultado, para nunca marcar uma
    // senha errada como sucesso.
    let bateu = false
    if (temRegistro) {
      try {
        const v = e.record.validatePassword(e.password)
        bateu = Array.isArray(v) ? !!v[0] : !!v
      } catch (_) {
        bateu = false
      }
    }

    const emailTentado = String(
      e.identity || (temRegistro ? e.record.get('email') : '') || '(sem e-mail)',
    )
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

    // Padrão do projeto (almoxarifado/qualidade/sst): new Record(colecao), NUNCA
    // new Record('nome') — uma string no construtor estoura a ponte Go→JS
    // (pânico que nenhum try/catch JS captura) e derruba o endpoint com 500.
    const reg = new Record(e.app.findCollectionByNameOrId('auditoria_logins'))
    reg.set('email', emailTentado)
    reg.set('sucesso', !!bateu)
    reg.set('metodo', 'senha')
    reg.set('ip', ip)
    reg.set('userAgent', userAgent)
    if (temRegistro) {
      try {
        reg.set('usuario', e.record.id)
      } catch (_) {}
    }
    try {
      e.app.save(reg)
    } catch (err) {
      // Auditoria nunca deve bloquear o login — só loga a falha de gravação.
      console.error('auditoriaLogin: falha ao gravar registro de login', err)
    }
  } catch (err) {
    console.error('auditoriaLogin: erro no handler', err)
  }

  e.next()
}, 'users')

// Autenticações por outro método (OAuth, OTP etc.) — o hook dispara só quando a
// autenticação JÁ FOI concluída com sucesso, então aqui sempre sucesso = true.
onRecordAuthRequest((e) => {
  try {
    if (e.authMethod === 'password') {
      // Já registrado acima, no onRecordAuthWithPasswordRequest.
      e.next()
      return
    }

    let ip = ''
    try {
      ip = String(e.remoteIP() || '')
    } catch (_) {}
    let userAgent = ''
    try {
      userAgent = String(e.request.header.get('User-Agent') || '').slice(0, 300)
    } catch (_) {}

    // Mesma regra do handler acima: coleção, nunca string (pânico na ponte).
    const reg = new Record(e.app.findCollectionByNameOrId('auditoria_logins'))
    reg.set('email', String((e.record && e.record.get('email')) || '(sem e-mail)').toLowerCase())
    reg.set('sucesso', true)
    reg.set('metodo', String(e.authMethod || 'desconhecido'))
    reg.set('ip', ip)
    reg.set('userAgent', userAgent)
    try {
      reg.set('usuario', e.record.id)
    } catch (_) {}
    try {
      e.app.save(reg)
    } catch (err) {
      console.error('auditoriaLogin(oAuth): falha ao gravar registro de login', err)
    }
  } catch (err) {
    console.error('auditoriaLogin: erro no handler onRecordAuthRequest', err)
  }

  e.next()
}, 'users')
