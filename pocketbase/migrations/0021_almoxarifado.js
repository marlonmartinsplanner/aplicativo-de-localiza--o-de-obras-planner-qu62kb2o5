// Migração 0021 — ALMOXARIFADO (materiais de canteiro, NÃO ativos equip_*):
// alm_material (catálogo + estoque_atual mantido pelo servidor), alm_entrada
// (recebimento com inspeção Pendente/Aprovado/Reprovado), alm_saida (baixa com
// bloqueio de estoque insuficiente), alm_requisicao (itens JSON), alm_historico
// (auditoria) e seed idempotente: 12 materiais típicos de pavimentação/drenagem
// (2 abaixo do mínimo), 3 entradas (1 Pendente, 1 Aprovado, 1 Reprovado),
// 3 saídas, 2 requisições (1 Pendente, 1 Atendida).
//
// NOTAS (padrão das migrações anteriores):
//  - todo o corpo fica DENTRO do migrate (runtime goja: sem declarações fora);
//  - estoque_atual é mantido APENAS pelo hook pocketbase/hooks/almoxarifado.pb.js
//    (a migração grava os saldos iniciais do seed direto no campo);
//  - seed idempotente: procura registro pelo código/chave antes de criar.

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"
    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]

    function existente(nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    function criarSeNaoExiste(nome, defs) {
      let col = existente(nome)
      if (col) return col
      col = new Collection({ name: nome, type: 'base', ...defs })
      app.save(col)
      console.log('[0021] coleção ' + nome + ' criada.')
      return col
    }

    const idObras = app.findCollectionByNameOrId('obras').id

    // 1) alm_material ---------------------------------------------------------
    const colMaterial = criarSeNaoExiste('alm_material', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'codigo', type: 'text', required: true, max: 40 },
        { name: 'descricao', type: 'text', required: true, max: 300 },
        {
          name: 'categoria',
          type: 'select',
          values: ['Aço', 'Cimento', 'Drenagem', 'Pintura', 'EPI', 'Outro'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'unidade',
          type: 'select',
          values: ['m', 'm²', 'kg', 'saco', 'un', 'lt', 'cx'],
          required: true,
          maxSelect: 1,
        },
        { name: 'estoque_minimo', type: 'number', min: 0 },
        { name: 'estoque_atual', type: 'number', min: 0 },
        { name: 'ativo', type: 'bool' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_alm_material_codigo ON alm_material (codigo)',
        'CREATE INDEX idx_alm_material_categoria ON alm_material (categoria)',
      ],
    })

    // 2) alm_requisicao (antes de alm_saida, que guarda a relação) ------------
    const colRequisicao = criarSeNaoExiste('alm_requisicao', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          required: true,
          maxSelect: 1,
        },
        { name: 'solicitante', type: 'text', required: true, max: 200 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          values: ['Pendente', 'Atendida', 'Parcial', 'Recusada'],
          required: true,
          maxSelect: 1,
        },
        // itens: JSON [{material, quantidade, quantidade_atendida}]
        { name: 'itens', type: 'json', maxSize: 400000 },
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'atendida_em', type: 'date' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_alm_req_obra ON alm_requisicao (obra)'],
    })

    // 3) alm_entrada ----------------------------------------------------------
    const colEntrada = criarSeNaoExiste('alm_entrada', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        {
          name: 'material',
          type: 'relation',
          collectionId: colMaterial.id,
          required: true,
          maxSelect: 1,
        },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          required: true,
          maxSelect: 1,
        },
        { name: 'quantidade', type: 'number', required: false, min: 0 },
        { name: 'fornecedor', type: 'text', required: true, max: 200 },
        { name: 'nota_fiscal', type: 'text', max: 60 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'status_inspecao',
          type: 'select',
          values: ['Pendente', 'Aprovado', 'Reprovado'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'motivo_reprovacao',
          type: 'select',
          values: [
            'Avaria no transporte',
            'Embalagem danificada',
            'Fora de especificação',
            'Validade vencida',
            'Quantidade divergente da NF',
            'Outro',
          ],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'ocorrencia', type: 'text', max: 2000 },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 5,
          maxSize: 8388608,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'inspecionado_por', type: 'text', max: 200 },
        { name: 'inspecionado_em', type: 'date' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE INDEX idx_alm_entrada_material ON alm_entrada (material)',
        'CREATE INDEX idx_alm_entrada_obra ON alm_entrada (obra)',
      ],
    })

    // 4) alm_saida ------------------------------------------------------------
    const colSaida = criarSeNaoExiste('alm_saida', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'material',
          type: 'relation',
          collectionId: colMaterial.id,
          required: true,
          maxSelect: 1,
        },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          required: true,
          maxSelect: 1,
        },
        {
          name: 'requisicao',
          type: 'relation',
          collectionId: colRequisicao.id,
          maxSelect: 1,
        },
        { name: 'quantidade', type: 'number', required: false, min: 0 },
        { name: 'data', type: 'date', required: true },
        { name: 'entregue_para', type: 'text', required: true, max: 200 },
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE INDEX idx_alm_saida_material ON alm_saida (material)',
        'CREATE INDEX idx_alm_saida_obra ON alm_saida (obra)',
      ],
    })

    // 5) alm_historico (auditoria, só o hook grava) ---------------------------
    criarSeNaoExiste('alm_historico', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'alvo_tipo',
          type: 'select',
          values: ['Material', 'Entrada', 'Saída', 'Requisição'],
          required: true,
          maxSelect: 1,
        },
        { name: 'alvo_id', type: 'text', required: true, max: 30 },
        { name: 'usuario', type: 'text', required: true, max: 200 },
        { name: 'detalhe', type: 'text', required: true, max: 2000 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_alm_hist_alvo ON alm_historico (alvo_tipo, alvo_id)'],
    })

    // 6) seed -----------------------------------------------------------------
    const SEED_MATERIAIS = [
      ['MAT-001', 'Cimento CP-II-E-32 saco 50 kg', 'Cimento', 'saco', 100, 240],
      ['MAT-002', 'Aço CA-50 8,0 mm (barra 12 m)', 'Aço', 'un', 50, 320],
      ['MAT-003', 'Emulsão asfáltica RR-2C', 'Outro', 'lt', 500, 1200],
      ['MAT-004', 'Dreno tubo corrugado 100 mm', 'Drenagem', 'm', 200, 480],
      ['MAT-005', 'Brita 1', 'Outro', 'kg', 2000, 6500],
      ['MAT-006', 'Tinta acrílica branco fosco', 'Pintura', 'lt', 40, 26],
      ['MAT-007', 'Capacete de segurança classe B', 'EPI', 'un', 30, 14],
      ['MAT-008', 'Luva de vaqueta CA 12345', 'EPI', 'cx', 60, 120],
      ['MAT-009', 'Geotêxtil 200 g/m² (rolo 4,2×100 m)', 'Drenagem', 'm', 150, 95],
      ['MAT-010', 'Fio dentado / cordão de nylon', 'Outro', 'kg', 20, 48],
      ['MAT-011', 'Pré-moldado de meio-fio 100×20 cm', 'Outro', 'un', 200, 850],
      ['MAT-012', 'Tinta demarcação viária amarela', 'Pintura', 'lt', 200, 410],
    ]

    const materiaisPorCodigo = new Map()
    let criados = 0
    for (const [codigo, descricao, categoria, unidade, min, atual] of SEED_MATERIAIS) {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter('alm_material', 'codigo = {:c}', { c: codigo })
      } catch (_) {
        rec = null
      }
      if (!rec) {
        rec = new Record(colMaterial)
        rec.set('codigo', codigo)
        rec.set('descricao', descricao)
        rec.set('categoria', categoria)
        rec.set('unidade', unidade)
        rec.set('estoque_minimo', min)
        rec.set('estoque_atual', atual)
        rec.set('ativo', true)
        rec.set('criado_por', '(seed 0021)')
        app.save(rec)
        criados++
      }
      materiaisPorCodigo.set(codigo, rec.id)
    }
    console.log(
      '[0021] seed alm_material: ' + criados + ' criados de ' + SEED_MATERIAIS.length + '.',
    )

    const obras = app.findRecordsByFilter('obras', '', '-created', 1, 0)
    if (obras.length === 0) {
      console.log('[0021] movimentos pulados: nenhuma obra cadastrada.')
      return
    }
    const obraId = obras[0].id
    const hoje = new Date().toISOString().slice(0, 19) + 'Z'

    // entradas de seed (1 Pendente, 1 Aprovado, 1 Reprovado)
    const SEED_ENTRADAS = [
      {
        mat: 'MAT-001',
        qtd: 60,
        fornecedor: 'Cimento Forte Distribuidora',
        nf: 'NF 88121',
        status: 'Pendente',
      },
      {
        mat: 'MAT-003',
        qtd: 400,
        fornecedor: 'Asfaltech Pavimentação',
        nf: 'NF 4459',
        status: 'Aprovado',
      },
      {
        mat: 'MAT-007',
        qtd: 10,
        fornecedor: 'EPI Nordeste',
        nf: 'NF 30217',
        status: 'Reprovado',
        motivo: 'Avaria no transporte',
        ocorrencia: '5 capacetes amassados e 5 com jugular rompida. Lote devolvido ao fornecedor.',
      },
    ]
    for (const en of SEED_ENTRADAS) {
      const matId = materiaisPorCodigo.get(en.mat)
      let jaTem = null
      try {
        jaTem = app.findFirstRecordByFilter(
          'alm_entrada',
          'material = {:m} && nota_fiscal = {:n}',
          { m: matId, n: en.nf },
        )
      } catch (_) {
        jaTem = null
      }
      if (jaTem) continue
      const rec = new Record(colEntrada)
      rec.set('material', matId)
      rec.set('obra', obraId)
      rec.set('quantidade', en.qtd)
      rec.set('fornecedor', en.fornecedor)
      rec.set('nota_fiscal', en.nf)
      rec.set('data', hoje)
      rec.set('status_inspecao', en.status)
      if (en.motivo) rec.set('motivo_reprovacao', en.motivo)
      if (en.ocorrencia) rec.set('ocorrencia', en.ocorrencia)
      rec.set('inspecionado_por', en.status === 'Pendente' ? '' : '(seed 0021)')
      rec.set('inspecionado_em', en.status === 'Pendente' ? '' : hoje)
      rec.set('criado_por', '(seed 0021)')
      app.save(rec)
      console.log('[0021] seed alm_entrada: ' + en.nf + ' (' + en.status + ')')
    }

    // saídas de seed (3)
    const SEED_SAIDAS = [
      ['MAT-002', 40, 'Equipe de drenagem — frente 2', 'Cavaletes e estribos'],
      ['MAT-004', 120, 'Equipe de drenagem — frente 1', ''],
      ['MAT-011', 150, 'Equipe de pavimentação — frente 3', ''],
    ]
    for (const [mat, qtd, para, obs] of SEED_SAIDAS) {
      const matId = materiaisPorCodigo.get(mat)
      let jaTem = null
      try {
        jaTem = app.findFirstRecordByFilter(
          'alm_saida',
          'material = {:m} && entregue_para = {:e} && data >= {:d}',
          { m: matId, e: para, d: hoje.slice(0, 10) },
        )
      } catch (_) {
        jaTem = null
      }
      if (jaTem) continue
      const rec = new Record(colSaida)
      rec.set('material', matId)
      rec.set('obra', obraId)
      rec.set('quantidade', qtd)
      rec.set('data', hoje)
      rec.set('entregue_para', para)
      rec.set('observacao', obs)
      rec.set('criado_por', '(seed 0021)')
      app.save(rec)
    }
    console.log('[0021] seed alm_saida: 3 registros conferidos.')

    // requisições de seed (1 Pendente, 1 Atendida)
    const SEED_REQS = [
      {
        solicitante: 'Encarregado — frente 2',
        status: 'Pendente',
        itens: [
          { mat: 'MAT-001', qtd: 40 },
          { mat: 'MAT-007', qtd: 12 },
        ],
      },
      {
        solicitante: 'Encarregado — frente 1',
        status: 'Atendida',
        itens: [
          { mat: 'MAT-004', qtd: 80, atd: 80 },
          { mat: 'MAT-009', qtd: 30, atd: 30 },
        ],
      },
    ]
    for (const rq of SEED_REQS) {
      let jaTem = null
      try {
        jaTem = app.findFirstRecordByFilter(
          'alm_requisicao',
          'solicitante = {:s} && data >= {:d}',
          { s: rq.solicitante, d: hoje.slice(0, 10) },
        )
      } catch (_) {
        jaTem = null
      }
      if (jaTem) continue
      const itens = rq.itens.map((i) => {
        const base = { material: materiaisPorCodigo.get(i.mat), quantidade: i.qtd }
        if (i.atd !== undefined) base.quantidade_atendida = i.atd
        return base
      })
      const rec = new Record(colRequisicao)
      rec.set('obra', obraId)
      rec.set('solicitante', rq.solicitante)
      rec.set('data', hoje)
      rec.set('status', rq.status)
      rec.set('itens', JSON.stringify(itens))
      if (rq.status === 'Atendida') rec.set('atendida_em', hoje)
      rec.set('criado_por', '(seed 0021)')
      app.save(rec)
      console.log('[0021] seed alm_requisicao: ' + rq.solicitante + ' (' + rq.status + ')')
    }

    console.log('[0021] OK — alm_material: ' + app.countRecords('alm_material') + '.')
  },
  (app) => {
    for (const nome of [
      'alm_historico',
      'alm_saida',
      'alm_entrada',
      'alm_requisicao',
      'alm_material',
    ]) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
        console.log('[0021] rollback: ' + nome + ' removida.')
      } catch (_) {}
    }
  },
)
