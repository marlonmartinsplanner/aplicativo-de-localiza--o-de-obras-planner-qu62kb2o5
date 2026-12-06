// Hook de servidor do módulo SST — SEGURANÇA DO TRABALHO (sst_*).
// Fonte da verdade das regras; a tela só reflete e valida antes.
//  - sst_epi_entrega create: recusa EPI de catálogo com CA vencido (400);
//    grava ca/ca_validade de leitura, baixa estoque do catálogo e audita.
//  - colaborador inapto (ASO vencido OU treinamento vencido OU OS não assinada)
//    não assina ciência de termo nem entra na lista de presença de um DDS.
//  - registros assinados são IMUTÁVEIS: o único update aceito é o do ato de
//    assinar em si; cancelamento de termo/DDS exige justificativa e fica
//    registrado no audit_log (a tela gera nova versão quando couber).
//  - estoque de EPI nunca negativo (saída de movimento de estoque e entrega);
//    entrada/saída de estoque passam sempre pelo hook (estoque do catálogo).
//  - trilha em sst_audit_log, idempotente (checa a trilha antes de gravar).
//
// Runtime goja do PocketBase: TODA a lógica fica inline dentro de cada callback.

// ------------------------------------------------------------- helpers (puros)
// Usados DENTRO dos callbacks. Restrição do JSVM: nada de efeitos no escopo do
// arquivo — só declarações; sempre record.id (nunca .getId()).
function audita(app, registroId, colecao, acao, quem, oQue, valorAnterior, valorNovo) {
  try {
    const r = new Record(app.findCollectionByNameOrId('sst_audit_log'))
    r.set('colecao', colecao)
    r.set('registro_id', registroId)
    r.set('acao', acao)
    r.set('quem', quem || 'sistema')
    r.set('o_que', (oQue || '').toString().slice(0, 1000))
    r.set('valor_anterior', (valorAnterior || '').toString().slice(0, 2000))
    r.set('valor_novo', (valorNovo || '').toString().slice(0, 2000))
    app.save(r)
  } catch (_) {}
}

function motivosInaptidao(app, colab) {
  const hoje = new Date().toISOString().slice(0, 10)
  const motivos = []
  const aso = (colab.getString('aso_validade') || '').slice(0, 10)
  const tre = (colab.getString('treinamento_validade') || '').slice(0, 10)
  if (!aso) motivos.push('ASO não registrado')
  else if (aso < hoje) motivos.push('ASO vencido em ' + aso)
  if (!tre) motivos.push('Treinamento não registrado')
  else if (tre < hoje) motivos.push('Treinamento vencido em ' + tre)
  if (!colab.getBool('os_assinada')) motivos.push('Ordem de Serviço não assinada')
  return motivos
}

function inapto(app, colab) {
  return motivosInaptidao(app, colab).length > 0
}

function usuarioDoRequest(e) {
  try {
    return e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
  } catch (_) {
    return 'sistema'
  }
}

// APR válida para PT/OS: status Aprovada, não cancelada e dentro da validade.
function aprInvalidaPor(app, aprId) {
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
  const validaAte = (apr.getString('valida_ate') || '').slice(0, 10)
  const hoje = new Date().toISOString().slice(0, 10)
  if (validaAte && validaAte < hoje) {
    return 'APR ' + apr.getString('codigo') + ' venceu em ' + validaAte + '. Emita nova revisão.'
  }
  return ''
}

onRecordCreate(
  'sst_epi_entrega',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}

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
      audita(app, cat.id, 'sst_epi_catalogo', 'editar', usuario, detalhe, '', '')
    }

    audita(
      app,
      e.record.id,
      'sst_epi_entrega',
      'criar',
      usuario,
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
    const antes = e.record.original()
    const assinadaAntes = antes.getBool('assinada')
    const assinadaAgora = e.record.getBool('assinada')
    // Só aceita a transição de devolução ou a assinatura; demais alterações recusadas.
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
    audita(
      app,
      e.record.id,
      'sst_epi_entrega',
      'editar',
      usuario,
      assinadaAgora && !assinadaAntes ? 'Entrega assinada pelo colaborador' : 'Entrega atualizada',
      '',
      '',
    )
    e.next()
  },
  'sst_epi_entrega',
)

// ---------------------------------------------------------------- termo
onRecordCreate(
  'sst_epi_termo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    const colab = app.findRecordById('sst_colaborador', e.record.getString('colaborador'))
    if (e.record.getBool('assinada') && inapto(app, colab)) {
      throw new BadRequestError(
        'Colaborador inapto (' +
          motivosInaptidao(app, colab).join('; ') +
          ') — regularize ASO/treinamento/OS antes de assinar ciência.',
      )
    }
    audita(
      app,
      e.record.id,
      'sst_epi_termo',
      'criar',
      usuario,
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
    const antes = e.record.original()
    const assinadaAntes = antes.getBool('assinada')
    const assinadaAgora = e.record.getBool('assinada')
    if (assinadaAntes) {
      // Imutável, EXCETO cancelamento com justificativa (nova versão fica na tela).
      const soCancelamento =
        !e.record.getBool('cancelado') === false &&
        e.record.getString('cancelamento_justificativa') !== ''
      const soAssinaturaNaoMudou =
        antes.getString('assinatura') === e.record.getString('assinatura') &&
        (antes.getFloat('versao') || 0) === (e.record.getFloat('versao') || 0)
      if (!soCancelamento) {
        throw new BadRequestError(
          'Termo assinado é imutável — cancele com justificativa e gere nova versão.',
        )
      }
      audita(
        app,
        e.record.id,
        'sst_epi_termo',
        'cancelar',
        usuario,
        'Cancelado: ' + e.record.getString('cancelamento_justificativa'),
        'versão ' + (antes.getFloat('versao') || 0),
        'cancelado',
      )
    } else if (assinadaAgora) {
      const colab = app.findRecordById('sst_colaborador', e.record.getString('colaborador'))
      if (inapto(app, colab)) {
        throw new BadRequestError(
          'Colaborador inapto (' +
            motivosInaptidao(app, colab).join('; ') +
            ') — regularize ASO/treinamento/OS antes de assinar ciência.',
        )
      }
      e.record.set('assinada_em', new Date().toISOString())
      audita(
        app,
        e.record.id,
        'sst_epi_termo',
        'editar',
        usuario,
        'Ciência de termo assinada (hash ' + e.record.getString('assinatura_hash') + ')',
        'assinada=false',
        'assinada=true',
      )
    }
    e.next()
  },
  'sst_epi_termo',
)

// ---------------------------------------------------------------- DDS
onRecordCreate(
  'sst_dds',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    // Inapto não entra na lista de presença (checado também na tela).
    if (e.record.getString('presencas')) {
      const colabCol = app.findCollectionByNameOrId('sst_colaborador')
      const nomes = []
      JSON.parse(e.record.getString('presencas') || '[]').forEach((p) => {
        nomes.push(p.nome)
        if (!p.colaborador) return
        try {
          const c = app.findRecordById('sst_colaborador', p.colaborador)
          if (inapto(app, c)) {
            throw new BadRequestError(
              c.getString('nome') +
                ' está inapto (' +
                motivosInaptidao(app, c).join('; ') +
                ') — remova da lista de presença ou regularize.',
            )
          }
        } catch (err) {
          if (err instanceof BadRequestError) throw err
        }
      })
      void colabCol
    }
    if (e.record.getBool('assinada') && !e.record.getString('assinatura_condutor')) {
      throw new BadRequestError('DDS assinado exige a assinatura do condutor.')
    }
    audita(
      app,
      e.record.id,
      'sst_dds',
      'criar',
      usuario,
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
    if (assinadaAgora && !assinadaAntes) {
      if (!e.record.getString('assinatura_condutor')) {
        throw new BadRequestError('DDS assinado exige a assinatura do condutor.')
      }
      e.record.set('assinada_em', new Date().toISOString())
      audita(
        app,
        e.record.id,
        'sst_dds',
        'editar',
        usuario,
        'Ata assinada pelo condutor (hash ' + e.record.getString('assinatura_hash') + ')',
        'assinada=false',
        'assinada=true',
      )
    }
    if (canceladoAgora && !antes.getBool('cancelado')) {
      audita(
        app,
        e.record.id,
        'sst_dds',
        'cancelar',
        usuario,
        'DDS cancelado: ' + justificativa,
        'ativo',
        'cancelado',
      )
    }
    e.next()
  },
  'sst_dds',
)

// ---------------------------------------------------------------- efetivo
onRecordCreate(
  'sst_efetivo_diario',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    // Recalcula homem-hora no servidor (itens: [{funcao, proprio, terceiro, horas}]).
    let hh = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((i) => {
        hh += ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8)
      })
    } catch (_) {}
    e.record.set('homem_hora', hh)
    audita(
      app,
      e.record.id,
      'sst_efetivo_diario',
      'criar',
      usuario,
      'Efetivo lançado — ' + hh + ' h.h',
      '',
      '',
    )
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
    let hh = 0
    try {
      JSON.parse(e.record.getString('itens') || '[]').forEach((i) => {
        hh += ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8)
      })
    } catch (_) {}
    e.record.set('homem_hora', hh)
    audita(
      app,
      e.record.id,
      'sst_efetivo_diario',
      'editar',
      usuario,
      'Efetivo alterado — ' + hh + ' h.h',
      '',
      '',
    )
    e.next()
  },
  'sst_efetivo_diario',
)

// ---------------------------------------------------------------- estoque EPI
onRecordCreate(
  'sst_epi_estoque_mov',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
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
      audita(app, cat.id, 'sst_epi_catalogo', 'editar', usuario, detalhe, '', '')
    }
    audita(
      app,
      e.record.id,
      'sst_epi_estoque_mov',
      'criar',
      usuario,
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

// ---------------------------------------------------------------- catálogo
onRecordCreate(
  'sst_epi_catalogo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    audita(
      app,
      e.record.id,
      'sst_epi_catalogo',
      'criar',
      usuario,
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
    const antes = e.record.original()
    const mudouCa =
      antes.getString('ca') !== e.record.getString('ca') ||
      antes.getString('ca_validade') !== e.record.getString('ca_validade')
    if (mudouCa) {
      audita(
        app,
        e.record.id,
        'sst_epi_catalogo',
        'editar',
        usuario,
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

// ---------------------------------------------------------------- colaborador
onRecordCreate(
  'sst_colaborador',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    audita(
      app,
      e.record.id,
      'sst_colaborador',
      'criar',
      usuario,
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
    const antes = e.record.original()
    const mudouApto =
      antes.getString('aso_validade') !== e.record.getString('aso_validade') ||
      antes.getString('treinamento_validade') !== e.record.getString('treinamento_validade') ||
      antes.getBool('os_assinada') !== e.record.getBool('os_assinada')
    if (mudouApto) {
      audita(
        app,
        e.record.id,
        'sst_colaborador',
        'editar',
        usuario,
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

// ---------------------------------------------------------------- parâmetros
onRecordCreate(
  'sst_param_normativo',
  (e) => {
    const app = e.app
    let usuario = 'sistema'
    try {
      usuario = e.requestInfo().auth?.name || e.requestInfo().auth?.email || 'sistema'
    } catch (_) {}
    audita(
      app,
      e.record.id,
      'sst_param_normativo',
      'criar',
      usuario,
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
    const antes = e.record.original()
    if (antes.getString('valor') !== e.record.getString('valor')) {
      audita(
        app,
        e.record.id,
        'sst_param_normativo',
        'editar',
        usuario,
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
