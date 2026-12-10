// Hook de servidor do módulo SST — SEGURANÇA DO TRABALHO (sst_*).
// Fonte da verdade das regras; a tela só reflete e valida antes.
//
// FASE 1: EPI (CA vencido recusado, estoque nunca negativo), aptidão do
// colaborador (ASO/treinamento/OS), imutabilidade de registros assinados,
// trilha em sst_audit_log idempotente.
//
// FASE 2 (controle de risco):
//  - PT só nasce/fica aberta com APR Aprovada, não cancelada e dentro da
//    validade; PT com data passada não é aberta e expira no fim do período;
//    fechamento exige motivo; PT fechada/expirada/cancelada é imutável.
//  - sst_pt_executante recusa colaborador inapto (ASO vencido, treinamento
//    vencido, OS não assinada) e, para PT de altura/confinado/eletricidade,
//    exige aptidão específica (treinamento NR-35/NR-33/NR-10 na função) ou
//    confirmação no campo aptidao_esp.
//  - OS operacional exige APR vinculada válida e RECUSA equipamento cuja
//    última inspeção (equip_inspecoes, NR-12) seja "Inapto".
//  - APR aprovada é imutável; aprovação exige Segurança E Líder; vencida
//    vira Expirada.
//  - OS por função é versionada: assinada é imutável — cria-se nova versão.
//
// Runtime goja do PocketBase (JSVM): NADA de efeitos no escopo do arquivo —
// cada callback carrega seus próprios helpers internos (pools de VM separados).
// Sempre record.id (nunca .getId()).

// ---------------------------------------------------------------- EPI entrega
onRecordCreate(
  'sst_epi_entrega',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    const cat = app.findRecordById('sst_epi_catalogo', e.record.getString('catalogo'))
    const ca = cat.getString('ca')
    const validade = cat.getString('ca_validade')
    const hoje = new Date().toISOString().slice(0, 10)
    const validadeDia = validade ? validade.slice(0, 10) : ''
    if (ca && validadeDia && validadeDia < hoje) {
      throw new BadRequestError(
        'EPI recusado: o CA ' +
          ca +
          ' (' +
          cat.getString('descricao') +
          ') está VENCIDO desde ' +
          validadeDia +
          '. Regularize o cadastro ou escolha outro EPI.',
      )
    }

    // Espelha CA e validade do catálogo no ato da entrega (leitura fiel do PDF).
    e.record.set('ca', ca)
    e.record.set('ca_validade', validade)

    // Baixa o estoque do catálogo (nunca abaixo de zero) — idempotente pela trilha.
    const detalhe = 'Entrega ' + e.record.id + ' baixou ' + (e.record.getFloat('quantidade') || 0)
    const jaBaixou =
      app.findRecordsByFilter(
        'sst_audit_log',
        "colecao = 'sst_epi_catalogo' && registro_id = {:id} && o_que ~ {:s}",
        '',
        1,
        0,
        { id: cat.id, s: 'Entrega ' + e.record.id + ' baixou' },
      ).length > 0
    if (!jaBaixou) {
      const atual = cat.getFloat('estoque') || 0
      const qtd = e.record.getFloat('quantidade') || 0
      if (qtd > atual + 0.0001) {
        throw new BadRequestError(
          'Estoque insuficiente de ' + cat.getString('descricao') + ' (tem ' + atual + ').',
        )
      }
      cat.set('estoque', Math.max(0, atual - qtd))
      app.save(cat)
      AUD(cat.id, 'sst_epi_catalogo', 'editar', detalhe, '', '')
    }

    AUD(
      e.record.id,
      'sst_epi_entrega',
      'criar',
      'Entrega de EPI registrada — ' + cat.getString('descricao'),
      '',
      '',
    )
    e.next()
  },
  'sst_epi_entrega',
)

onRecordUpdate(
  'sst_epi_entrega',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    const assinadaAntes = antes.getBool('assinada')
    const assinadaAgora = e.record.getBool('assinada')
    const mudouFicha =
      antes.getString('colaborador') !== e.record.getString('colaborador') ||
      antes.getString('catalogo') !== e.record.getString('catalogo') ||
      (antes.getFloat('quantidade') || 0) !== (e.record.getFloat('quantidade') || 0)
    if (assinadaAntes && mudouFicha) {
      throw new BadRequestError('Entrega assinada é imutável — cancele e emita novo termo/entrega.')
    }
    if (assinadaAgora && !assinadaAntes && !e.record.getString('assinatura')) {
      throw new BadRequestError(
        'Assine no campo para registrar a entrega (assinatura obrigatória).',
      )
    }
    AUD(
      e.record.id,
      'sst_epi_entrega',
      'editar',
      assinadaAgora && !assinadaAntes ? 'Entrega assinada pelo colaborador' : 'Entrega atualizada',
      '',
      '',
    )
    e.next()
  },
  'sst_epi_entrega',
)

// ---------------------------------------------------------------------- termo
onRecordCreate(
  'sst_epi_termo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoInapto = function (cid) {
      let c = null
      try {
        c = app.findRecordById('sst_colaborador', cid)
      } catch (_) {
        return 'Colaborador não encontrado.'
      }
      const hoje = new Date().toISOString().slice(0, 10)
      const aso = (c.getString('aso_validade') || '').slice(0, 10)
      const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
      const motivos = []
      if (!aso) motivos.push('ASO não registrado')
      else if (aso < hoje) motivos.push('ASO vencido em ' + aso)
      if (!tre) motivos.push('Treinamento não registrado')
      else if (tre < hoje) motivos.push('Treinamento vencido em ' + tre)
      if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
      return motivos.length ? motivos.join('; ') : ''
    }

    const colab = app.findRecordById('sst_colaborador', e.record.getString('colaborador'))
    if (e.record.getBool('assinada')) {
      const m = motivoInapto(e.record.getString('colaborador'))
      if (m) {
        throw new BadRequestError(
          'Colaborador inapto (' +
            m +
            ') — regularize ASO/treinamento/OS antes de assinar ciência.',
        )
      }
    }
    AUD(
      e.record.id,
      'sst_epi_termo',
      'criar',
      'Termo rev.' + e.record.getString('revisao') + ' criado para ' + colab.getString('nome'),
      '',
      '',
    )
    e.next()
  },
  'sst_epi_termo',
)

onRecordUpdate(
  'sst_epi_termo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoInapto = function (cid) {
      let c = null
      try {
        c = app.findRecordById('sst_colaborador', cid)
      } catch (_) {
        return 'Colaborador não encontrado.'
      }
      const hoje = new Date().toISOString().slice(0, 10)
      const aso = (c.getString('aso_validade') || '').slice(0, 10)
      const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
      const motivos = []
      if (!aso) motivos.push('ASO não registrado')
      else if (aso < hoje) motivos.push('ASO vencido em ' + aso)
      if (!tre) motivos.push('Treinamento não registrado')
      else if (tre < hoje) motivos.push('Treinamento vencido em ' + tre)
      if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
      return motivos.length ? motivos.join('; ') : ''
    }

    const antes = e.record.original()
    const assinadaAntes = antes.getBool('assinada')
    const assinadaAgora = e.record.getBool('assinada')
    if (assinadaAntes) {
      // Imutável, EXCETO cancelamento com justificativa (nova versão fica na tela).
      const soCancelamento =
        e.record.getBool('cancelado') === true &&
        e.record.getString('cancelamento_justificativa') !== ''
      if (!soCancelamento) {
        throw new BadRequestError(
          'Termo assinado é imutável — cancele com justificativa e gere nova versão.',
        )
      }
      AUD(
        e.record.id,
        'sst_epi_termo',
        'cancelar',
        'Cancelado: ' + e.record.getString('cancelamento_justificativa'),
        'versão ' + (antes.getFloat('versao') || 0),
        'cancelado',
      )
    } else if (assinadaAgora) {
      const m = motivoInapto(e.record.getString('colaborador'))
      if (m) {
        throw new BadRequestError(
          'Colaborador inapto (' +
            m +
            ') — regularize ASO/treinamento/OS antes de assinar ciência.',
        )
      }
      e.record.set('assinada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_epi_termo',
        'editar',
        'Ciência de termo assinada (hash ' + e.record.getString('assinatura_hash') + ')',
        'assinada=false',
        'assinada=true',
      )
    }
    e.next()
  },
  'sst_epi_termo',
)

// ------------------------------------------------------------------------ DDS
onRecordCreate(
  'sst_dds',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoInapto = function (cid) {
      let c = null
      try {
        c = app.findRecordById('sst_colaborador', cid)
      } catch (_) {
        return null
      }
      const hoje = new Date().toISOString().slice(0, 10)
      const aso = (c.getString('aso_validade') || '').slice(0, 10)
      const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
      const motivos = []
      if (!aso) motivos.push('ASO não registrado')
      else if (aso < hoje) motivos.push('ASO vencido em ' + aso)
      if (!tre) motivos.push('Treinamento não registrado')
      else if (tre < hoje) motivos.push('Treinamento vencido em ' + tre)
      if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
      return motivos.length ? c.getString('nome') + ': ' + motivos.join('; ') : null
    }

    // Inapto não entra na lista de presença (checado também na tela).
    if (e.record.getString('presencas')) {
      const inaptos = []
      JSON.parse(e.record.getString('presencas') || '[]').forEach((p) => {
        if (!p.colaborador) return
        const m = motivoInapto(p.colaborador)
        if (m) inaptos.push(m)
      })
      if (inaptos.length) {
        throw new BadRequestError(
          'Recusado — presença de colaborador inapto (' +
            inaptos.join(' | ') +
            '). Remova da lista ou regularize.',
        )
      }
    }
    // Anexo (foto/PDF do DDS assinado em campo) substitui a assinatura digital.
    const temAnexo = !!e.record.getString('anexo')
    if (e.record.getBool('assinada') && !e.record.getString('assinatura_condutor') && !temAnexo) {
      throw new BadRequestError(
        'DDS assinado exige a assinatura do condutor ou o anexo do DDS assinado.',
      )
    }
    if (temAnexo && !e.record.getBool('assinada')) {
      e.record.set('assinada', true)
      e.record.set('assinada_em', new Date().toISOString())
    }
    AUD(
      e.record.id,
      'sst_dds',
      'criar',
      'DDS ' +
        e.record.getString('data') +
        ' — ' +
        e.record.getInt('participantes') +
        ' participantes',
      '',
      '',
    )
    e.next()
  },
  'sst_dds',
)

onRecordUpdate(
  'sst_dds',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    const assinadaAntes = antes.getBool('assinada')
    const assinadaAgora = e.record.getBool('assinada')
    const canceladoAgora = e.record.getBool('cancelado')
    const justificativa = e.record.getString('cancelamento_justificativa')
    if (assinadaAntes && !canceladoAgora) {
      const mudouConteudo =
        antes.getString('presencas') !== e.record.getString('presencas') ||
        antes.getString('desenvolvimento') !== e.record.getString('desenvolvimento') ||
        antes.getString('obra') !== e.record.getString('obra') ||
        antes.getString('data') !== e.record.getString('data')
      if (mudouConteudo) {
        throw new BadRequestError(
          'DDS assinado é imutável — cancele com justificativa e registre novo DDS (campo "substitui").',
        )
      }
    }
    if (canceladoAgora && !antes.getBool('cancelado') && !justificativa) {
      throw new BadRequestError('Cancelar DDS exige justificativa.')
    }
    // Anexo (foto/PDF do DDS assinado em campo) substitui a assinatura digital.
    const temAnexo = !!e.record.getString('anexo')
    if (assinadaAgora && !assinadaAntes) {
      if (!e.record.getString('assinatura_condutor') && !temAnexo) {
        throw new BadRequestError('DDS assinado exige a assinatura do condutor ou o anexo.')
      }
      e.record.set('assinada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_dds',
        'editar',
        temAnexo && !e.record.getString('assinatura_condutor')
          ? 'Ata assinada com anexo do DDS assinado em campo'
          : 'Ata assinada pelo condutor (hash ' + e.record.getString('assinatura_hash') + ')',
        'assinada=false',
        'assinada=true',
      )
    } else if (temAnexo && !antes.getString('anexo')) {
      // Anexo adicionado a um DDS ainda não assinado — vira assinado.
      e.record.set('assinada', true)
      e.record.set('assinada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_dds',
        'editar',
        'Ata assinada com anexo do DDS assinado',
        '',
        'assinada=true',
      )
    }
    if (canceladoAgora && !antes.getBool('cancelado')) {
      AUD(
        e.record.id,
        'sst_dds',
        'cancelar',
        'DDS cancelado: ' + justificativa,
        'ativo',
        'cancelado',
      )
    }
    e.next()
  },
  'sst_dds',
)

// -------------------------------------------------------------------- efetivo
onRecordCreate(
  'sst_efetivo_diario',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    // Recalcula homem-hora no servidor (itens: [{funcao, proprio, terceiro, horas}]).
    let hh = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((i) => {
        hh += ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8)
      })
    } catch (_) {}
    e.record.set('homem_hora', hh)
    AUD(e.record.id, 'sst_efetivo_diario', 'criar', 'Efetivo lançado — ' + hh + ' h.h', '', '')
    e.next()
  },
  'sst_efetivo_diario',
)

onRecordUpdate(
  'sst_efetivo_diario',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    let hh = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((i) => {
        hh += ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8)
      })
    } catch (_) {}
    e.record.set('homem_hora', hh)
    AUD(e.record.id, 'sst_efetivo_diario', 'editar', 'Efetivo alterado — ' + hh + ' h.h', '', '')
    e.next()
  },
  'sst_efetivo_diario',
)

// --------------------------------------------------------------- estoque EPI
onRecordCreate(
  'sst_epi_estoque_mov',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const cat = app.findRecordById('sst_epi_catalogo', e.record.getString('catalogo'))
    const qtd = e.record.getFloat('quantidade') || 0
    const tipo = e.record.getString('tipo')
    const atual = cat.getFloat('estoque') || 0
    if (tipo === 'Saída' && qtd > atual + 0.0001) {
      throw new BadRequestError(
        'Estoque insuficiente de ' + cat.getString('descricao') + ' (tem ' + atual + ').',
      )
    }
    const novo = tipo === 'Entrada' ? atual + qtd : Math.max(0, atual - qtd)
    const detalhe = 'Movimento ' + e.record.id + ' (' + tipo + ' ' + qtd + ') → estoque ' + novo
    const jaTem =
      app.findRecordsByFilter(
        'sst_audit_log',
        "colecao = 'sst_epi_catalogo' && registro_id = {:id} && o_que = {:s}",
        '',
        1,
        0,
        { id: cat.id, s: detalhe },
      ).length > 0
    if (!jaTem) {
      cat.set('estoque', novo)
      app.save(cat)
      AUD(cat.id, 'sst_epi_catalogo', 'editar', detalhe, '', '')
    }
    AUD(
      e.record.id,
      'sst_epi_estoque_mov',
      'criar',
      tipo + ' de ' + qtd + ' — ' + cat.getString('descricao'),
      '',
      '',
    )
    e.next()
  },
  'sst_epi_estoque_mov',
)

onRecordUpdate(
  'sst_epi_estoque_mov',
  (e) => {
    throw new BadRequestError('Movimento de estoque é imutável — faça novo movimento de correção.')
  },
  'sst_epi_estoque_mov',
)

// ------------------------------------------------------------------ catálogo
onRecordCreate(
  'sst_epi_catalogo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    AUD(
      e.record.id,
      'sst_epi_catalogo',
      'criar',
      'EPI de catálogo criado — ' + e.record.getString('descricao'),
      '',
      '',
    )
    e.next()
  },
  'sst_epi_catalogo',
)

onRecordUpdate(
  'sst_epi_catalogo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    const mudouCa =
      antes.getString('ca') !== e.record.getString('ca') ||
      antes.getString('ca_validade') !== e.record.getString('ca_validade')
    if (mudouCa) {
      AUD(
        e.record.id,
        'sst_epi_catalogo',
        'editar',
        'CA/validade alterados: ' +
          antes.getString('ca') +
          ' (' +
          antes.getString('ca_validade') +
          ') → ' +
          e.record.getString('ca') +
          ' (' +
          e.record.getString('ca_validade') +
          ')',
        antes.getString('ca'),
        e.record.getString('ca'),
      )
    }
    e.next()
  },
  'sst_epi_catalogo',
)

// --------------------------------------------------------------- colaborador
onRecordCreate(
  'sst_colaborador',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    AUD(
      e.record.id,
      'sst_colaborador',
      'criar',
      'Colaborador cadastrado — ' + e.record.getString('nome'),
      '',
      '',
    )
    e.next()
  },
  'sst_colaborador',
)

onRecordUpdate(
  'sst_colaborador',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    const mudouApto =
      antes.getString('aso_validade') !== e.record.getString('aso_validade') ||
      antes.getString('treinamento_validade') !== e.record.getString('treinamento_validade') ||
      antes.getBool('os_assinada') !== e.record.getBool('os_assinada')
    if (mudouApto) {
      AUD(
        e.record.id,
        'sst_colaborador',
        'editar',
        'Aptidão atualizada (ASO ' +
          e.record.getString('aso_validade') +
          ' / trein. ' +
          e.record.getString('treinamento_validade') +
          ' / OS ' +
          (e.record.getBool('os_assinada') ? 'assinada' : 'não assinada') +
          ')',
        '',
        '',
      )
    }
    e.next()
  },
  'sst_colaborador',
)

// --------------------------------------------------------------- parâmetros
onRecordCreate(
  'sst_param_normativo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    AUD(
      e.record.id,
      'sst_param_normativo',
      'criar',
      'Parâmetro ' + e.record.getString('item') + ' = ' + e.record.getString('valor'),
      '',
      '',
    )
    e.next()
  },
  'sst_param_normativo',
)

onRecordUpdate(
  'sst_param_normativo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    if (antes.getString('valor') !== e.record.getString('valor')) {
      AUD(
        e.record.id,
        'sst_param_normativo',
        'editar',
        'Parâmetro ' +
          e.record.getString('item') +
          ': ' +
          antes.getString('valor') +
          ' → ' +
          e.record.getString('valor'),
        antes.getString('valor'),
        e.record.getString('valor'),
      )
    }
    e.next()
  },
  'sst_param_normativo',
)

// =====================================================================
// FASE 2 — controle de risco (APR / OS / PT / inspeções de canteiro)
// =====================================================================

// ------------------------------------------------------------ modelo de APR
onRecordCreate(
  'sst_apr_modelo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    AUD(
      e.record.id,
      'sst_apr_modelo',
      'criar',
      'Modelo de APR criado — ' + e.record.getString('servico'),
      '',
      '',
    )
    e.next()
  },
  'sst_apr_modelo',
)

onRecordUpdate(
  'sst_apr_modelo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    AUD(
      e.record.id,
      'sst_apr_modelo',
      'editar',
      'Modelo de APR editado — ' + e.record.getString('servico'),
      '',
      '',
    )
    e.next()
  },
  'sst_apr_modelo',
)

// --------------------------------------- Catálogo SST: item avulso (numeração)
// Item avulso criado pela inspeção de canteiro (FOR-SST-08): quando o código
// não vem da tela, o SERVIDOR atribui o próximo SST-NNN livre (após o maior
// existente — buracos não são preenchidos). À prova de duplo clique: tenta
// até 10x, re-verificando a existência do candidato antes de gravar, e o
// índice único de `codigo` (mig 0026) derruba qualquer corrida que escapar.
onRecordCreate('sst_cat_inspecoes_itens', (e) => {
  const app = e.app
  const rec = e.record
  if (rec.getString('codigo') !== '') {
    e.next()
    return
  }
  let seq = 0
  try {
    const maior = app.findFirstRecordByFilter('sst_cat_inspecoes_itens', "codigo != ''", '-codigo')
    if (maior) {
      const m = String(maior.getString('codigo')).match(/(\d+)$/)
      if (m) seq = parseInt(m[1], 10) || 0
    }
  } catch (_) {}
  for (let i = 0; i < 10; i++) {
    seq++
    const candidato = 'SST-' + String(seq).padStart(3, '0')
    try {
      app.findFirstRecordByFilter('sst_cat_inspecoes_itens', "codigo = '" + candidato + "'")
    } catch (_) {
      rec.set('codigo', candidato)
      break
    }
  }
  if (rec.getString('codigo') === '') {
    throw new BadRequestError('Não foi possível gerar o código SST do item avulso — tente de novo.')
  }
  e.next()
})

// --------------------------------------------------------------------- APR
onRecordCreate(
  'sst_apr',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    if (!e.record.getString('obra')) {
      throw new BadRequestError('APR exige obra vinculada.')
    }
    // Numeração por obra (idempotente: recusa se já veio numerada).
    if (!e.record.getFloat('numero')) {
      const ult = app.findRecordsByFilter('sst_apr', 'obra = {:o}', '-numero', 1, 0, {
        o: e.record.getString('obra'),
      })
      const numero = ult.length ? (ult[0].getFloat('numero') || 0) + 1 : 1
      e.record.set('numero', numero)
      e.record.set('codigo', 'APR-' + String(numero).padStart(4, '0'))
      e.record.set('revisao', e.record.getString('revisao') || 'rev.00')
    }
    if (!e.record.getString('status')) {
      e.record.set('status', 'Pendente')
    }
    if (e.record.getString('status') !== 'Pendente') {
      throw new BadRequestError(
        'APR nasce como Pendente — a aprovação é feita depois, por Segurança E Líder.',
      )
    }
    AUD(
      e.record.id,
      'sst_apr',
      'criar',
      'APR ' + e.record.getString('codigo') + ' criada (' + e.record.getString('tipo') + ')',
      '',
      '',
    )
    e.next()
  },
  'sst_apr',
)

onRecordUpdate(
  'sst_apr',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    const antes = e.record.original()
    const statusAntes = antes.getString('status')
    const statusAgora = e.record.getString('status')

    // APR vencida vira Expirada automaticamente (toque em qualquer update).
    const validaAte = (e.record.getString('valida_ate') || '').slice(0, 10)
    const hoje = new Date().toISOString().slice(0, 10)
    if (statusAgora === 'Aprovada' && validaAte && validaAte < hoje) {
      e.record.set('status', 'Expirada')
      statusAgora = 'Expirada'
    }

    if (statusAntes === 'Aprovada') {
      // Imutável, EXCETO cancelamento com justificativa (ou expiração acima).
      const soCancelamento =
        statusAgora === 'Cancelada' && e.record.getString('cancelamento_justificativa') !== ''
      const soExpirou = statusAgora === 'Expirada' && statusAntes === 'Aprovada'
      if (!soCancelamento && !soExpirou) {
        throw new BadRequestError(
          'APR ' +
            antes.getString('codigo') +
            ' aprovada é imutável — cancele com justificativa e emita nova revisão.',
        )
      }
      if (soCancelamento) {
        e.record.set('cancelada', true)
        AUD(
          e.record.id,
          'sst_apr',
          'cancelar',
          'APR cancelada: ' + e.record.getString('cancelamento_justificativa'),
          'status=Aprovada',
          'status=Cancelada',
        )
      }
      e.next()
      return
    }

    if (statusAgora === 'Aprovada' && statusAntes !== 'Aprovada') {
      if (!e.record.getString('aprovado_por_seg') || !e.record.getString('aprovado_por_lider')) {
        throw new BadRequestError(
          'Aprovação da APR exige assinatura de Segurança E de Líder (campos aprovado_por_seg e aprovado_por_lider).',
        )
      }
      e.record.set('aprovado_em', new Date().toISOString())
      if (!validaAte) {
        throw new BadRequestError('APR aprovada exige validade (campo valida_ate).')
      }
      AUD(
        e.record.id,
        'sst_apr',
        'aprovar',
        'APR ' +
          e.record.getString('codigo') +
          ' aprovada (Seg: ' +
          e.record.getString('aprovado_por_seg') +
          ' / Líder: ' +
          e.record.getString('aprovado_por_lider') +
          '), válida até ' +
          validaAte,
        'status=' + statusAntes,
        'status=Aprovada',
      )
    } else if (statusAgora === 'Recusada' && statusAntes !== 'Recusada') {
      if (!e.record.getString('motivo_recusa')) {
        throw new BadRequestError('Recusar a APR exige motivo.')
      }
      AUD(
        e.record.id,
        'sst_apr',
        'editar',
        'APR ' + e.record.getString('codigo') + ' recusada: ' + e.record.getString('motivo_recusa'),
        'status=' + statusAntes,
        'status=Recusada',
      )
    } else {
      AUD(
        e.record.id,
        'sst_apr',
        'editar',
        'APR ' + e.record.getString('codigo') + ' atualizada',
        '',
        '',
      )
    }
    e.next()
  },
  'sst_apr',
)

// ------------------------------------------------------- OS por função (SST)
onRecordCreate(
  'sst_os_funcao',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    if (!e.record.getString('funcao')) {
      throw new BadRequestError('OS por função exige a função (sst_funcao).')
    }
    // Versionamento: nova OS da função = versão anterior + 1.
    if (!e.record.getFloat('versao')) {
      const ult = app.findRecordsByFilter('sst_os_funcao', 'funcao = {:f}', '-versao', 1, 0, {
        f: e.record.getString('funcao'),
      })
      const versao = ult.length ? (ult[0].getFloat('versao') || 0) + 1 : 1
      e.record.set('versao', versao)
      e.record.set('revisao', 'rev.' + String(versao - 1).padStart(2, '0'))
    }
    AUD(
      e.record.id,
      'sst_os_funcao',
      'criar',
      'OS por função criada (versão ' + e.record.getFloat('versao') + ')',
      '',
      '',
    )
    e.next()
  },
  'sst_os_funcao',
)

onRecordUpdate(
  'sst_os_funcao',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    const antes = e.record.original()
    if (antes.getBool('assinada')) {
      throw new BadRequestError(
        'OS por função assinada é imutável — crie uma NOVA VERSÃO a partir dela.',
      )
    }
    if (e.record.getBool('assinada') && !antes.getBool('assinada')) {
      if (!e.record.getString('assinatura_hash')) {
        throw new BadRequestError('Assinar a OS por função exige assinatura com hash.')
      }
      e.record.set('assinada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_os_funcao',
        'editar',
        'OS por função assinada (hash ' + e.record.getString('assinatura_hash') + ')',
        'assinada=false',
        'assinada=true',
      )
    } else {
      AUD(e.record.id, 'sst_os_funcao', 'editar', 'OS por função atualizada', '', '')
    }
    e.next()
  },
  'sst_os_funcao',
)

// --------------------------------------------------------- OS operacional
onRecordCreate(
  'sst_os_operacional',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    // APR válida (mesma regra da PT).
    const motivoApr = function (aprId) {
      if (!aprId) return 'OS operacional exige APR vinculada.'
      let apr = null
      try {
        apr = app.findRecordById('sst_apr', aprId)
      } catch (_) {
        return 'APR vinculada não encontrada.'
      }
      if (apr.getString('status') !== 'Aprovada') {
        return (
          'APR ' +
          apr.getString('codigo') +
          ' não está aprovada (status: ' +
          apr.getString('status') +
          ').'
        )
      }
      if (apr.getBool('cancelada')) {
        return 'APR ' + apr.getString('codigo') + ' está cancelada.'
      }
      const va = (apr.getString('valida_ate') || '').slice(0, 10)
      const hj = new Date().toISOString().slice(0, 10)
      if (va && va < hj) return 'APR ' + apr.getString('codigo') + ' venceu em ' + va + '.'
      return ''
    }
    // NR-12: última inspeção do equipamento não pode ser Inapto.
    const motivoNr12 = function (aid) {
      if (!aid) return ''
      let ativo = null
      try {
        ativo = app.findRecordById('equip_ativos', aid)
      } catch (_) {
        return ''
      }
      const insps = app.findRecordsByFilter('equip_inspecoes', 'ativo = {:a}', '-data', 1, 0, {
        a: aid,
      })
      if (insps.length && insps[0].getString('resultado') === 'Inapto') {
        return (
          'Equipamento ' +
          (ativo.getString('codigo_caf') || ativo.id) +
          ' com inspeção INAPTO (NR-12) — bloqueado para uso.'
        )
      }
      return ''
    }

    if (!e.record.getString('obra')) {
      throw new BadRequestError('OS operacional exige obra vinculada.')
    }
    const mApr = motivoApr(e.record.getString('apr'))
    if (mApr) throw new BadRequestError(mApr)

    const eqIds = []
    try {
      JSON.parse(e.record.getString('equipamentos') || '[]').forEach((x) => {
        const id = typeof x === 'string' ? x : x && (x.ativo || x.id)
        if (id) eqIds.push(id)
      })
    } catch (_) {}
    for (let i = 0; i < eqIds.length; i++) {
      const mNr = motivoNr12(eqIds[i])
      if (mNr) throw new BadRequestError(mNr)
    }

    if (!e.record.getFloat('numero')) {
      const ult = app.findRecordsByFilter('sst_os_operacional', 'obra = {:o}', '-numero', 1, 0, {
        o: e.record.getString('obra'),
      })
      const numero = ult.length ? (ult[0].getFloat('numero') || 0) + 1 : 1
      e.record.set('numero', numero)
      e.record.set('codigo', 'OS-' + String(numero).padStart(4, '0'))
      e.record.set('revisao', e.record.getString('revisao') || 'rev.00')
    }
    if (!e.record.getString('status')) e.record.set('status', 'Aberta')
    AUD(
      e.record.id,
      'sst_os_operacional',
      'criar',
      'OS ' + e.record.getString('codigo') + ' aberta — ' + e.record.getString('descricao_servico'),
      '',
      '',
    )
    e.next()
  },
  'sst_os_operacional',
)

onRecordUpdate(
  'sst_os_operacional',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoApr = function (aprId) {
      if (!aprId) return 'OS operacional exige APR vinculada.'
      let apr = null
      try {
        apr = app.findRecordById('sst_apr', aprId)
      } catch (_) {
        return 'APR vinculada não encontrada.'
      }
      if (apr.getString('status') !== 'Aprovada') {
        return (
          'APR ' +
          apr.getString('codigo') +
          ' não está aprovada (status: ' +
          apr.getString('status') +
          ').'
        )
      }
      if (apr.getBool('cancelada')) return 'APR ' + apr.getString('codigo') + ' está cancelada.'
      const va = (apr.getString('valida_ate') || '').slice(0, 10)
      const hj = new Date().toISOString().slice(0, 10)
      if (va && va < hj) return 'APR ' + apr.getString('codigo') + ' venceu em ' + va + '.'
      return ''
    }
    const motivoNr12 = function (aid) {
      if (!aid) return ''
      let ativo = null
      try {
        ativo = app.findRecordById('equip_ativos', aid)
      } catch (_) {
        return ''
      }
      const insps = app.findRecordsByFilter('equip_inspecoes', 'ativo = {:a}', '-data', 1, 0, {
        a: aid,
      })
      if (insps.length && insps[0].getString('resultado') === 'Inapto') {
        return (
          'Equipamento ' +
          (ativo.getString('codigo_caf') || ativo.id) +
          ' com inspeção INAPTO (NR-12) — bloqueado para uso.'
        )
      }
      return ''
    }

    const antes = e.record.original()
    const statusAntes = antes.getString('status')
    const statusAgora = e.record.getString('status')
    if (statusAntes === 'Concluída' || statusAntes === 'Cancelada') {
      throw new BadRequestError('OS ' + antes.getString('codigo') + ' encerrada é imutável.')
    }
    if (statusAgora === 'Concluída' && !e.record.getString('assinatura_encerramento')) {
      throw new BadRequestError('Concluir a OS exige assinatura de encerramento.')
    }
    if (statusAgora === 'Suspensa' && !e.record.getString('motivo_suspensao')) {
      throw new BadRequestError('Suspender a OS exige motivo.')
    }
    const mApr = motivoApr(e.record.getString('apr'))
    if (mApr && statusAgora !== 'Cancelada' && statusAgora !== 'Suspensa') {
      throw new BadRequestError(mApr)
    }
    const eqIds = []
    try {
      JSON.parse(e.record.getString('equipamentos') || '[]').forEach((x) => {
        const id = typeof x === 'string' ? x : x && (x.ativo || x.id)
        if (id) eqIds.push(id)
      })
    } catch (_) {}
    if (statusAgora === 'Em execução' || statusAgora === 'Aberta') {
      for (let i = 0; i < eqIds.length; i++) {
        const mNr = motivoNr12(eqIds[i])
        if (mNr) throw new BadRequestError(mNr)
      }
    }
    if (statusAgora === 'Concluída' && statusAntes !== 'Concluída') {
      e.record.set('encerrada_em', new Date().toISOString())
    }
    AUD(
      e.record.id,
      'sst_os_operacional',
      'editar',
      'OS ' + e.record.getString('codigo') + ': status ' + statusAntes + ' → ' + statusAgora,
      'status=' + statusAntes,
      'status=' + statusAgora,
    )
    e.next()
  },
  'sst_os_operacional',
)

// ------------------------------------------------------------------------ PT
onRecordCreate(
  'sst_pt',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoInapto = function (cid, tipo) {
      if (!cid) return ''
      let c = null
      try {
        c = app.findRecordById('sst_colaborador', cid)
      } catch (_) {
        return 'Colaborador não encontrado.'
      }
      const hj = new Date().toISOString().slice(0, 10)
      const aso = (c.getString('aso_validade') || '').slice(0, 10)
      const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
      const motivos = []
      if (!aso) motivos.push('ASO não registrado')
      else if (aso < hj) motivos.push('ASO vencido em ' + aso)
      if (!tre) motivos.push('Treinamento não registrado')
      else if (tre < hj) motivos.push('Treinamento vencido em ' + tre)
      if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
      // Aptidão específica: altura/confinado/eletricidade exigem o treinamento
      // correspondente na função (ou confirmação no campo aptidao_esp).
      const exig = {
        'Altura (NR-35)': 'NR-35',
        'Espaço confinado (NR-33)': 'NR-33',
        'Eletricidade (NR-10)': 'NR-10',
      }[tipo]
      if (exig) {
        let tem = false
        try {
          const f = app.findRecordById('sst_funcao', c.getString('funcao'))
          tem = (f.getString('treinamentos_obrigatorios') || '').indexOf(exig) !== -1
        } catch (_) {}
        if (!tem) motivos.push('Sem aptidão específica (' + exig + ') registrada na função')
      }
      return motivos.length ? c.getString('nome') + ': ' + motivos.join('; ') : ''
    }

    if (!e.record.getString('obra')) {
      throw new BadRequestError('PT exige obra vinculada.')
    }
    // BLOQUEIO DURo: PT sem APR aprovada e válida NÃO existe.
    const aprId = e.record.getString('apr')
    if (!aprId) throw new BadRequestError('PT exige APR vinculada — emita a APR antes da PT.')
    let apr = null
    try {
      apr = app.findRecordById('sst_apr', aprId)
    } catch (_) {
      apr = null
    }
    if (!apr) throw new BadRequestError('APR vinculada não encontrada.')
    if (apr.getString('status') !== 'Aprovada') {
      throw new BadRequestError(
        'PT recusada: a APR ' +
          apr.getString('codigo') +
          ' não está aprovada (status: ' +
          apr.getString('status') +
          ').',
      )
    }
    if (apr.getBool('cancelada')) {
      throw new BadRequestError(
        'PT recusada: a APR ' + apr.getString('codigo') + ' está cancelada.',
      )
    }
    const validaAte = (apr.getString('valida_ate') || '').slice(0, 10)
    const hoje = new Date().toISOString().slice(0, 10)
    if (validaAte && validaAte < hoje) {
      throw new BadRequestError(
        'PT recusada: a APR ' +
          apr.getString('codigo') +
          ' venceu em ' +
          validaAte +
          '. Emita nova revisão.',
      )
    }

    const dataPt = (e.record.getString('data') || '').slice(0, 10)
    if (!dataPt) throw new BadRequestError('PT exige data.')
    if (dataPt < hoje) {
      throw new BadRequestError('PT não pode ser aberta com data passada (' + dataPt + ').')
    }

    // Executantes (json) só APTOS.
    const execIds = []
    try {
      JSON.parse(e.record.getString('executantes') || '[]').forEach((x) => {
        const id = typeof x === 'string' ? x : x && (x.colaborador || x.id)
        if (id) execIds.push(id)
      })
    } catch (_) {}
    for (let i = 0; i < execIds.length; i++) {
      const m = motivoInapto(execIds[i], e.record.getString('tipo'))
      if (m) {
        throw new BadRequestError('Executante recusado — ' + m + '.')
      }
    }

    if (!e.record.getFloat('numero')) {
      const ult = app.findRecordsByFilter('sst_pt', 'obra = {:o}', '-numero', 1, 0, {
        o: e.record.getString('obra'),
      })
      const numero = ult.length ? (ult[0].getFloat('numero') || 0) + 1 : 1
      e.record.set('numero', numero)
      e.record.set('codigo', 'PT-' + String(numero).padStart(4, '0'))
      e.record.set('revisao', e.record.getString('revisao') || 'rev.00')
    }
    if (!e.record.getString('status')) e.record.set('status', 'Aberta')
    AUD(
      e.record.id,
      'sst_pt',
      'criar',
      'PT ' +
        e.record.getString('codigo') +
        ' (' +
        e.record.getString('tipo') +
        ') aberta — APR ' +
        apr.getString('codigo'),
      '',
      '',
    )
    e.next()
  },
  'sst_pt',
)

onRecordUpdate(
  'sst_pt',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const motivoInapto = function (cid, tipo) {
      if (!cid) return ''
      let c = null
      try {
        c = app.findRecordById('sst_colaborador', cid)
      } catch (_) {
        return 'Colaborador não encontrado.'
      }
      const hj = new Date().toISOString().slice(0, 10)
      const aso = (c.getString('aso_validade') || '').slice(0, 10)
      const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
      const motivos = []
      if (!aso) motivos.push('ASO não registrado')
      else if (aso < hj) motivos.push('ASO vencido em ' + aso)
      if (!tre) motivos.push('Treinamento não registrado')
      else if (tre < hj) motivos.push('Treinamento vencido em ' + tre)
      if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
      const exig = {
        'Altura (NR-35)': 'NR-35',
        'Espaço confinado (NR-33)': 'NR-33',
        'Eletricidade (NR-10)': 'NR-10',
      }[tipo]
      if (exig) {
        let tem = false
        try {
          const f = app.findRecordById('sst_funcao', c.getString('funcao'))
          tem = (f.getString('treinamentos_obrigatorios') || '').indexOf(exig) !== -1
        } catch (_) {}
        if (!tem) motivos.push('Sem aptidão específica (' + exig + ') registrada na função')
      }
      return motivos.length ? c.getString('nome') + ': ' + motivos.join('; ') : ''
    }

    const antes = e.record.original()
    const statusAntes = antes.getString('status')
    const statusAgora = e.record.getString('status')
    const hoje = new Date().toISOString().slice(0, 10)

    // PT encerrada/expirada/cancelada é imutável.
    if (statusAntes === 'Fechada' || statusAntes === 'Expirada' || statusAntes === 'Cancelada') {
      throw new BadRequestError(
        'PT ' + antes.getString('codigo') + ' está ' + statusAntes + ' — imutável. Emita nova PT.',
      )
    }

    // Fechamento exige motivo (e irregularidades quando o motivo for delas).
    if (statusAgora === 'Fechada' || statusAgora === 'Cancelada') {
      if (!e.record.getString('fechamento_motivo')) {
        throw new BadRequestError('Fechar/cancelar a PT exige motivo de fechamento.')
      }
      if (
        e.record.getString('fechamento_motivo') === 'Irregularidades' &&
        !e.record.getString('fechamento_irregularidades')
      ) {
        throw new BadRequestError('Fechamento por irregularidades exige descrição.')
      }
      if (!e.record.getString('fechamento_responsavel')) {
        throw new BadRequestError('Fechamento exige responsável.')
      }
      e.record.set('fechada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_pt',
        'editar',
        'PT ' +
          e.record.getString('codigo') +
          ' ' +
          (statusAgora === 'Fechada' ? 'fechada' : 'cancelada') +
          ' (' +
          e.record.getString('fechamento_motivo') +
          ')',
        'status=' + statusAntes,
        'status=' + statusAgora,
      )
      e.next()
      return
    }

    // Expiração no fim do período: PT aberta com data no passado vira Expirada.
    const dataPt = (e.record.getString('data') || '').slice(0, 10)
    if (statusAgora === 'Aberta' && dataPt && dataPt < hoje) {
      e.record.set('status', 'Expirada')
      e.record.set('fechamento_motivo', 'Expiração')
      e.record.set('fechada_em', new Date().toISOString())
      AUD(
        e.record.id,
        'sst_pt',
        'editar',
        'PT ' + e.record.getString('codigo') + ' EXPIRADA (fim do período ' + dataPt + ')',
        'status=Aberta',
        'status=Expirada',
      )
      e.next()
      return
    }

    // Continua aberta: executantes do json continuam precisando ser aptos.
    const execIds = []
    try {
      JSON.parse(e.record.getString('executantes') || '[]').forEach((x) => {
        const id = typeof x === 'string' ? x : x && (x.colaborador || x.id)
        if (id) execIds.push(id)
      })
    } catch (_) {}
    for (let i = 0; i < execIds.length; i++) {
      const m = motivoInapto(execIds[i], e.record.getString('tipo'))
      if (m) throw new BadRequestError('Executante recusado — ' + m + '.')
    }
    AUD(
      e.record.id,
      'sst_pt',
      'editar',
      'PT ' + e.record.getString('codigo') + ' atualizada',
      '',
      '',
    )
    e.next()
  },
  'sst_pt',
)

// -------------------------------------------------------- executantes da PT
onRecordCreate(
  'sst_pt_executante',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }

    let pt = null
    try {
      pt = app.findRecordById('sst_pt', e.record.getString('pt'))
    } catch (_) {
      pt = null
    }
    if (!pt) throw new BadRequestError('PT do executante não encontrada.')
    if (pt.getString('status') !== 'Aberta') {
      throw new BadRequestError(
        'PT ' +
          pt.getString('codigo') +
          ' não está aberta (status: ' +
          pt.getString('status') +
          ').',
      )
    }
    const tipo = pt.getString('tipo')
    let c = null
    try {
      c = app.findRecordById('sst_colaborador', e.record.getString('colaborador'))
    } catch (_) {
      c = null
    }
    if (!c) throw new BadRequestError('Colaborador não encontrado.')

    const hj = new Date().toISOString().slice(0, 10)
    const aso = (c.getString('aso_validade') || '').slice(0, 10)
    const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
    const motivos = []
    if (!aso) motivos.push('ASO não registrado')
    else if (aso < hj) motivos.push('ASO vencido em ' + aso)
    if (!tre) motivos.push('Treinamento não registrado')
    else if (tre < hj) motivos.push('Treinamento vencido em ' + tre)
    if (!c.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
    const exig = {
      'Altura (NR-35)': 'NR-35',
      'Espaço confinado (NR-33)': 'NR-33',
      'Eletricidade (NR-10)': 'NR-10',
    }[tipo]
    if (exig) {
      let tem = false
      try {
        const f = app.findRecordById('sst_funcao', c.getString('funcao'))
        tem = (f.getString('treinamentos_obrigatorios') || '').indexOf(exig) !== -1
      } catch (_) {}
      const confirmou = (e.record.getString('aptidao_esp') || '').indexOf(exig) !== -1
      if (!tem && !confirmou) {
        motivos.push(
          'Sem aptidão específica (' +
            exig +
            ') — confirme o treinamento no campo "aptidão específica"',
        )
      }
    }
    if (motivos.length) {
      throw new BadRequestError(
        c.getString('nome') + ' está INAPTO para a PT: ' + motivos.join('; ') + '.',
      )
    }
    AUD(
      e.record.id,
      'sst_pt_executante',
      'criar',
      c.getString('nome') + ' incluído como executante da ' + pt.getString('codigo'),
      '',
      '',
    )
    e.next()
  },
  'sst_pt_executante',
)

onRecordUpdate(
  'sst_pt_executante',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    const antes = e.record.original()
    if (antes.getString('colaborador') !== e.record.getString('colaborador')) {
      throw new BadRequestError(
        'Executante da PT é imutável — remova-o e inclua o colaborador correto.',
      )
    }
    AUD(e.record.id, 'sst_pt_executante', 'editar', 'Executante da PT atualizado', '', '')
    e.next()
  },
  'sst_pt_executante',
)

// ------------------------------------------------------ inspeção de canteiro
onRecordCreate(
  'sst_inspecao_canteiro',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    if (!e.record.getString('obra')) {
      throw new BadRequestError('Inspeção de canteiro exige obra vinculada.')
    }
    // Não conformidade exige prazo e responsável (verificação de eficácia depois).
    let nc = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((it) => {
        if (it && it.conforme === false) {
          nc++
          if (!it.prazo || !it.responsavel) {
            throw new BadRequestError(
              'Não conformidade "' + (it.descricao || '') + '" exige prazo e responsável.',
            )
          }
        }
      })
    } catch (err) {
      if (err instanceof BadRequestError) throw err
    }
    if (nc > 0) e.record.set('conforme', false)
    AUD(
      e.record.id,
      'sst_inspecao_canteiro',
      'criar',
      'Inspeção de canteiro (' + e.record.getString('area') + ') — ' + nc + ' não conformidade(s)',
      '',
      '',
    )
    e.next()
  },
  'sst_inspecao_canteiro',
)

onRecordUpdate(
  'sst_inspecao_canteiro',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const AUD = function (registroId, colecao, acao, oQue, va, vn) {
      try {
        const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
        r.set('colecao', colecao)
        r.set('registro_id', registroId)
        r.set('acao', acao)
        r.set('quem', usuario || 'sistema')
        r.set('o_que', (oQue || '').toString().slice(0, 1000))
        r.set('valor_anterior', (va || '').toString().slice(0, 2000))
        r.set('valor_novo', (vn || '').toString().slice(0, 2000))
        app.save(r)
      } catch (_) {}
    }
    let verif = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((it) => {
        if (it && it.conforme === false && it.verificado_em) verif++
      })
    } catch (_) {}
    AUD(
      e.record.id,
      'sst_inspecao_canteiro',
      'editar',
      'Inspeção de canteiro atualizada — ' + verif + ' NC(s) com eficácia verificada',
      '',
      '',
    )
    e.next()
  },
  'sst_inspecao_canteiro',
)
