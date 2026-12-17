/// <reference path="../pb_data/types.d.ts" />
// Hook — NOTIFICAÇÃO DE PLANO DE MANUTENÇÃO ALTERADO (equip_planos_manutencao).
//
// Quando um plano preventivo é editado por outro usuário (custo, periodicidade,
// itens, situação, observações…), notifica o CRIADOR do plano (campo
// criado_por — mesmo padrão do responsável da OS) com notificação in-app na
// coleção do sino (equip_os_notificacoes, tipo = 'plano', mig 0053) e e-mail
// pt-BR pelo mailer nativo ($app.newMailClient().send), cada etapa em
// try/catch próprio: falha de e-mail NÃO impede a notificação nem o save.
//
// FILTRO ANTI-SPAM — NÃO notifica quando:
//   a) o save veio de rotina interna do servidor (requestInfo().auth null —
//      idem conclusão/atribuição);
//   b) a ÚNICA coisa que mudou foi a OBRA — propagação automática do hook de
//      transferências (equipamentos.pb.js: ao transferir o ativo, ele grava
//      `p.set('obra', destinoObra)` em TODOS os planos do ativo e nada mais);
//   c) mudanças NADA — salvou sem alterar campo algum (ex.: regravar o mesmo
//      conteúdo pelo diálogo);
//   d) o autor da alteração é o próprio criador do plano (não notificar a si
//      mesmo).
//
// CREATE e DELETE não notificam: criar o plano é ato do próprio criador e
// apagar não deixa "plano" para apontar. onRecordAfterUpdateSuccess (e não
// onRecordUpdateRequest): roda DEPOIS de a gravação ter sucesso — se a alçada
// negar o update (403), nada é notificado.
//
// Runtime goja (JSVM): NADA no escopo do arquivo — cada callback carrega seus
// próprios helpers. Sempre record.id (nunca .getId()); new Record só com
// Collection (string no construtor derruba a ponte Go→JS com 500).

onRecordAfterUpdateSuccess('equip_planos_manutencao', (e) => {
  var rec = e.record
  var original = rec.original()

  // (a) quem alterou — só em chamada HTTP (save interno não notifica)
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

  // ——— Campos que mudaram de verdade (por VALOR) ————————————————
  // Rótulos em português para o resumo da notificação e do e-mail.
  var rotulos = {
    nome: 'nome do plano',
    ativo: 'ativo vinculado',
    obra: 'obra',
    categoria: 'categoria',
    por_tempo_dias: 'intervalo por dias',
    por_horas: 'intervalo por horas',
    por_km: 'intervalo por km',
    custo: 'custo',
    referencia_manual: 'referência manual',
    antecedencia_dias: 'antecedência de aviso',
    responsavel: 'responsável pela execução',
    observacoes: 'observações',
    itens_plano: 'itens do serviço',
    ativo_plano: 'situação (ativo/inativo)',
  }

  var mudancas = []
  for (var campo in rotulos) {
    var antes = original.get(campo)
    var depois = rec.get(campo)
    var a = antes === undefined || antes === null ? '' : JSON.stringify(antes)
    var d = depois === undefined || depois === null ? '' : JSON.stringify(depois)
    if (a !== d) mudancas.push(rotulos[campo])
  }

  // (b) propagação de transferência: só a obra mudou = movimentação
  //     automática do equipamento, sem notificar (anti-spam)
  var relevantes = []
  for (var i = 0; i < mudancas.length; i++) {
    if (mudancas[i] !== 'obra') relevantes.push(mudancas[i])
  }
  if (relevantes.length === 0) {
    e.next()
    return
  }

  // (d) não notificar a si mesmo
  var criadorId = String(rec.get('criado_por') || '').trim()
  if (!criadorId || criadorId === String(auth.id)) {
    e.next()
    return
  }

  var app = e.app

  // nome de quem alterou (fallback id)
  var autorNome = String(auth.name || '') || String(auth.id)
  try {
    var u = app.findRecordById('users', String(auth.id))
    autorNome = String(u.get('name') || '') || autorNome
  } catch (_) {}

  // dados do destinatário (nome, e-mail) — sem eles, só notificação in-app
  var destNome = criadorId
  var destEmail = ''
  try {
    var usr = app.findRecordById('users', criadorId)
    destNome = String(usr.get('name') || '') || destNome
    destEmail = String(usr.get('email') || '').trim()
  } catch (_) {
    // destinatário inexistente (usuário apagado) — segue sem e-mail
  }

  // ——— Identificação do plano (denormalizados da coleção do sino) ———
  // os_numero carrega o NOME do plano (notificação de plano não tem OS);
  // equipamento = código — descrição do ativo vinculado.
  var nomePlano = String(rec.get('nome') || '').trim() || 'Plano de manutenção'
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

  var textoResumo = 'Plano alterado por ' + autorNome + ': ' + relevantes.join(', ')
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

  // Preferências do criador (mig 0054): sem linha = tudo ligado.
  var prefPermite = function (uid, chave) {
    try {
      var p = app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', { u: uid })
      return p.get(chave) !== false
    } catch (_) {
      return true
    }
  }

  // ——— 1) Notificação in-app (coleção do sino, tipo = 'plano') ———
  try {
    var colNotif = app.findCollectionByNameOrId('equip_os_notificacoes')
    var notif = new Record(colNotif)
    notif.set('usuario_destino', criadorId)
    notif.set('os', '') // plano não tem OS — campo opcional desde a mig 0053
    notif.set('os_numero', nomePlano)
    notif.set('equipamento', equipamento)
    notif.set('autor_comentario', String(auth.id)) // quem agiu (mesmo campo das outras)
    notif.set('autor_nome', autorNome)
    notif.set('comentario', textoResumo)
    notif.set('tipo', 'plano')
    notif.set('lida', false)
    if (prefPermite(criadorId, 'plano_sino')) app.save(notif)
  } catch (errN) {
    console.log(
      '[planos-notif] falha ao gravar notificação in-app do plano ' + rec.id + ': ' + errN,
    )
  }

  // ——— 2) E-mail ao criador (try/catch próprio) ———
  if (!prefPermite(criadorId, 'plano_email')) {
    e.next()
    return
  }
  if (!destEmail) {
    console.log('[planos-notif] criador ' + criadorId + ' sem e-mail — e-mail não enviado')
    e.next()
    return
  }

  var assunto = 'Plano de manutenção alterado — ' + nomePlano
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
      '<p>O plano de manutenção <strong>' +
      escaparHtml(nomePlano) +
      '</strong> foi <strong>alterado</strong> por ' +
      escaparHtml(autorNome) +
      '.</p>' +
      (equipamento ? '<p>Equipamento: ' + escaparHtml(equipamento) + '</p>' : '') +
      '<p>O que mudou: ' +
      escaparHtml(relevantes.join(', ')) +
      '</p>' +
      '<p style="color:#64748b;font-size:12px">' +
      escaparHtml(dataHora) +
      ' (horário de Brasília) · Planner Engenharia — Gestão de Obras</p>',
    text:
      'Olá, ' +
      destNome +
      '.\n\n' +
      'O plano de manutenção "' +
      nomePlano +
      '" foi alterado por ' +
      autorNome +
      '.\n' +
      (equipamento ? 'Equipamento: ' + equipamento + '\n' : '') +
      'O que mudou: ' +
      relevantes.join(', ') +
      '\n\n' +
      dataHora +
      ' (horário de Brasília)\nPlanner Engenharia — Gestão de Obras',
  })
  try {
    $app.newMailClient().send(mensagem)
  } catch (errMail) {
    console.log('[planos-notif] falha ao enviar e-mail para ' + destEmail + ': ' + errMail)
  }

  e.next()
})
