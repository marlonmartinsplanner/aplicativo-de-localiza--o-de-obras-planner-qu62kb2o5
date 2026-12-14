/// <reference path="../../src/types/qualidade.ts" />
//
// Hook do módulo QUALIDADE (PocketBase / Skip Cloud) — roda no SERVIDOR:
//
// 1. onRecordCreate('qual_rnc'): numeração RNC-AAAA-NNNN sem risco de
//    duplicidade (tenta até 5x, incrementando), prazo automático pela
//    criticidade (Crítico=5 dias, Médio=15, Mínimo=30, contados da abertura),
//    selo "Reincidente" quando o mesmo empreiteiro + serviço tem RNC nos
//    últimos 180 dias, e trilha de histórico da abertura.
//
// 2. onRecordUpdate('qual_rnc'): bloqueia edição de RNC encerrada (somente
//    leitura), registra trilha de alterações em qual_historico e define
//    encerrada_em quando status muda para 'Encerrada'.
//
// 3. onRecordUpdate('qual_fvs'): ao concluir uma FVS, recalcula o status
//    (qualquer item 'N' → Bloqueada; senão, com todos os itens respondidos →
//    Liberada) e, com item CRÍTICO em 'N', cria a RNC automaticamente já
//    preenchida com obra, local, empreiteiro, serviço, requisito (código,
//    descrição, valor padrão e tolerância do item) e criticidade 'Crítico'.

// NOTA: nenhuma função/constante no nível superior — o JSVM do PocketBase
// executa callbacks em um pool de VM separado, então TODA a lógica (helpers
// incluídos) fica inline dentro de cada callback.

// ----------------------- RNC: criação -----------------------
onRecordCreate('qual_rnc', (e) => {
  const rec = e.record

  const qualDataAgora = () => new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z'
  const qualRegHist = (alvoTipo, alvoId, usuario, detalhe) => {
    const h = new Record($app.findCollectionByNameOrId('qual_historico'))
    h.set('alvo_tipo', alvoTipo)
    h.set('alvo_id', alvoId)
    h.set('usuario', usuario || '(sistema)')
    h.set('detalhe', detalhe)
    $app.save(h)
  }

  // numeração RNC-AAAA-NNNN (servidor, à prova de duplicidade)
  if (!rec.get('numero')) {
    const ano = String(new Date().getFullYear())
    let seq = 0
    try {
      const ultima = $app.findFirstRecordByFilter(
        'qual_rnc',
        "numero ~ 'RNC-" + ano + "-'",
        '-created',
      )
      if (ultima) {
        const m = String(ultima.get('numero')).match(/(\d+)$/)
        if (m) seq = parseInt(m[1], 10)
      }
    } catch (_) {}
    for (let i = 0; i < 5; i++) {
      seq++
      const candidato = 'RNC-' + ano + '-' + String(seq).padStart(4, '0')
      try {
        $app.findFirstRecordByFilter('qual_rnc', "numero = '" + candidato + "'")
      } catch (_) {
        rec.set('numero', candidato)
        break
      }
    }
  }

  // prazo automático pela criticidade
  const criticidade = rec.get('criticidade') || 'Médio'
  let dias = 15
  if (criticidade === 'Crítico') dias = 5
  if (criticidade === 'Mínimo') dias = 30
  if (!rec.get('prazo')) {
    rec.set(
      'prazo',
      new Date(Date.now() + dias * 86400000).toISOString().replace('T', ' ').slice(0, 19) + 'Z',
    )
  }
  rec.set('prazo_dias', dias)
  if (!rec.get('status')) rec.set('status', 'Aberta')
  if (!rec.get('aberta_em')) rec.set('aberta_em', qualDataAgora())

  // reincidência: mesmo empreiteiro + serviço nos últimos 180 dias
  if (!rec.get('reincidente') && rec.get('empreiteiro')) {
    const corte =
      new Date(Date.now() - 180 * 86400000).toISOString().replace('T', ' ').slice(0, 19) + 'Z'
    const filtro =
      "empreiteiro = '" +
      String(rec.get('empreiteiro')).replace(/'/g, "''") +
      "' && servico = '" +
      String(rec.get('servico') || '').replace(/'/g, "''") +
      "' && aberta_em >= '" +
      corte +
      "'"
    try {
      const anteriores = $app.findRecordsByFilter('qual_rnc', filtro, '-created', 1, 0)
      if (anteriores.length > 0) rec.set('reincidente', true)
    } catch (_) {}
  }
})

// após gravar, registra a trilha da abertura
onRecordAfterCreateSuccess('qual_rnc', (e) => {
  const rec = e.record

  const qualRegHist = (alvoTipo, alvoId, usuario, detalhe) => {
    const h = new Record($app.findCollectionByNameOrId('qual_historico'))
    h.set('alvo_tipo', alvoTipo)
    h.set('alvo_id', alvoId)
    h.set('usuario', usuario || '(sistema)')
    h.set('detalhe', detalhe)
    $app.save(h)
  }

  qualRegHist(
    'RNC',
    rec.id,
    rec.get('criado_por') || '(sistema)',
    'RNC ' +
      rec.get('numero') +
      ' aberta' +
      (rec.get('fvs') ? ' automaticamente pela FVS' : '') +
      ' — criticidade ' +
      rec.get('criticidade') +
      ', prazo ' +
      String(rec.get('prazo')).slice(0, 10) +
      '.',
  )
})

// ----------------------- RNC: atualização -----------------------
onRecordUpdate('qual_rnc', (e) => {
  const rec = e.record
  const original = e.record.original()

  const qualRegHist = (alvoTipo, alvoId, usuario, detalhe) => {
    const h = new Record($app.findCollectionByNameOrId('qual_historico'))
    h.set('alvo_tipo', alvoTipo)
    h.set('alvo_id', alvoId)
    h.set('usuario', usuario || '(sistema)')
    h.set('detalhe', detalhe)
    $app.save(h)
  }

  if (original.get('status') === 'Encerrada') {
    const mudou =
      rec.get('status') !== 'Encerrada' ||
      rec.get('reabertura_justificativa') !== original.get('reabertura_justificativa')
    // só permite a REABERTURA formal (status muda com justificativa gravada);
    // qualquer outra edição de RNC encerrada é bloqueada.
    if (!mudou || !rec.get('reabertura_justificativa')) {
      throw new BadRequestError(
        'RNC encerrada é somente leitura. Use a reabertura com justificativa.',
      )
    }
    // dados da reabertura (data e autor), gravados no SERVIDOR.
    // O autor é o usuário autenticado no pedido (o mesmo padrão dos demais
    // hooks) — "reabertura_por" NÃO existe no schema e o PocketBase o
    // descarta, então cairia sempre no fallback criado_por.
    const authReabertura = e.requestInfo().auth
    const por =
      (authReabertura && (authReabertura.get('name') || authReabertura.get('email'))) ||
      rec.get('criado_por') ||
      '(sistema)'
    const agora = new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z'
    if (!rec.get('reaberta_em')) rec.set('reaberta_em', agora)
    rec.set('reaberta_por', por)
    // histórico acumulado de reaberturas (json)
    const lista = rec.get('reaberturas') || []
    if (Array.isArray(lista)) {
      lista.push({
        data: agora,
        por: por,
        justificativa: String(rec.get('reabertura_justificativa')),
      })
      rec.set('reaberturas', lista)
    }
    qualRegHist(
      'RNC',
      rec.id,
      por,
      'RNC REABERTA. Justificativa: ' + rec.get('reabertura_justificativa'),
    )
    e.next()
    return
  }

  if (rec.get('status') === 'Encerrada' && original.get('status') !== 'Encerrada') {
    if (rec.get('eficacia_resultado') !== 'Eficaz') {
      throw new BadRequestError(
        'Não é possível encerrar: a verificação de eficácia precisa estar "Eficaz".',
      )
    }
    const plano = rec.get('plano') || []
    if (plano.length === 0 || plano.some((a) => a.status !== 'Concluída')) {
      throw new BadRequestError(
        'Não é possível encerrar: todas as ações do plano 5W2H precisam estar "Concluída".',
      )
    }
    if (!rec.get('visto_rt')) {
      throw new BadRequestError(
        'Não é possível encerrar: falta o visto do Responsável Técnico (RT).',
      )
    }
    rec.set('encerrada_em', new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z')
  }

  // trilha: campos que mudaram
  const monitorados = [
    'status',
    'criticidade',
    'descricao',
    'empreiteiro',
    'servico',
    'sistema',
    'contencao_acao',
    'contencao_aprovada',
    'contencao_descricao',
    'causas_6m',
    'cinco_porques',
    'plano',
    'eficacia_metodo',
    'eficacia_resultado',
    'eficacia_evidencias',
    'visto_rt',
    'visto_gerente',
    'visto_diretoria',
    'prazo',
  ]
  const mudancas = []
  for (const campo of monitorados) {
    const antes = JSON.stringify(original.get(campo) === undefined ? null : original.get(campo))
    const depois = JSON.stringify(rec.get(campo) === undefined ? null : rec.get(campo))
    if (antes !== depois) mudancas.push(campo)
  }
  if (mudancas.length > 0) {
    rec.set('alterado_por', rec.get('alterado_por') || '')
    qualRegHist(
      'RNC',
      rec.id,
      rec.get('criado_por') || '(sistema)',
      'Alterado: ' + mudancas.join(', ') + '.',
    )
  }
})

// ----------------------- FVS: criação (numeração servidor) -----------------------
onRecordCreate('qual_fvs', (e) => {
  const rec = e.record
  if (rec.get('numero_fvs')) {
    e.next()
    return
  }
  // FVS.00010, FVS.00020… (incremento de 10, mesmo padrão servidor da RNC)
  let seq = 0
  try {
    const maior = $app.findFirstRecordByFilter('qual_fvs', "numero_fvs != ''", '-numero_fvs')
    if (maior) {
      const m = String(maior.get('numero_fvs')).replace(/\D/g, '')
      if (m) seq = parseInt(m, 10) || 0
    }
  } catch (_) {}
  for (let i = 0; i < 5; i++) {
    seq += 10
    const candidato = 'FVS.' + String(seq).padStart(5, '0')
    try {
      $app.findFirstRecordByFilter('qual_fvs', "numero_fvs = '" + candidato + "'")
    } catch (_) {
      rec.set('numero_fvs', candidato)
      break
    }
  }
})

// ----------------------- FVS: atualização -----------------------
onRecordUpdate('qual_fvs', (e) => {
  const rec = e.record
  const original = e.record.original()
  const itens = rec.get('itens') || []

  const qualRegHist = (alvoTipo, alvoId, usuario, detalhe) => {
    const h = new Record($app.findCollectionByNameOrId('qual_historico'))
    h.set('alvo_tipo', alvoTipo)
    h.set('alvo_id', alvoId)
    h.set('usuario', usuario || '(sistema)')
    h.set('detalhe', detalhe)
    $app.save(h)
  }

  if (!Array.isArray(itens) || itens.length === 0) {
    e.next()
    return
  }

  const respondidos = itens.filter(
    (i) => i.resultado === 'S' || i.resultado === 'N' || i.resultado === 'NA',
  )
  const naoConformes = itens.filter((i) => i.resultado === 'N')
  const criticosNC = itens.filter((i) => i.resultado === 'N' && i.critico)

  // status calculado (só recalcula quando a ficha é marcada como concluída)
  if (rec.get('concluida')) {
    if (naoConformes.length > 0) {
      rec.set('status', 'Bloqueada')
    } else if (respondidos.length === itens.length) {
      rec.set('status', 'Liberada')
    } else {
      rec.set('status', 'Em preenchimento')
    }
  } else if (rec.get('status') !== 'Bloqueada' || original.get('concluida')) {
    rec.set('status', 'Em preenchimento')
  }

  // trilha de alterações
  const monitorados = ['status', 'itens', 'observacoes', 'acoes', 'concluida']
  const mudancas = []
  for (const campo of monitorados) {
    const antes = JSON.stringify(original.get(campo) === undefined ? null : original.get(campo))
    const depois = JSON.stringify(rec.get(campo) === undefined ? null : rec.get(campo))
    if (antes !== depois) mudancas.push(campo)
  }
  if (mudancas.length > 0) {
    qualRegHist(
      'FVS',
      rec.id,
      rec.get('criado_por') || '(sistema)',
      'Alterado: ' +
        mudancas.join(', ') +
        (mudancas.indexOf('status') >= 0 ? ' → ' + rec.get('status') : '') +
        '.',
    )
  }

  // item crítico não conforme → RNC automática, já preenchida
  if (rec.get('concluida') && criticosNC.length > 0 && !original.get('concluida')) {
    const criticosAnteriores = (original.get('itens') || []).filter(
      (i) => i.resultado === 'N' && i.critico,
    )
    if (criticosAnteriores.length === 0) {
      const rncCollection = $app.findCollectionByNameOrId('qual_rnc')
      const novas = []
      for (const item of criticosNC) {
        const rnc = new Record(rncCollection)
        rnc.set('obra', rec.get('obra'))
        rnc.set('fvs', rec.id)
        rnc.set('item_codigo', item.codigo || '')
        rnc.set(
          'requisito',
          [
            item.codigo,
            item.descricao,
            'Padrão: ' + (item.valor_padrao || '—'),
            'Tolerância: ' + (item.tolerancia || '—'),
          ].join(' | '),
        )
        const local = [rec.get('frente'), rec.get('trecho'), rec.get('estaca')]
          .filter(Boolean)
          .join(', ')
        rnc.set('local', local)
        rnc.set('empreiteiro', rec.get('empreiteiro') || '')
        rnc.set('servico', rec.get('servico') || '')
        rnc.set(
          'descricao',
          'FVS reprovada no item ' +
            (item.codigo || '—') +
            ' — ' +
            (item.descricao || '') +
            '. Valor medido: ' +
            (item.valor_medido || '(não informado)') +
            '. Observação: ' +
            (item.observacao || '(sem observação)') +
            '.',
        )
        rnc.set('criticidade', 'Crítico')
        rnc.set('origem', 'Inspeção interna (FVS)')
        rnc.set('objeto', 'Serviço')
        rnc.set('tipo_acao', 'Corretiva')
        rnc.set('criado_por', rec.get('verificador') || rec.get('criado_por') || '(sistema)')
        $app.save(rnc)
        novas.push(rnc.id)
        qualRegHist(
          'RNC',
          rnc.id,
          rec.get('verificador') || '(sistema)',
          'RNC ' +
            rnc.get('numero') +
            ' gerada automaticamente pela FVS (item crítico ' +
            (item.codigo || '—') +
            ').',
        )
      }
      if (novas.length > 0) {
        const jaTem = rec.get('rncs') || []
        rec.set('rncs', jaTem.concat(novas))
        qualRegHist(
          'FVS',
          rec.id,
          rec.get('verificador') || '(sistema)',
          'Item crítico não conforme — FVS BLOQUEADA e RNC ' +
            novas.length +
            ' gerada(s) automaticamente.',
        )
      }
    }
  }
})
