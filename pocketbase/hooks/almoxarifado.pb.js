// Hook de servidor do módulo ALMOXARIFADO (alm_*).
// Fonte da verdade do estoque: nenhum cliente escreve estoque_atual direto.
//  - alm_entrada create: status Pendente/Reprovado não mexe no estoque; a
//    transição para Aprovado (create ou update) SOMA. Reprovado registra
//    ocorrência textual obrigatória.
//  - alm_saida create: valida estoque e SUBTRAI (se rejeitou, throw 400).
//  - atender requisição (itens com quantidade_atendida) gera as saídas
//    correspondentes via transição de status para Atendida/Parcial.
//  - trilha de auditoria em alm_historico; idempotente (checa trilha antes).
//
// Padrão goja do projeto (qualidade.pb.js): sem imports ESM, APIs PB v1.

function almNomeUsuario(e) {
  try {
    return e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
  } catch (_) {
    return 'sistema'
  }
}

function almAuditar(app, alvoTipo, alvoId, usuario, detalhe) {
  try {
    // idempotência: não grava o mesmo detalhe duas vezes para o mesmo alvo
    const duplicado = app.findRecordsByFilter(
      'alm_historico',
      'alvo_id = {:id} && detalhe = {:d}',
      '',
      1,
      0,
      {
        id: alvoId,
        d: detalhe,
      },
    ).length
    if (duplicado > 0) return
    const hist = new Record(app.findCollectionByNameOrId('alm_historico'))
    hist.set('alvo_tipo', alvoTipo)
    hist.set('alvo_id', alvoId)
    hist.set('usuario', usuario)
    hist.set('detalhe', detalhe)
    app.save(hist)
  } catch (err) {
    console.log('[almoxarifado] falha de auditoria: ' + err)
  }
}

function almMaterial(app, id) {
  return app.findRecordById('alm_material', id)
}

function almSaidaJaContabilizada(app, saidaId) {
  return (
    app.findRecordsByFilter(
      'alm_historico',
      "alvo_tipo = 'Saída' && alvo_id = {:id} && detalhe ~ 'baixou'",
      '',
      1,
      0,
      { id: saidaId },
    ).length > 0
  )
}

function almBaixarEstoque(app, materialId, qtd, saidaId, usuario) {
  const mat = almMaterial(app, materialId)
  const atual = mat.getFloat('estoque_atual') || 0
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
  almAuditar(
    app,
    'Material',
    mat.getId(),
    usuario,
    'Saída ' + saidaId + ' baixou ' + qtd + ' (restou ' + mat.getFloat('estoque_atual') + ')',
  )
}

function almEntradaAprovadaSomar(app, entrada, usuario, via) {
  const mat = almMaterial(app, entrada.getString('material'))
  const qtd = entrada.getFloat('quantidade') || 0
  const detalhe = 'Entrada ' + entrada.getId() + ' (' + via + ') somou ' + qtd
  const jaTem =
    app.findRecordsByFilter(
      'alm_historico',
      "alvo_tipo = 'Material' && alvo_id = {:id} && detalhe = {:d}",
      '',
      1,
      0,
      { id: mat.getId(), d: detalhe },
    ).length > 0
  if (jaTem) return
  mat.set('estoque_atual', (mat.getFloat('estoque_atual') || 0) + qtd)
  app.save(mat)
  almAuditar(app, 'Material', mat.getId(), usuario, detalhe)
}

// ---------------------------------------------------------------- entrada
onRecordCreate(
  'alm_entrada',
  (e) => {
    const app = e.app
    const usuario = almNomeUsuario(e)
    const status = e.record.getString('status_inspecao') || 'Pendente'
    if (status === 'Aprovado')
      almEntradaAprovadaSomar(app, e.record, usuario, 'aprovada no recebimento')
    if (status === 'Reprovado' && !e.record.getString('ocorrencia')) {
      throw new BadRequestError('Reprovado exige a ocorrência (descreva o problema do lote).')
    }
    almAuditar(
      app,
      'Entrada',
      e.record.getId(),
      usuario,
      'Recebimento registrado — inspeção ' +
        status +
        ' — ' +
        e.record.getFloat('quantidade') +
        ' un.',
    )
    e.next()
  },
  'alm_entrada',
)

onRecordUpdate(
  'alm_entrada',
  (e) => {
    const app = e.app
    const usuario = almNomeUsuario(e)
    const antes = e.record.original()
    const de = antes.getString('status_inspecao')
    const para = e.record.getString('status_inspecao')
    if (de !== para) {
      if (de === 'Aprovado' && para !== 'Aprovado') {
        throw new BadRequestError(
          'Entrada já aprovada soma estoque — estorne manualmente em nova entrada.',
        )
      }
      if (para === 'Aprovado')
        almEntradaAprovadaSomar(app, e.record, usuario, 'aprovada na inspeção')
      if (para === 'Reprovado') {
        if (!e.record.getString('ocorrencia')) {
          throw new BadRequestError('Reprovado exige a ocorrência (descreva o problema do lote).')
        }
        almAuditar(
          app,
          'Entrada',
          e.record.getId(),
          usuario,
          'Reprovada na inspeção — NÃO soma estoque — ' + e.record.getString('ocorrencia'),
        )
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
    const usuario = almNomeUsuario(e)
    if (almSaidaJaContabilizada(app, e.record.getId())) {
      e.next()
      return
    }
    almBaixarEstoque(
      app,
      e.record.getString('material'),
      e.record.getFloat('quantidade') || 0,
      e.record.getId(),
      usuario,
    )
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
    const usuario = almNomeUsuario(e)
    const saida = e.record
    if (!almSaidaJaContabilizada(app, saida.getId())) {
      e.next()
      return
    }
    const mat = almMaterial(app, saida.getString('material'))
    mat.set(
      'estoque_atual',
      (mat.getFloat('estoque_atual') || 0) + (saida.getFloat('quantidade') || 0),
    )
    app.save(mat)
    almAuditar(
      app,
      'Material',
      mat.getId(),
      usuario,
      'Saída ' + saida.getId() + ' excluída — devolve ' + saida.getFloat('quantidade'),
    )
    e.next()
  },
  'alm_saida',
)

// ---------------------------------------------------------------- requisição
function almAtenderItens(app, req, usuario) {
  const itens = JSON.parse(req.getString('itens') || '[]')
  const colSaida = app.findCollectionByNameOrId('alm_saida')
  let atendeuTotal = true
  for (const item of itens) {
    const pedido = item.quantidade || 0
    const atd = item.quantidade_atendida || 0
    if (atd <= 0) {
      atendeuTotal = false
      continue
    }
    if (atd > pedido) {
      throw new BadRequestError('Item: atendido maior que o pedido (' + atd + ' > ' + pedido + ').')
    }
    if (atd < pedido) atendeuTotal = false
    if (almSaidaJaContabilizada(app, req.getId() + '-' + item.material)) continue
    const saida = new Record(colSaida)
    saida.set('material', item.material)
    saida.set('obra', req.getString('obra'))
    saida.set('requisicao', req.getId())
    saida.set('quantidade', atd)
    saida.set('data', new Date().toISOString())
    saida.set('entregue_para', req.getString('solicitante'))
    saida.set('observacao', 'Atendimento da requisição')
    saida.set('criado_por', usuario)
    app.save(saida) // passa pelo onCreate de saída: valida estoque e subtrai
    almAuditar(
      app,
      'Saída',
      req.getId() + '-' + item.material,
      usuario,
      'baixou ' + atd + ' (requisição)',
    )
  }
  req.set('status', atendeuTotal ? 'Atendida' : 'Parcial')
  req.set('atendida_em', new Date().toISOString())
}

onRecordUpdate(
  'alm_requisicao',
  (e) => {
    const app = e.app
    const usuario = almNomeUsuario(e)
    const antes = e.record.original()
    const de = antes.getString('status')
    const para = e.record.getString('status')
    if (de !== 'Pendente' && de !== 'Parcial') {
      throw new BadRequestError('Requisição em status ' + de + ' não pode ser alterada.')
    }
    if (para === 'Atendida' || para === 'Parcial') {
      if (!e.record.getString('itens')) throw new BadRequestError('Requisição sem itens.')
      almAtenderItens(app, e.record, usuario)
      almAuditar(
        app,
        'Requisição',
        e.record.getId(),
        usuario,
        'atendida (' + e.record.getString('status') + ') — saídas geradas',
      )
    } else if (para === 'Recusada') {
      almAuditar(app, 'Requisição', e.record.getId(), usuario, 'recusada')
    }
    e.next()
  },
  'alm_requisicao',
)

// ---------------------------------------------------------------- material
onRecordCreate(
  'alm_material',
  (e) => {
    almAuditar(
      e.app,
      'Material',
      e.record.getId(),
      almNomeUsuario(e),
      'Material cadastrado — ' +
        e.record.getString('descricao') +
        ' (estoque inicial ' +
        (e.record.getFloat('estoque_atual') || 0) +
        ')',
    )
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
      almAuditar(
        e.app,
        'Material',
        e.record.getId(),
        almNomeUsuario(e),
        'Material alterado (' +
          (dMin
            ? 'estoque_minimo ' +
              antes.getFloat('estoque_minimo') +
              '→' +
              e.record.getFloat('estoque_minimo')
            : 'dados') +
          ')',
      )
    }
    e.next()
  },
  'alm_material',
)
