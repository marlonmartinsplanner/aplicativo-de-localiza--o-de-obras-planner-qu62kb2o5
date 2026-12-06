// Migração 0018 — QUALIDADE (módulo D): FVS, RNC, modelos de serviço,
// histórico de alterações e emissões de RTNC.
//
// Coleções: qual_modelos_servico, qual_fvs, qual_rnc, qual_historico,
// qual_rtnc_emissoes. Todas com acesso a usuários logados (@request.auth.id != '').
// A numeração RNC-AAAA-NNNN e o prazo automático ficam no HOOK
// (pocketbase/hooks/qualidade.pb.js) — aqui só o schema e o seed.
//
// NOTA 1: todo o corpo fica DENTRO do migrate — o runtime goja não aceita
// declarações fora dele.
// NOTA 2: cada coleção usa `new Collection({ name: '...' , ... })` com o nome
// EM LITERAL — o validador de deploy precisa enxergar a criação.
// NOTA 3: relação circular FVS→RNC (campo rncs) é adicionada depois de
// qual_rnc existir, como na 0015 (categoria→modelo).

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"

    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]

    const FOTOS = function (nome) {
      return {
        name: nome,
        type: 'file',
        maxSelect: 5,
        maxSize: 8388608,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      }
    }

    function existente(app, nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    const idObras = app.findCollectionByNameOrId('obras').id

    // ---------------------------- Modelos de serviço (catálogo editável)
    let colModelos = existente(app, 'qual_modelos_servico')
    if (!colModelos) {
      colModelos = new Collection({
        name: 'qual_modelos_servico',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 200 },
          // Itens: JSON [{codigo, descricao, afericao, valor_padrao, tolerancia, critico, resultado, valor_medido, observacao}]
          { name: 'itens', type: 'json', maxSize: 400000 },
          { name: 'ativo', type: 'bool', required: false },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_qual_modelo_nome ON qual_modelos_servico (nome)'],
      })
      app.save(colModelos)
      console.log('[0018] coleção qual_modelos_servico criada.')
    }

    // ---------------------------- FVS
    let colFvs = existente(app, 'qual_fvs')
    if (!colFvs) {
      colFvs = new Collection({
        name: 'qual_fvs',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'contrato', type: 'text', max: 120 },
          { name: 'medicao_num', type: 'text', max: 40 },
          { name: 'engenheiro', type: 'text', max: 200 },
          { name: 'empreiteiro', type: 'text', max: 200 },
          { name: 'servico', type: 'text', required: true, max: 200 },
          { name: 'frente', type: 'text', max: 120 },
          { name: 'trecho', type: 'text', max: 120 },
          { name: 'estaca', type: 'text', max: 120 },
          { name: 'data_inspecao', type: 'date' },
          { name: 'verificador', type: 'text', max: 200 },
          { name: 'itens', type: 'json', maxSize: 1000000 },
          {
            name: 'status',
            type: 'select',
            values: ['Em preenchimento', 'Bloqueada', 'Liberada'],
            required: true,
            maxSelect: 1,
          },
          { name: 'observacoes', type: 'text', max: 3000 },
          { name: 'acoes', type: 'text', max: 3000 },
          FOTOS('fotos'),
          { name: 'fotos_legendas', type: 'json', maxSize: 100000 },
          { name: 'concluida', type: 'bool', required: false },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_qual_fvs_obra ON qual_fvs (obra)'],
      })
      app.save(colFvs)
      console.log('[0018] coleção qual_fvs criada.')
    }

    // auto-relação FVS→FVS original (reinspeção) — só depois de qual_fvs existir
    if (!colFvs.fields.getByName('fvs_original')) {
      colFvs.fields.add(
        new RelationField({
          name: 'fvs_original',
          collectionId: colFvs.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
      app.save(colFvs)
      console.log('[0018] relação qual_fvs.fvs_original adicionada.')
    }

    // ---------------------------- RNC
    let colRnc = existente(app, 'qual_rnc')
    if (!colRnc) {
      colRnc = new Collection({
        name: 'qual_rnc',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: null,
        fields: [
          { name: 'numero', type: 'text', required: true, max: 30 },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'fvs',
            type: 'relation',
            collectionId: colFvs.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'item_codigo', type: 'text', max: 60 },
          { name: 'requisito', type: 'text', max: 1000 },
          { name: 'local', type: 'text', max: 300 },
          { name: 'empreiteiro', type: 'text', max: 200 },
          { name: 'servico', type: 'text', max: 200 },
          { name: 'descricao', type: 'text', required: true, max: 3000 },
          {
            name: 'criticidade',
            type: 'select',
            values: ['Crítico', 'Médio', 'Mínimo'],
            required: true,
            maxSelect: 1,
          },
          { name: 'prazo', type: 'date' },
          { name: 'prazo_dias', type: 'number' },
          { name: 'reincidente', type: 'bool', required: false },
          {
            name: 'status',
            type: 'select',
            values: ['Aberta', 'Em tratamento', 'Aguardando eficácia', 'Encerrada'],
            required: true,
            maxSelect: 1,
          },
          { name: 'objeto', type: 'select', values: ['Serviço', 'Insumo'], maxSelect: 1 },
          {
            name: 'origem',
            type: 'select',
            values: [
              'Inspeção interna (FVS)',
              'Recebimento de material',
              'Auditoria interna',
              'Auditoria externa',
              'Fiscalização do contratante',
              'Cliente',
              'Fornecedor',
            ],
            maxSelect: 1,
          },
          {
            name: 'tipo_acao',
            type: 'select',
            values: ['Corretiva', 'Preventiva', 'Oportunidade de melhoria'],
            maxSelect: 1,
          },
          {
            name: 'sistema',
            type: 'select',
            values: [
              'Passeio — acabamento',
              'Passeio — corte de junta',
              'Meio-fio',
              'Pavimentação',
              'Drenagem',
              'Estrutura',
              'Alvenaria',
              'Revestimento',
              'Instalações',
              'Canteiro/organização',
              'Segurança',
              'Outro',
            ],
            maxSelect: 1,
          },
          {
            name: 'origem_falha',
            type: 'select',
            values: ['Planejamento', 'Execução', 'Material', 'Operacional', 'Gerencial'],
            maxSelect: 1,
          },
          {
            name: 'anomalia',
            type: 'select',
            values: ['Endógena', 'Exógena', 'Natural', 'Funcional'],
            maxSelect: 1,
          },
          { name: 'gut_g', type: 'number' },
          { name: 'gut_u', type: 'number' },
          { name: 'gut_t', type: 'number' },
          { name: 'contencao_acao', type: 'text', max: 1000 },
          { name: 'contencao_resp', type: 'text', max: 200 },
          { name: 'contencao_prazo', type: 'date' },
          { name: 'contencao_aprovada', type: 'bool', required: false },
          { name: 'contencao_descricao', type: 'text', max: 2000 },
          { name: 'causas_6m', type: 'json', maxSize: 100000 },
          { name: 'cinco_porques', type: 'text', max: 3000 },
          { name: 'plano', type: 'json', maxSize: 500000 },
          {
            name: 'eficacia_metodo',
            type: 'select',
            values: ['Documental', 'Visual', 'Entrevista', 'Reinspeção', 'Outro'],
            maxSelect: 1,
          },
          { name: 'eficacia_resp', type: 'text', max: 200 },
          { name: 'eficacia_data', type: 'date' },
          {
            name: 'eficacia_resultado',
            type: 'select',
            values: ['Eficaz', 'Não eficaz'],
            maxSelect: 1,
          },
          { name: 'eficacia_evidencias', type: 'text', max: 2000 },
          FOTOS('fotos'),
          { name: 'ciencia', type: 'json', maxSize: 100000 },
          { name: 'visto_rt', type: 'bool', required: false },
          { name: 'visto_gerente', type: 'bool', required: false },
          { name: 'visto_diretoria', type: 'bool', required: false },
          { name: 'reabertura_justificativa', type: 'text', max: 1000 },
          { name: 'aberta_em', type: 'date' },
          { name: 'encerrada_em', type: 'date' },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_qual_rnc_numero ON qual_rnc (numero)',
          'CREATE INDEX idx_qual_rnc_obra ON qual_rnc (obra)',
        ],
      })
      app.save(colRnc)
      console.log('[0018] coleção qual_rnc criada.')
    }

    // auto-relação RNC→RNC vinculada (efeito "Não eficaz" abre nova RNC)
    if (!colRnc.fields.getByName('rnc_vinculada')) {
      colRnc.fields.add(
        new RelationField({
          name: 'rnc_vinculada',
          collectionId: colRnc.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
      app.save(colRnc)
      console.log('[0018] relação qual_rnc.rnc_vinculada adicionada.')
    }

    // relação circular FVS → RNCs geradas
    if (!colFvs.fields.getByName('rncs')) {
      colFvs.fields.add(
        new RelationField({
          name: 'rncs',
          collectionId: colRnc.id,
          maxSelect: 20,
          cascadeDelete: false,
        }),
      )
      app.save(colFvs)
      console.log('[0018] relação qual_fvs.rncs adicionada.')
    }

    // ---------------------------- Histórico (trilha de alterações)
    let colHist = existente(app, 'qual_historico')
    if (!colHist) {
      colHist = new Collection({
        name: 'qual_historico',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'alvo_tipo',
            type: 'select',
            values: ['FVS', 'RNC'],
            required: true,
            maxSelect: 1,
          },
          { name: 'alvo_id', type: 'text', required: true, max: 30 },
          { name: 'usuario', type: 'text', required: true, max: 200 },
          { name: 'detalhe', type: 'text', required: true, max: 2000 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_qual_hist_alvo ON qual_historico (alvo_tipo, alvo_id)'],
      })
      app.save(colHist)
      console.log('[0018] coleção qual_historico criada.')
    }

    // ---------------------------- Emissões de RTNC
    let colRtnc = existente(app, 'qual_rtnc_emissoes')
    if (!colRtnc) {
      colRtnc = new Collection({
        name: 'qual_rtnc_emissoes',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'data_emissao', type: 'date', required: true },
          { name: 'rncs', type: 'json', maxSize: 200000 },
          { name: 'emitido_por', type: 'text', max: 200 },
          { name: 'dados', type: 'json', maxSize: 1000000 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_qual_rtnc_obra ON qual_rtnc_emissoes (obra)'],
      })
      app.save(colRtnc)
      console.log('[0018] coleção qual_rtnc_emissoes criada.')
    }

    console.log(
      '[0018] qual_* OK: ' +
        app.countRecords('qual_fvs') +
        ' FVS, ' +
        app.countRecords('qual_rnc') +
        ' RNC.',
    )
  },
  (app) => {
    const nomes = [
      'qual_rtnc_emissoes',
      'qual_historico',
      'qual_rnc',
      'qual_fvs',
      'qual_modelos_servico',
    ]
    for (const n of nomes) {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    }
  },
)
