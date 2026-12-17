/// <reference path="../pb_data/types.d.ts" />
// Hook — NOTIFICAÇÃO DE ATRIBUIÇÃO DE OS DE EQUIPAMENTO (equip_os).
//
// "Notificar quando OS for atribuída": quando a OS recebe um RESPONSÁVEL, o
// responsável é notificado no sino do app E por e-mail (mesmo padrão das
// notificações de comentário e conclusão).
//
// Responsável da OS = equip_os.criado_por (texto com o id do usuário — o MESMO
// critério do filtro de responsável da Manutenção, das notificações de
// comentário e de conclusão; criador e responsável são o mesmo campo).
//
// Dispara quando o campo criado_por é DEFINIDO ou MUDA de valor:
//   1) CRIAÇÃO (onRecordAfterCreateSuccess): só quando a OS já nasce com
//      responsável (criado_por preenchido);
//   2) EDIÇÃO (onRecordAfterUpdateSuccess): só quando criado_por MUDA —
//      comparado com rec.original() (o estado ANTES do save). Salvar sem
//      mudar o responsável NÃO notifica; tirar o responsável também não.
//
// Destinatário: o responsável recém-atribuído, EXCETO quando ele mesmo fez a
// atribuição (e.requestInfo().auth.id — mesmo critério dos outros hooks).
// Save interno do servidor (auth null, ex. propagação de obra em
// equipamentos.pb.js) NÃO dispara notificação.
//
// onRecordAfterCreate/UpdateSuccess (não *Request): roda DEPOIS da barreira de
// alçada (equip_os_permissoes.pb.js nega antes) e não intercepta app.save()
// interno de outros hooks.
//
// Notificação in-app na MESMA coleção do sino (equip_os_notificacoes, migs
// 0050/0051/0052) com tipo = 'atribuicao', denormalizados + resumo
// "OS atribuída a você por …". E-mail pt-BR pelo mailer nativo
// ($app.newMailClient().send), try/catch próprio: falha de e-mail NÃO impede
// a notificação nem o save.
//
// Runtime goja (JSVM): NADA no escopo do arquivo — cada callback carrega seus
// próprios helpers (callbacks rodam em pool de VMs separadas). Sempre
// record.id (nunca .getId()); new Record só com Collection (string no
// construtor derruba a ponte Go→JS com 500). Por isso a lógica vem DUPLICADA
// nos dois callbacks abaixo, cada um autocontido.

// ——— 1) CRIAÇÃO: OS que já nasce com responsável ————————————————————————
onRecordAfterCreateSuccess('equip_os', (e) => {
  var rec = e.record

  // quem atribuiu — só em chamada HTTP (save interno do servidor não notifica)
  var auth = null
  try {
    auth = e.requestInfo().auth || null
  } catch (_) {
    auth = null
  }
  if (!auth) {
    e.next()
    return
  }

  var respId = String(rec.get('criado_por') || '').trim()
  if (!respId) {
    // nasceu sem responsável — nada a notificar
    e.next()
    return
  }

  // quem fez a atribuição não recebe notificação de si mesmo
  if (respId === String(auth.id)) {
    e.next()
    return
  }

  var app = e.app

  // nome de quem atribuiu (fallback id)
  var quemAtribuiuNome = String(auth.name || '') || String(auth.id)
  try {
    var u = app.findRecordById('users', String(auth.id))
    quemAtribuiuNome = String(u.get('name') || '') || quemAtribuiuNome
  } catch (_) {}

  // dados do destinatário (nome, e-mail) — sem eles, só notificação in-app
  var destNome = respId
  var destEmail = ''
  try {
    var usr = app.findRecordById('users', respId)
    destNome = String(usr.get('name') || '') || destNome
    destEmail = String(usr.get('email') || '').trim()
  } catch (_) {
    // destinatário inexistente (usuário apagado) — segue sem e-mail
  }

  // ——— Dados denormalizados (mesmo padrão das outras notificações) ———
  var osNumero = String(rec.get('numero') || '').trim() || String(rec.id)
  var osTipo = String(rec.get('tipo') || '').trim()

  var equipamento = ''
  try {
    var ativoId = String(rec.get('ativo') || '').trim()
    if (ativoId) {
      var ativo = app.findRecordById('equip_ativos', ativoId)
      var desc = String(ativo.get('descricao') || '').trim()
      var caf = String(ativo.get('codigo_caf') || '').trim()
      equipamento = desc ? desc + (caf ? ' (' + caf + ')' : '') : caf
    }
  } catch (_) {}

  var textoResumo = 'OS atribuída a você por ' + quemAtribuiuNome
  var dataHora = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  var escaparHtml = function (s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  // Preferências do destinatário (mig 0054): sem linha = tudo ligado.
  var prefPermite = function (uid, chave) {
    try {
      var p = app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', { u: uid })
      return p.get(chave) !== false
    } catch (_) {
      return true
    }
  }

  // ——— Notificação in-app (coleção do sino, tipo = 'atribuicao') ———
  try {
    var colNotif = app.findCollectionByNameOrId('equip_os_notificacoes')
    var notif = new Record(colNotif)
    notif.set('usuario_destino', respId)
    notif.set('os', String(rec.id))
    notif.set('os_numero', osNumero)
    notif.set('equipamento', equipamento)
    notif.set('autor_comentario', String(auth.id)) // quem agiu (mesmo campo das outras)
    notif.set('autor_nome', quemAtribuiuNome)
    notif.set('comentario', textoResumo)
    notif.set('tipo', 'atribuicao')
    notif.set('lida', false)
    if (prefPermite(respId, 'os_atribuida_sino')) app.save(notif)
  } catch (errN) {
    console.log('[os-atribuicao] falha ao gravar notificação in-app da OS ' + rec.id + ': ' + errN)
  }

  // ——— E-mail ao responsável (try/catch próprio) ———
  if (!prefPermite(respId, 'os_atribuida_email')) {
    e.next()
    return
  }
  if (!destEmail) {
    console.log('[os-atribuicao] responsável ' + respId + ' sem e-mail — e-mail não enviado')
    e.next()
    return
  }

  var assunto = 'OS ' + osNumero + ' atribuída a você'
  var linhaOs = 'OS ' + osNumero + (osTipo ? ' (' + osTipo + ')' : '')
  var mensagem = new MailerMessage({
    from: {
      address: $app.settings().meta.senderAddress,
      name: $app.settings().meta.senderName,
    },
    to: [{ address: destEmail }],
    subject: assunto,
    html:
      '<p>Olá, ' +
      escaparHtml(destNome) +
      '.</p>' +
      '<p>A ' +
      escaparHtml(linhaOs) +
      ' foi <strong>atribuída a você</strong> por ' +
      escaparHtml(quemAtribuiuNome) +
      '.</p>' +
      (equipamento ? '<p>Equipamento: ' + escaparHtml(equipamento) + '</p>' : '') +
      '<p style="color:#64748b;font-size:12px">' +
      escaparHtml(dataHora) +
      ' (horário de Brasília) · Planner Engenharia — Gestão de Obras</p>',
    text:
      'Olá, ' +
      destNome +
      '.\n\n' +
      'A ' +
      linhaOs +
      ' foi atribuída a você por ' +
      quemAtribuiuNome +
      '.\n' +
      (equipamento ? 'Equipamento: ' + equipamento + '\n' : '') +
      '\n' +
      dataHora +
      ' (horário de Brasília)\nPlanner Engenharia — Gestão de Obras',
  })
  try {
    $app.newMailClient().send(mensagem)
  } catch (errMail) {
    console.log('[os-atribuicao] falha ao enviar e-mail para ' + destEmail + ': ' + errMail)
  }

  e.next()
})

// ——— 2) EDIÇÃO: só quando o responsável MUDA de valor ——————————————————
onRecordAfterUpdateSuccess('equip_os', (e) => {
  var rec = e.record

  // quem atribuiu — só em chamada HTTP (save interno do servidor não notifica)
  var auth = null
  try {
    auth = e.requestInfo().auth || null
  } catch (_) {
    auth = null
  }
  if (!auth) {
    e.next()
    return
  }

  var respId = String(rec.get('criado_por') || '').trim()
  if (!respId) {
    // responsável removido (ou nunca houve) — nada a notificar
    e.next()
    return
  }

  // EDIÇÃO: só quando o criado_por MUDOU (estado ANTES do save). Salvar sem
  // mudar o responsável não notifica. (original() no update = estado anterior.)
  var respAntes = ''
  try {
    respAntes = String(rec.original().get('criado_por') || '').trim()
  } catch (_) {
    respAntes = ''
  }
  if (respAntes === respId) {
    e.next()
    return
  }

  // quem fez a atribuição não recebe notificação de si mesmo
  if (respId === String(auth.id)) {
    e.next()
    return
  }

  var app = e.app

  // nome de quem atribuiu (fallback id)
  var quemAtribuiuNome = String(auth.name || '') || String(auth.id)
  try {
    var u = app.findRecordById('users', String(auth.id))
    quemAtribuiuNome = String(u.get('name') || '') || quemAtribuiuNome
  } catch (_) {}

  // dados do destinatário (nome, e-mail) — sem eles, só notificação in-app
  var destNome = respId
  var destEmail = ''
  try {
    var usr = app.findRecordById('users', respId)
    destNome = String(usr.get('name') || '') || destNome
    destEmail = String(usr.get('email') || '').trim()
  } catch (_) {
    // destinatário inexistente (usuário apagado) — segue sem e-mail
  }

  // ——— Dados denormalizados (mesmo padrão das outras notificações) ———
  var osNumero = String(rec.get('numero') || '').trim() || String(rec.id)
  var osTipo = String(rec.get('tipo') || '').trim()

  var equipamento = ''
  try {
    var ativoId = String(rec.get('ativo') || '').trim()
    if (ativoId) {
      var ativo = app.findRecordById('equip_ativos', ativoId)
      var desc = String(ativo.get('descricao') || '').trim()
      var caf = String(ativo.get('codigo_caf') || '').trim()
      equipamento = desc ? desc + (caf ? ' (' + caf + ')' : '') : caf
    }
  } catch (_) {}

  var textoResumo = 'OS atribuída a você por ' + quemAtribuiuNome
  var dataHora = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  var escaparHtml = function (s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  // ——— Notificação in-app (coleção do sino, tipo = 'atribuicao') ———
  try {
    var colNotif = app.findCollectionByNameOrId('equip_os_notificacoes')
    var notif = new Record(colNotif)
    notif.set('usuario_destino', respId)
    notif.set('os', String(rec.id))
    notif.set('os_numero', osNumero)
    notif.set('equipamento', equipamento)
    notif.set('autor_comentario', String(auth.id)) // quem agiu (mesmo campo das outras)
    notif.set('autor_nome', quemAtribuiuNome)
    notif.set('comentario', textoResumo)
    notif.set('tipo', 'atribuicao')
    notif.set('lida', false)
    // preferência do responsável (mig 0054): sem linha = tudo ligado
    var pSino = true
    try {
      var pr = app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', {
        u: respId,
      })
      pSino = pr.get('os_atribuida_sino') !== false
    } catch (_) {
      pSino = true
    }
    if (pSino) app.save(notif)
  } catch (errN) {
    console.log('[os-atribuicao] falha ao gravar notificação in-app da OS ' + rec.id + ': ' + errN)
  }

  // ——— E-mail ao responsável (try/catch próprio) ———
  var pEmail = true
  try {
    var prE = app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', {
      u: respId,
    })
    pEmail = prE.get('os_atribuida_email') !== false
  } catch (_) {
    pEmail = true
  }
  if (!pEmail) {
    e.next()
    return
  }
  if (!destEmail) {
    console.log('[os-atribuicao] responsável ' + respId + ' sem e-mail — e-mail não enviado')
    e.next()
    return
  }

  var assunto = 'OS ' + osNumero + ' atribuída a você'
  var linhaOs = 'OS ' + osNumero + (osTipo ? ' (' + osTipo + ')' : '')
  var mensagem = new MailerMessage({
    from: {
      address: $app.settings().meta.senderAddress,
      name: $app.settings().meta.senderName,
    },
    to: [{ address: destEmail }],
    subject: assunto,
    html:
      '<p>Olá, ' +
      escaparHtml(destNome) +
      '.</p>' +
      '<p>A ' +
      escaparHtml(linhaOs) +
      ' foi <strong>atribuída a você</strong> por ' +
      escaparHtml(quemAtribuiuNome) +
      '.</p>' +
      (equipamento ? '<p>Equipamento: ' + escaparHtml(equipamento) + '</p>' : '') +
      '<p style="color:#64748b;font-size:12px">' +
      escaparHtml(dataHora) +
      ' (horário de Brasília) · Planner Engenharia — Gestão de Obras</p>',
    text:
      'Olá, ' +
      destNome +
      '.\n\n' +
      'A ' +
      linhaOs +
      ' foi atribuída a você por ' +
      quemAtribuiuNome +
      '.\n' +
      (equipamento ? 'Equipamento: ' + equipamento + '\n' : '') +
      '\n' +
      dataHora +
      ' (horário de Brasília)\nPlanner Engenharia — Gestão de Obras',
  })
  try {
    $app.newMailClient().send(mensagem)
  } catch (errMail) {
    console.log('[os-atribuicao] falha ao enviar e-mail para ' + destEmail + ': ' + errMail)
  }

  e.next()
})
