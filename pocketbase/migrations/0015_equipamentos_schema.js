// Migração 0015 — EQUIPAMENTOS (Gestão de Ferramentas e Equipamentos) — FASE 1.
//
// Cria as coleções do módulo de ativos: categorias, ativos, ativos de lote
// (classe A), documentos, eventos (log imutável), cautelas, modelos de
// checklist (itens em JSON), inspeções, planos de manutenção, ordens de
// serviço, contratos de locação, regras de parada, partes diárias,
// abastecimentos, boletins de medição e configuração do módulo.
// Todas com acesso a usuários logados (@request.auth.id != '').
//
// NOTA 1: todo o corpo fica DENTRO do migrate — o runtime goja não aceita
// declarações fora dele (nem funções auxiliares de módulo).
// NOTA 2: cada coleção usa `new Collection({ name: '...' , ... })` com o nome
// EM LITERAL, direto no bloco — o validador de deploy precisa enxergar a
// criação para aceitar as migrações seguintes que referenciam essas coleções.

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

    const STATUS_ATIVO = [
      'Disponível',
      'Reservado',
      'Em uso',
      'Em trânsito',
      'Em manutenção',
      'Bloqueado',
      'Extraviado',
      'Baixado',
      'Devolvido ao locador',
    ]

    // guarda idempotente: devolve a coleção existente ou null
    function existente(app, nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    const idObras = app.findCollectionByNameOrId('obras').id

    let colCategorias = existente(app, 'equip_categorias')
    if (!colCategorias) {
      colCategorias = new Collection({
        name: 'equip_categorias',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 200 },
          {
            name: 'classe',
            type: 'select',
            values: ['A', 'B', 'C', 'D'],
            required: true,
            maxSelect: 1,
          },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_equip_cat_nome ON equip_categorias (nome, classe)'],
      })
      app.save(colCategorias)
      console.log('[0015] coleção equip_categorias criada.')
    }

    let colAtivos = existente(app, 'equip_ativos')
    if (!colAtivos) {
      colAtivos = new Collection({
        name: 'equip_ativos',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'codigo_caf', type: 'text', required: true, max: 60 },
          { name: 'descricao', type: 'text', required: true, max: 300 },
          {
            name: 'classe',
            type: 'select',
            values: ['A', 'B', 'C', 'D'],
            required: true,
            maxSelect: 1,
          },
          {
            name: 'categoria',
            type: 'relation',
            collectionId: colCategorias.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'origem',
            type: 'select',
            values: ['Próprio', 'Locado', 'De subempreiteiro', 'Cedido pelo contratante'],
            required: true,
            maxSelect: 1,
          },
          { name: 'fabricante', type: 'text', max: 120 },
          { name: 'modelo', type: 'text', max: 120 },
          { name: 'numero_serie', type: 'text', max: 120 },
          { name: 'placa', type: 'text', max: 12 },
          { name: 'chassi', type: 'text', max: 40 },
          { name: 'ano', type: 'number' },
          // Ficha técnica (textos livres — nada de norma fixa no código)
          { name: 'potencia', type: 'text', max: 60 },
          { name: 'tensao', type: 'text', max: 60 },
          { name: 'corrente', type: 'text', max: 60 },
          { name: 'frequencia', type: 'text', max: 60 },
          { name: 'rotacao', type: 'text', max: 60 },
          { name: 'cilindrada', type: 'text', max: 60 },
          { name: 'dispositivos_seguranca', type: 'text', max: 600 },
          FOTOS('fotos'),
          { name: 'valor_aquisicao', type: 'number' },
          { name: 'data_aquisicao', type: 'date' },
          { name: 'nota_fiscal', type: 'text', max: 60 },
          {
            name: 'criticidade',
            type: 'select',
            values: ['A', 'B', 'C'],
            required: false,
            maxSelect: 1,
          },
          {
            name: 'status',
            type: 'select',
            values: [
              'Disponível',
              'Reservado',
              'Em uso',
              'Em trânsito',
              'Em manutenção',
              'Bloqueado',
              'Extraviado',
              'Baixado',
              'Devolvido ao locador',
            ],
            required: true,
            maxSelect: 1,
          },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'responsavel', type: 'text', max: 200 },
          { name: 'locador', type: 'text', max: 200 },
          { name: 'bloqueado', type: 'bool', required: false },
          { name: 'motivo_bloqueio', type: 'text', max: 400 },
          // horímetro com 1 casa decimal; odômetro inteiro (km)
          { name: 'horimetro', type: 'number' },
          { name: 'odometro', type: 'number' },
          { name: 'deletado', type: 'bool', required: false },
          { name: 'criado_por', type: 'text', max: 200 },
          { name: 'alterado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_equip_ativo_caf ON equip_ativos (codigo_caf)',
          'CREATE INDEX idx_equip_ativo_obra ON equip_ativos (obra)',
        ],
      })
      app.save(colAtivos)
      console.log('[0015] coleção equip_ativos criada.')
    }

    let colModelos = existente(app, 'equip_modelos_checklist')
    if (!colModelos) {
      colModelos = new Collection({
        name: 'equip_modelos_checklist',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 200 },
          {
            name: 'tipo',
            type: 'select',
            values: ['Pré-uso', 'Recebimento', 'Periódico', 'Devolução', 'Lote'],
            required: true,
            maxSelect: 1,
          },
          {
            name: 'aplicavel_classe',
            type: 'select',
            values: ['A', 'B', 'C', 'D'],
            maxSelect: 1,
          },
          // Itens: JSON [{ordem, texto, grupo, critico}]
          { name: 'itens', type: 'json', maxSize: 400000 },
          { name: 'ativo', type: 'bool', required: false },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_equip_modelo_nome ON equip_modelos_checklist (nome)'],
      })
      app.save(colModelos)
      console.log('[0015] coleção equip_modelos_checklist criada.')
    }

    // relação circular categoria → modelo_checklist: adiciona agora que os
    // modelos existem (removida na descida junto com a própria coleção)
    if (!colCategorias.fields.getByName('modelo_checklist')) {
      colCategorias.fields.add(
        new RelationField({
          name: 'modelo_checklist',
          collectionId: colModelos.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
      app.save(colCategorias)
    }

    let colLotes = existente(app, 'equip_ativos_lote')
    if (!colLotes) {
      colLotes = new Collection({
        name: 'equip_ativos_lote',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 200 },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'quantidade', type: 'number', required: true },
          { name: 'unidade', type: 'text', max: 20 },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_lote_obra ON equip_ativos_lote (obra)'],
      })
      app.save(colLotes)
      console.log('[0015] coleção equip_ativos_lote criada.')
    }

    let colDocumentos = existente(app, 'equip_documentos')
    if (!colDocumentos) {
      colDocumentos = new Collection({
        name: 'equip_documentos',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'tipo', type: 'text', required: true, max: 80 },
          { name: 'numero', type: 'text', max: 80 },
          { name: 'validade', type: 'date' },
          FOTOS('arquivo'),
          { name: 'observacao', type: 'text', max: 400 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_doc_ativo ON equip_documentos (ativo)'],
      })
      app.save(colDocumentos)
      console.log('[0015] coleção equip_documentos criada.')
    }

    // Log imutável: sem update/delete
    let colEventos = existente(app, 'equip_eventos')
    if (!colEventos) {
      colEventos = new Collection({
        name: 'equip_eventos',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'lote',
            type: 'relation',
            collectionId: colLotes.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'tipo',
            type: 'select',
            values: [
              'Cadastro',
              'Status',
              'Retirada',
              'Devolução',
              'Transferência',
              'Manutenção',
              'Bloqueio',
              'Desbloqueio',
              'Ajuste',
              'Baixa',
              'Inspeção',
              'Abastecimento',
              'Locação',
            ],
            required: true,
            maxSelect: 1,
          },
          { name: 'de', type: 'text', max: 200 },
          { name: 'para', type: 'text', max: 200 },
          { name: 'detalhe', type: 'text', max: 1000 },
          { name: 'data', type: 'date', required: true },
          { name: 'usuario', type: 'text', required: true, max: 200 },
          FOTOS('foto'),
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_evento_ativo ON equip_eventos (ativo, data)'],
      })
      app.save(colEventos)
      console.log('[0015] coleção equip_eventos criada.')
    }

    let colCautelas = existente(app, 'equip_cautelas')
    if (!colCautelas) {
      colCautelas = new Collection({
        name: 'equip_cautelas',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'tipo',
            type: 'select',
            values: ['Retirada', 'Devolução', 'Transferência'],
            required: true,
            maxSelect: 1,
          },
          { name: 'pessoa', type: 'text', required: true, max: 200 },
          { name: 'data', type: 'date', required: true },
          // assinatura desenhada na tela (dataURL PNG)
          { name: 'assinatura', type: 'text', maxSize: 2000000 },
          { name: 'devolvida', type: 'bool', required: false },
          { name: 'data_devolucao', type: 'date' },
          { name: 'assinatura_devolucao', type: 'text', maxSize: 2000000 },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_cautela_ativo ON equip_cautelas (ativo, data)'],
      })
      app.save(colCautelas)
      console.log('[0015] coleção equip_cautelas criada.')
    }

    let colInspecoes = existente(app, 'equip_inspecoes')
    if (!colInspecoes) {
      colInspecoes = new Collection({
        name: 'equip_inspecoes',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'lote',
            type: 'relation',
            collectionId: colLotes.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'modelo',
            type: 'relation',
            collectionId: colModelos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'tipo', type: 'text', required: true, max: 60 },
          { name: 'data', type: 'date', required: true },
          // Respostas: JSON [{ordem, texto, grupo, critico, resposta, observacao, data_reparo, foto}]
          { name: 'respostas', type: 'json', maxSize: 1000000 },
          {
            name: 'resultado',
            type: 'select',
            values: ['Apto', 'Inapto'],
            required: true,
            maxSelect: 1,
          },
          { name: 'responsavel', type: 'text', required: true, max: 200 },
          { name: 'assinatura', type: 'text', maxSize: 2000000 },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_insp_ativo ON equip_inspecoes (ativo, data)'],
      })
      app.save(colInspecoes)
      console.log('[0015] coleção equip_inspecoes criada.')
    }

    let colPlanos = existente(app, 'equip_planos_manutencao')
    if (!colPlanos) {
      colPlanos = new Collection({
        name: 'equip_planos_manutencao',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'nome', type: 'text', required: true, max: 200 },
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'categoria',
            type: 'relation',
            collectionId: colCategorias.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'por_tempo_dias', type: 'number' },
          { name: 'por_horas', type: 'number' },
          { name: 'por_km', type: 'number' },
          { name: 'referencia_manual', type: 'text', required: true, max: 300 },
          { name: 'antecedencia_dias', type: 'number' },
          { name: 'ativo_plano', type: 'bool', required: false },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_plano_ativo ON equip_planos_manutencao (ativo)'],
      })
      app.save(colPlanos)
      console.log('[0015] coleção equip_planos_manutencao criada.')
    }

    let colOs = existente(app, 'equip_os')
    if (!colOs) {
      colOs = new Collection({
        name: 'equip_os',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'numero', type: 'text', required: true, max: 30 },
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'tipo',
            type: 'select',
            values: ['Preventiva', 'Corretiva'],
            required: true,
            maxSelect: 1,
          },
          {
            name: 'status',
            type: 'select',
            values: ['Aberta', 'Em execução', 'Concluída', 'Cancelada'],
            required: true,
            maxSelect: 1,
          },
          { name: 'problema', type: 'text', max: 1000 },
          { name: 'causa', type: 'text', max: 1000 },
          { name: 'solucao', type: 'text', max: 1000 },
          { name: 'executor', type: 'text', max: 200 },
          { name: 'pecas', type: 'text', max: 600 },
          { name: 'horas', type: 'number' },
          { name: 'custo', type: 'number' },
          { name: 'parado_de', type: 'date' },
          { name: 'parado_ate', type: 'date' },
          { name: 'aberta_em', type: 'date' },
          { name: 'concluida_em', type: 'date' },
          {
            name: 'plano',
            type: 'relation',
            collectionId: colPlanos.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_equip_os_numero ON equip_os (numero)'],
      })
      app.save(colOs)
      console.log('[0015] coleção equip_os criada.')
    }

    let colContratos = existente(app, 'equip_contratos_locacao')
    if (!colContratos) {
      colContratos = new Collection({
        name: 'equip_contratos_locacao',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'numero', type: 'text', required: true, max: 60 },
          { name: 'locador', type: 'text', required: true, max: 200 },
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'descricao_equipamento', type: 'text', required: true, max: 300 },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'unidade',
            type: 'select',
            values: ['hora', 'dia', 'semana', 'mês'],
            required: true,
            maxSelect: 1,
          },
          { name: 'tarifa', type: 'number', required: true },
          { name: 'franquia_horas_mes', type: 'number' },
          { name: 'pro_rata', type: 'bool', required: false },
          { name: 'dias_uteis_apenas', type: 'bool', required: false },
          { name: 'valor_mobilizacao', type: 'number' },
          { name: 'valor_desmobilizacao', type: 'number' },
          { name: 'com_operador', type: 'bool', required: false },
          { name: 'com_combustivel', type: 'bool', required: false },
          { name: 'seguro', type: 'text', max: 300 },
          { name: 'caucao', type: 'number' },
          { name: 'data_inicio', type: 'date', required: true },
          { name: 'data_fim', type: 'date' },
          {
            name: 'status',
            type: 'select',
            values: ['Ativo', 'Encerrado'],
            required: true,
            maxSelect: 1,
          },
          { name: 'horimetro_inicial', type: 'number' },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_contrato_ativo ON equip_contratos_locacao (ativo)'],
      })
      app.save(colContratos)
      console.log('[0015] coleção equip_contratos_locacao criada.')
    }

    let colRegras = existente(app, 'equip_regras_parada')
    if (!colRegras) {
      colRegras = new Collection({
        name: 'equip_regras_parada',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'contrato',
            type: 'relation',
            collectionId: colContratos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'motivo', type: 'text', required: true, max: 120 },
          { name: 'percentual_pago', type: 'number', required: true },
          { name: 'conta_franquia', type: 'bool', required: false },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_regra_contrato ON equip_regras_parada (contrato)'],
      })
      app.save(colRegras)
      console.log('[0015] coleção equip_regras_parada criada.')
    }

    let colPartes = existente(app, 'equip_partes_diarias')
    if (!colPartes) {
      colPartes = new Collection({
        name: 'equip_partes_diarias',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'obra',
            type: 'relation',
            collectionId: idObras,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'contrato',
            type: 'relation',
            collectionId: colContratos.id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'data', type: 'date', required: true },
          { name: 'frente', type: 'text', max: 200 },
          { name: 'operador', type: 'text', max: 200 },
          { name: 'hora_inicio', type: 'text', max: 5 },
          { name: 'hora_fim', type: 'text', max: 5 },
          // horímetro com 1 casa decimal — SEMPRE arredondado antes de salvar
          { name: 'horimetro_inicial', type: 'number', required: true },
          { name: 'horimetro_final', type: 'number', required: true },
          // tempo em MINUTOS INTEIROS
          { name: 'minutos_produtivos', type: 'number', required: true },
          // JSON [{motivo, minutos}]
          { name: 'minutos_parados', type: 'json', maxSize: 100000 },
          { name: 'descricao_servico', type: 'text', max: 1000 },
          { name: 'justificativa_divergencia', type: 'text', max: 600 },
          {
            name: 'status',
            type: 'select',
            values: ['Lançada', 'Aprovada', 'Estornada'],
            required: true,
            maxSelect: 1,
          },
          { name: 'aprovada_por', type: 'text', max: 200 },
          { name: 'aprovada_em', type: 'date' },
          { name: 'estorno_justificativa', type: 'text', max: 600 },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_pd_ativo_data ON equip_partes_diarias (ativo, data)'],
      })
      app.save(colPartes)
      console.log('[0015] coleção equip_partes_diarias criada.')
    }

    let colAbast = existente(app, 'equip_abastecimentos')
    if (!colAbast) {
      colAbast = new Collection({
        name: 'equip_abastecimentos',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: colAtivos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'data', type: 'date', required: true },
          { name: 'litros', type: 'number', required: true },
          { name: 'horimetro', type: 'number' },
          { name: 'tanque_cheio', type: 'bool', required: false },
          { name: 'fornecedor', type: 'text', max: 200 },
          { name: 'preco_litro', type: 'number' },
          { name: 'custo', type: 'number' },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_abast_ativo ON equip_abastecimentos (ativo, data)'],
      })
      app.save(colAbast)
      console.log('[0015] coleção equip_abastecimentos criada.')
    }

    // Boletim de medição da locação — memória de cálculo em JSON
    let colMedicoes = existente(app, 'equip_medicoes')
    if (!colMedicoes) {
      colMedicoes = new Collection({
        name: 'equip_medicoes',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'contrato',
            type: 'relation',
            collectionId: colContratos.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'periodo_inicio', type: 'date', required: true },
          { name: 'periodo_fim', type: 'date', required: true },
          { name: 'memoria', type: 'json', maxSize: 1000000 },
          { name: 'horas_faturaveis', type: 'number' },
          { name: 'horas_franquia', type: 'number' },
          { name: 'franquia_periodo', type: 'number' },
          { name: 'extras', type: 'number' },
          { name: 'descontos', type: 'number' },
          { name: 'valor', type: 'number', required: true },
          { name: 'observacao', type: 'text', max: 1000 },
          { name: 'fechado', type: 'bool', required: false },
          { name: 'criado_por', type: 'text', max: 200 },
          ...AUTODATE,
        ],
        indexes: ['CREATE INDEX idx_equip_medicao_contrato ON equip_medicoes (contrato)'],
      })
      app.save(colMedicoes)
      console.log('[0015] coleção equip_medicoes criada.')
    }

    // Configuração do módulo (parâmetros editáveis — nada fixo no código)
    let colConfig = existente(app, 'equip_config')
    if (!colConfig) {
      colConfig = new Collection({
        name: 'equip_config',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: null,
        fields: [
          { name: 'parametro', type: 'text', required: true, max: 80 },
          { name: 'valor', type: 'number', required: true },
          { name: 'descricao', type: 'text', max: 300 },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_equip_config_param ON equip_config (parametro)'],
      })
      app.save(colConfig)
      console.log('[0015] coleção equip_config criada.')
    }

    console.log('[0015] equip_* OK: ' + app.countRecords('equip_ativos') + ' ativos.')
  },
  (app) => {
    const nomes = [
      'equip_config',
      'equip_medicoes',
      'equip_abastecimentos',
      'equip_partes_diarias',
      'equip_regras_parada',
      'equip_contratos_locacao',
      'equip_os',
      'equip_planos_manutencao',
      'equip_inspecoes',
      'equip_cautelas',
      'equip_eventos',
      'equip_documentos',
      'equip_ativos_lote',
      'equip_modelos_checklist',
      'equip_ativos',
      'equip_categorias',
    ]
    for (const n of nomes) {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    }
  },
)
