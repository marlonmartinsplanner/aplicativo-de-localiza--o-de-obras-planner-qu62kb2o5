// Hook de servidor do módulo ALMOXARIFADO (alm_*).
// Fonte da verdade do estoque: nenhum cliente escreve estoque_atual direto.
//  - alm_entrada create: status Pendente/Reprovado não mexe no estoque; a
//    transição para Aprovado (create ou update) SOMA. Reprovado registra
//    ocorrência textual obrigatória.
//  - alm_saida create: valida estoque e SUBTRAI (se rejeitou, throw 400);
//    update bloqueado; delete devolve o saldo ao estoque.
//  - atender requisição (itens com quantidade_atendida) gera as saídas
//    correspondentes via transição de status para Atendida/Parcial.
//  - trilha de auditoria em alm_historico; idempotente (checa a trilha antes).
//
// Runtime goja do PocketBase: callbacks rodam em pool próprio — TODA a lógica
// fica inline dentro de cada callback (sem funções/const de topo).

onRecordCreate(
  'alm_entrada',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const status = e.record.getString('status_inspecao') || 'Pendente'
    if (status === 'Reprovado' && !e.record.getString('ocorrencia')) {
      throw new BadRequestError('Reprovado exige a ocorrência (descreva o problema do lote).')
    }

    // Aprovada no recebimento: soma estoque (idempotente pela trilha).
    if (status === 'Aprovado') {
      const mat = app.findRecordById('alm_material', e.record.getString('material'))
      const qtd = e.record.getFloat('quantidade') || 0
      const detalhe = 'Entrada ' + e.record.id + ' (aprovada no recebimento) somou ' + qtd
      const jaTem = app.findRecordsByFilter(
        'alm_historico',
        "alvo_tipo = 'Material' && alvo_id = {:id} && detalhe = {:d}",
        '',
        1,
        0,
        { id: mat.id, d: detalhe },
      ).length
      if (!jaTem) {
        mat.set('estoque_atual', (mat.getFloat('estoque_atual') || 0) + qtd)
        app.save(mat)
        try {
          const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
          hist.set('alvo_tipo', 'Material')
          hist.set('alvo_id', mat.id)
          hist.set('usuario', usuario)
          hist.set('detalhe', detalhe)
          app.save(hist)
        } catch (err) {
          console.log('[almoxarifado] falha de auditoria: ' + err)
        }
      }
    }

    try {
      const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
      hist.set('alvo_tipo', 'Entrada')
      hist.set('alvo_id', e.record.id)
      hist.set('usuario', usuario)
      hist.set(
        'detalhe',
        'Recebimento registrado — inspeção ' +
          status +
          ' — ' +
          e.record.getFloat('quantidade') +
          ' un.',
      )
      app.save(hist)
    } catch (err) {
      console.log('[almoxarifado] falha de auditoria: ' + err)
    }
    e.next()
  },
  'alm_entrada',
)

onRecordUpdate(
  'alm_entrada',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const antes = e.record.original()
    const de = antes.getString('status_inspecao')
    const para = e.record.getString('status_inspecao')
    if (de !== para) {
      if (de === 'Aprovado' && para !== 'Aprovado') {
        throw new BadRequestError(
          'Entrada já aprovada soma estoque — estorne manualmente em nova entrada.',
        )
      }
      if (para === 'Aprovado') {
        const mat = app.findRecordById('alm_material', e.record.getString('material'))
        const qtd = e.record.getFloat('quantidade') || 0
        const detalhe = 'Entrada ' + e.record.id + ' (aprovada na inspeção) somou ' + qtd
        const jaTem = app.findRecordsByFilter(
          'alm_historico',
          "alvo_tipo = 'Material' && alvo_id = {:id} && detalhe = {:d}",
          '',
          1,
          0,
          { id: mat.id, d: detalhe },
        ).length
        if (!jaTem) {
          mat.set('estoque_atual', (mat.getFloat('estoque_atual') || 0) + qtd)
          app.save(mat)
          try {
            const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
            hist.set('alvo_tipo', 'Material')
            hist.set('alvo_id', mat.id)
            hist.set('usuario', usuario)
            hist.set('detalhe', detalhe)
            app.save(hist)
          } catch (err) {
            console.log('[almoxarifado] falha de auditoria: ' + err)
          }
        }
      }
      if (para === 'Reprovado') {
        if (!e.record.getString('ocorrencia')) {
          throw new BadRequestError('Reprovado exige a ocorrência (descreva o problema do lote).')
        }
        try {
          const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
          hist.set('alvo_tipo', 'Entrada')
          hist.set('alvo_id', e.record.id)
          hist.set('usuario', usuario)
          hist.set(
            'detalhe',
            'Reprovada na inspeção — NÃO soma estoque — ' + e.record.getString('ocorrencia'),
          )
          app.save(hist)
        } catch (err) {
          console.log('[almoxarifado] falha de auditoria: ' + err)
        }
      }
      e.record.set('inspecionado_por', usuario)
      e.record.set('inspecionado_em', new Date().toISOString())
    }
    e.next()
  },
  'alm_entrada',
)

// ---------------------------------------------------------------- saída
onRecordCreate(
  'alm_saida',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const saidaId = e.record.id
    // Idempotência: a trilha "Saída <id> baixou ..." marca esta saída como já processada.
    const jaProcessou =
      app.findRecordsByFilter(
        'alm_historico',
        "alvo_tipo = 'Material' && detalhe ~ {:s}",
        '',
        1,
        0,
        { s: 'Saída ' + saidaId + ' baixou' },
      ).length > 0
    if (jaProcessou) {
      e.next()
      return
    }
    const mat = app.findRecordById('alm_material', e.record.getString('material'))
    const atual = mat.getFloat('estoque_atual') || 0
    const qtd = e.record.getFloat('quantidade') || 0
    if (qtd > atual + 0.0001) {
      throw new BadRequestError(
        'Estoque insuficiente: ' +
          mat.getString('descricao') +
          ' tem ' +
          atual +
          ' em estoque (pedido ' +
          qtd +
          ').',
      )
    }
    mat.set('estoque_atual', Math.max(0, atual - qtd))
    app.save(mat)
    try {
      const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
      hist.set('alvo_tipo', 'Material')
      hist.set('alvo_id', mat.id)
      hist.set('usuario', usuario)
      hist.set('detalhe', 'Saída ' + saidaId + ' baixou ' + qtd + ' (restou ' + (atual - qtd) + ')')
      app.save(hist)
    } catch (err) {
      console.log('[almoxarifado] falha de auditoria: ' + err)
    }
    e.next()
  },
  'alm_saida',
)

onRecordUpdate(
  'alm_saida',
  (e) => {
    throw new BadRequestError('Saída não pode ser editada — estorne com nova entrada.')
  },
  'alm_saida',
)

onRecordDelete(
  'alm_saida',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const saida = e.record
    // Só devolve se esta saída realmente baixou estoque (trilha "Saída <id> baixou").
    const baixou =
      app.findRecordsByFilter(
        'alm_historico',
        "alvo_tipo = 'Material' && detalhe ~ {:s}",
        '',
        1,
        0,
        { s: 'Saída ' + saida.id + ' baixou' },
      ).length > 0
    if (!baixou) {
      e.next()
      return
    }
    const mat = app.findRecordById('alm_material', saida.getString('material'))
    mat.set(
      'estoque_atual',
      (mat.getFloat('estoque_atual') || 0) + (saida.getFloat('quantidade') || 0),
    )
    app.save(mat)
    try {
      const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
      hist.set('alvo_tipo', 'Material')
      hist.set('alvo_id', mat.id)
      hist.set('usuario', usuario)
      hist.set(
        'detalhe',
        'Saída ' + saida.id + ' excluída — devolve ' + saida.getFloat('quantidade'),
      )
      app.save(hist)
    } catch (err) {
      console.log('[almoxarifado] falha de auditoria: ' + err)
    }
    e.next()
  },
  'alm_saida',
)

// ---------------------------------------------------------------- requisição
onRecordUpdate(
  'alm_requisicao',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const antes = e.record.original()
    const de = antes.getString('status')
    const para = e.record.getString('status')
    if (de !== 'Pendente' && de !== 'Parcial') {
      throw new BadRequestError('Requisição em status ' + de + ' não pode ser alterada.')
    }
    if (para === 'Atendida' || para === 'Parcial') {
      if (!e.record.getString('itens')) throw new BadRequestError('Requisição sem itens.')
      let itens = []
      try {
        itens = JSON.parse(e.record.getString('itens')) || []
      } catch (_) {
        itens = []
      }
      if (!Array.isArray(itens) || itens.length === 0) {
        throw new BadRequestError('Requisição sem itens.')
      }
      let atendeuTotal = true
      for (const item of itens) {
        const pedido = item.quantidade || 0
        const atd = item.quantidade_atendida || 0
        if (atd <= 0) {
          atendeuTotal = false
          continue
        }
        if (atd > pedido) {
          throw new BadRequestError(
            'Item: atendido maior que o pedido (' + atd + ' > ' + pedido + ').',
          )
        }
        if (atd < pedido) atendeuTotal = false
        // Idempotência por item: trilha "Saída <req>-<material> baixou ... (requisição)".
        const chaveItem = e.record.id + '-' + item.material
        const jaAtendeu =
          app.findRecordsByFilter(
            'alm_historico',
            "alvo_tipo = 'Saída' && alvo_id = {:id} && detalhe ~ 'baixou'",
            '',
            1,
            0,
            { id: chaveItem },
          ).length > 0
        if (jaAtendeu) continue
        // Salvar a saída passa pelo onCreate de alm_saida: valida estoque e subtrai.
        const saida = new Record(app.findCollectionByNameOrId('alm_saida'))
        saida.set('material', item.material)
        saida.set('obra', e.record.getString('obra'))
        saida.set('requisicao', e.record.id)
        saida.set('quantidade', atd)
        saida.set('data', new Date().toISOString())
        saida.set('entregue_para', e.record.getString('solicitante'))
        saida.set('observacao', 'Atendimento da requisição')
        saida.set('criado_por', usuario)
        app.save(saida)
        try {
          const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
          hist.set('alvo_tipo', 'Saída')
          hist.set('alvo_id', chaveItem)
          hist.set('usuario', usuario)
          hist.set('detalhe', 'baixou ' + atd + ' (requisição)')
          app.save(hist)
        } catch (err) {
          console.log('[almoxarifado] falha de auditoria: ' + err)
        }
      }
      e.record.set('status', atendeuTotal ? 'Atendida' : 'Parcial')
      e.record.set('atendida_em', new Date().toISOString())
      try {
        const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
        hist.set('alvo_tipo', 'Requisição')
        hist.set('alvo_id', e.record.id)
        hist.set('usuario', usuario)
        hist.set('detalhe', 'atendida (' + e.record.getString('status') + ') — saídas geradas')
        app.save(hist)
      } catch (err) {
        console.log('[almoxarifado] falha de auditoria: ' + err)
      }
    } else if (para === 'Recusada') {
      try {
        const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
        hist.set('alvo_tipo', 'Requisição')
        hist.set('alvo_id', e.record.id)
        hist.set('usuario', usuario)
        hist.set('detalhe', 'recusada')
        app.save(hist)
      } catch (err) {
        console.log('[almoxarifado] falha de auditoria: ' + err)
      }
    }
    e.next()
  },
  'alm_requisicao',
)

// ---------------------------------------------------------------- material
onRecordCreate(
  'alm_material',
  (e) => {
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    try {
      const hist = new Record(e.app.findCollectionByNameOrId('alm_historico'))
      hist.set('alvo_tipo', 'Material')
      hist.set('alvo_id', e.record.id)
      hist.set('usuario', usuario)
      hist.set(
        'detalhe',
        'Material cadastrado — ' +
          e.record.getString('descricao') +
          ' (estoque inicial ' +
          (e.record.getFloat('estoque_atual') || 0) +
          ')',
      )
      e.app.save(hist)
    } catch (err) {
      console.log('[almoxarifado] falha de auditoria: ' + err)
    }
    e.next()
  },
  'alm_material',
)

onRecordUpdate(
  'alm_material',
  (e) => {
    const antes = e.record.original()
    const dMin =
      (antes.getFloat('estoque_minimo') || 0) !== (e.record.getFloat('estoque_minimo') || 0)
    const dDesc = antes.getString('descricao') !== e.record.getString('descricao')
    if (dMin || dDesc) {
      let usuario = 'sistema'
      try {
        usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
      } catch (_) {}
      try {
        const hist = new Record(e.app.findCollectionByNameOrId('alm_historico'))
        hist.set('alvo_tipo', 'Material')
        hist.set('alvo_id', e.record.id)
        hist.set('usuario', usuario)
        hist.set(
          'detalhe',
          'Material alterado (' +
            (dMin
              ? 'estoque_minimo ' +
                antes.getFloat('estoque_minimo') +
                '→' +
                e.record.getFloat('estoque_minimo')
              : 'dados') +
            ')',
        )
        e.app.save(hist)
      } catch (err) {
        console.log('[almoxarifado] falha de auditoria: ' + err)
      }
    }
    e.next()
  },
  'alm_material',
)
