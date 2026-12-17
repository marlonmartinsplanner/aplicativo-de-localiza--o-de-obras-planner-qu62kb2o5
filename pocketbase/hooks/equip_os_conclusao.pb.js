/// <reference path="../pb_data/types.d.ts" />
// Hook — NOTIFICAÇÃO DE CONCLUSÃO DE OS DE EQUIPAMENTOS (equip_os).
//
// Quando uma OS passa para o status "Concluída" (update pelo diálogo da OS —
// DialogOS.tsx/AbaManutenção), notifica o RESPONSÁVEL da OS (equip_os.criado_por
// — o usuário criador, mesma fonte do filtro de responsável da Manutenção e das
// notificações de comentário). Criador e responsável são o MESMO campo na
// coleção; a lista de destinatários é deduplicada, então quem é ambos recebe
// UMA notificação só. Quem CONCLUIU a própria OS não recebe nada (nem e-mail).
//
// onRecordAfterUpdateSuccess (e não onRecordUpdateRequest): só roda DEPOIS de a
// gravação ter sucesso — se o hook equip_os_permissoes.pb.js negar a alçada
// (403), o save aborta e nada é notificado. Também cobre o caminho interno
// (app.save do hook equipamentos.pb.js): lá requestInfo().auth é null e o
// status nunca muda, mas o guard de auth + transição de status defende mesmo
// assim (sem auto-notificação de save interno, sem re-notificar OS já
// concluída — compara com original(), o estado ANTES do save).
//
// Notificação in-app na MESMA coleção do sino (equip_os_notificacoes, mig 0050)
// com tipo = 'conclusao' (mig 0051) — o sino, realtime, badge e clique-para-
// abrir-e-marcar-lida funcionam sem mudança estrutural. E-mail pt-BR pelo
// mailer nativo ($app.newMailClient().send), try/catch próprio: falha de
// e-mail NÃO impede a notificação nem o save (o update já aconteceu).
//
// Runtime goja (JSVM): NADA no escopo do arquivo — cada callback carrega seus
// próprios helpers. Sempre record.id (nunca .getId()); new Record só com
// Collection (string no construtor derruba a ponte Go→JS com 500).

onRecordAfterUpdateSuccess('equip_os', (e) => {
  const rec = e.record

  // quem concluiu — só em chamada HTTP (save interno não notifica)
  let auth = null
  try {
    auth = e.requestInfo().auth || null
  } catch (_) {
    auth = null
  }
  if (!auth) {
    e.next()
    return
  }

  // transição de status: tinha que NÃO estar concluída antes e estar agora
  const statusAntes = String(rec.original().get('status') || '').trim()
  const statusAgora = String(rec.get('status') || '').trim()
  if (statusAgora !== 'Concluída' || statusAntes === 'Concluída') {
    e.next()
    return
  }

  const app = e.app
  const quemConcluiuId = String(auth.id)
  let quemConcluiuNome = String(auth.name || '') || String(auth.id)
  try {
    const u = app.findRecordById('users', quemConcluiuId)
    quemConcluiuNome = String(u.get('name') || '') || quemConcluiuNome
  } catch (_) {}

  // ——— Destinatários: criador + responsável, deduplicados, sem quem concluiu ———
  const destinoIds = []
  const visto = {}
  const pushDestino = function (id) {
    const idStr = String(id || '').trim()
    if (!idStr || idStr === quemConcluiuId || visto[idStr]) return
    visto[idStr] = true
    destinoIds.push(idStr)
  }
  pushDestino(rec.get('criado_por')) // criador = responsável (mesmo campo)

  if (destinoIds.length === 0) {
    e.next()
    return
  }

  // ——— Dados denormalizados (mesmo padrão das notificações de comentário) ———
  const osNumero = String(rec.get('numero') || '').trim() || String(rec.id)
  const osTipo = String(rec.get('tipo') || '').trim()

  let equipamento = ''
  try {
    const ativoId = String(rec.get('ativo') || '').trim()
    if (ativoId) {
      const ativo = app.findRecordById('equip_ativos', ativoId)
      const desc = String(ativo.get('descricao') || '').trim()
      const caf = String(ativo.get('codigo_caf') || '').trim()
      equipamento = desc ? (caf ? desc + ' (' + caf + ')' : desc) : caf
    }
  } catch (_) {}

  const textoResumo = 'OS concluída por ' + quemConcluiuNome
  const dataHora = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  // Helpers DENTRO do callback (JSVM roda callbacks em VMs separadas).
  const escaparHtml = function (s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  const enviarEmail = function (destEmail, destNome) {
    if (!destEmail) return
    const assunto = 'OS ' + osNumero + ' concluída'
    const linhaOs = 'OS ' + osNumero + (osTipo ? ' (' + osTipo + ')' : '')
    const mensagem = new MailerMessage({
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
        ' foi <strong>concluída</strong> por ' +
        escaparHtml(quemConcluiuNome) +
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
        ' foi concluída por ' +
        quemConcluiuNome +
        '.\n' +
        (equipamento ? 'Equipamento: ' + equipamento + '\n' : '') +
        '\n' +
        dataHora +
        ' (horário de Brasília)\nPlanner Engenharia — Gestão de Obras',
    })
    try {
      $app.newMailClient().send(mensagem)
    } catch (errMail) {
      console.log('[os-conclusao] falha ao enviar e-mail para ' + destEmail + ': ' + errMail)
    }
  }

  // Preferências do destinatário (mig 0054): sem linha = tudo ligado.
  const prefPermite = function (uid, chave) {
    try {
      const p = app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', {
        u: uid,
      })
      return p.get(chave) !== false
    } catch (_) {
      return true
    }
  }

  destinoIds.forEach(function (destId) {
    // dados do destinatário (nome, e-mail) — sem eles, só notificação in-app
    let destNome = destId
    let destEmail = ''
    try {
      const usr = app.findRecordById('users', destId)
      destNome = String(usr.get('name') || '') || destNome
      destEmail = String(usr.get('email') || '').trim()
    } catch (_) {
      // destinatário inexistente (usuário apagado) — segue sem e-mail
    }

    // ——— 1) Notificação in-app (coleção do sino, tipo = 'conclusao') ———
    try {
      const colNotif = app.findCollectionByNameOrId('equip_os_notificacoes')
      const notif = new Record(colNotif)
      notif.set('usuario_destino', destId)
      notif.set('os', String(rec.id))
      notif.set('os_numero', osNumero)
      notif.set('equipamento', equipamento)
      notif.set('autor_comentario', quemConcluiuId) // quem agiu (mesmo campo das notif. de comentário)
      notif.set('autor_nome', quemConcluiuNome)
      notif.set('comentario', textoResumo)
      notif.set('tipo', 'conclusao')
      notif.set('lida', false)
      if (prefPermite(destId, 'os_concluida_sino')) app.save(notif)
    } catch (errN) {
      console.log('[os-conclusao] falha ao gravar notificação in-app da OS ' + rec.id + ': ' + errN)
    }

    // ——— 2) E-mail (try/catch próprio; sem e-mail, só registra) ———
    if (!destEmail) {
      console.log('[os-conclusao] destinatário ' + destId + ' sem e-mail — e-mail não enviado')
      return
    }
    if (!prefPermite(destId, 'os_concluida_email')) return
    enviarEmail(destEmail, destNome)
  })

  e.next()
})
