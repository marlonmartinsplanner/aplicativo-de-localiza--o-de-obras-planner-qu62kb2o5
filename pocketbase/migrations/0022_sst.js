// Migração 0022 — SST FASE 1 (MVP de campo):
// sst_empresa, sst_funcao (matriz de EPI/treinamentos), sst_epi_catalogo,
// sst_colaborador (semáforo de aptidão), sst_efetivo_diario, sst_epi_entrega,
// sst_epi_termo, sst_epi_estoque_mov, sst_dds, sst_dds_tema, sst_param_normativo,
// sst_pin e sst_audit_log + seed idempotente (funções, 12 EPIs com CA
// vencendo/vencido, 15 colaboradores com 2 inaptos, efetivo de 15 dias úteis,
// 3 DDS rascunho, termo, parâmetros normativos).
//
// NOTAS (padrão das migrações anteriores):
//  - todo o corpo fica DENTRO do migrate (runtime goja: sem declarações fora);
//  - regras de negócio (CA vencido, imutabilidade, estoque, auditoria) vivem no
//    hook pocketbase/hooks/sst.pb.js — registros de seed usam criado_por '(seed…'
//    para o hook não validar/auditar/movimentar estoque durante a migração;
//  - seed idempotente: procura registro pela chave única antes de criar.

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
      console.log('[0022] coleção ' + nome + ' criada.')
      return col
    }

    const idObras = app.findCollectionByNameOrId('obras').id

    // 1) sst_empresa ----------------------------------------------------------
    criarSeNaoExiste('sst_empresa', {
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
          values: ['Própria', 'Subempreiteiro'],
          required: true,
          maxSelect: 1,
        },
        { name: 'cnpj', type: 'text', max: 20 },
        { name: 'contato', type: 'text', max: 200 },
        { name: 'telefone', type: 'text', max: 40 },
        { name: 'docs', type: 'json', maxSize: 200000 },
        { name: 'obs', type: 'text', max: 1000 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_empresa_nome ON sst_empresa (nome)'],
    })

    // 2) sst_funcao -----------------------------------------------------------
    criarSeNaoExiste('sst_funcao', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'nome', type: 'text', required: true, max: 120 },
        { name: 'epis_obrigatorios', type: 'json', maxSize: 100000 },
        { name: 'treinamentos_obrigatorios', type: 'json', maxSize: 100000 },
        { name: 'ativo', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_funcao_nome ON sst_funcao (nome)'],
    })

    // 3) sst_epi_catalogo -----------------------------------------------------
    criarSeNaoExiste('sst_epi_catalogo', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'descricao', type: 'text', required: true, max: 200 },
        { name: 'fabricante', type: 'text', max: 120 },
        { name: 'ca', type: 'text', max: 20 },
        { name: 'ca_validade', type: 'date' },
        { name: 'vida_util_dias', type: 'number' },
        { name: 'tamanho', type: 'text', max: 40 },
        { name: 'custo', type: 'number' },
        { name: 'estoque_minimo', type: 'number', min: 0 },
        { name: 'ativo', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_epi_cat_desc ON sst_epi_catalogo (descricao)'],
    })

    // 4) sst_colaborador ------------------------------------------------------
    criarSeNaoExiste('sst_colaborador', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'cpf', type: 'text', max: 20 },
        { name: 'matricula', type: 'text', max: 40 },
        {
          name: 'funcao',
          type: 'relation',
          collectionId: existente('sst_funcao')?.id || '',
          maxSelect: 1,
        },
        {
          name: 'empresa',
          type: 'relation',
          collectionId: existente('sst_empresa')?.id || '',
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        { name: 'admissao', type: 'date' },
        {
          name: 'situacao',
          type: 'select',
          values: ['Ativo', 'Afastado', 'Férias', 'Desligado'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'foto',
          type: 'file',
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'contato_emergencia', type: 'text', max: 200 },
        { name: 'tamanho_uniforme', type: 'text', max: 20 },
        { name: 'tamanho_calcado', type: 'text', max: 20 },
        { name: 'aso_validade', type: 'date' },
        { name: 'treinamento_validade', type: 'date' },
        { name: 'os_assinada', type: 'bool' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE INDEX idx_sst_colab_nome ON sst_colaborador (nome)',
        'CREATE INDEX idx_sst_colab_obra ON sst_colaborador (obra)',
      ],
    })

    // 5) sst_efetivo_diario ---------------------------------------------------
    criarSeNaoExiste('sst_efetivo_diario', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'clima',
          type: 'select',
          values: ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento'],
          maxSelect: 1,
        },
        { name: 'frente', type: 'text', max: 120 },
        { name: 'itens', type: 'json', maxSize: 400000 },
        { name: 'homem_hora', type: 'number', min: 0 },
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_sst_efetivo_un ON sst_efetivo_diario (obra, data, frente)',
      ],
    })

    // 6) sst_dds_tema (antes de sst_dds) --------------------------------------
    criarSeNaoExiste('sst_dds_tema', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'titulo', type: 'text', required: true, max: 200 },
        { name: 'descricao', type: 'text', max: 2000 },
        { name: 'critico', type: 'bool' },
        { name: 'ativo', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_dds_tema_titulo ON sst_dds_tema (titulo)'],
    })

    // 7) sst_dds --------------------------------------------------------------
    criarSeNaoExiste('sst_dds', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        { name: 'hora', type: 'text', max: 10 },
        { name: 'encarregado', type: 'text', max: 200 },
        { name: 'condutor', type: 'text', required: true, max: 200 },
        { name: 'condutor_funcao', type: 'text', max: 120 },
        { name: 'duracao_min', type: 'number', min: 0 },
        {
          name: 'tema',
          type: 'relation',
          collectionId: existente('sst_dds_tema')?.id || '',
          maxSelect: 1,
        },
        { name: 'tema_critico', type: 'bool' },
        { name: 'material_usado', type: 'text', max: 500 },
        { name: 'desenvolvimento', type: 'text', max: 5000 },
        { name: 'presencas', type: 'json', maxSize: 2000000 },
        { name: 'participantes', type: 'number', min: 0 },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'assinatura_condutor', type: 'text' },
        { name: 'assinada', type: 'bool' },
        { name: 'assinada_em', type: 'date' },
        { name: 'assinatura_hash', type: 'text', max: 200 },
        { name: 'geoloc', type: 'text', max: 200 },
        { name: 'cancelado', type: 'bool' },
        { name: 'cancelamento_justificativa', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_dds_obra_data ON sst_dds (obra, data)'],
    })
    // campo `substitui` é autorrelação: só pode ser adicionado DEPOIS da coleção existir
    if (existente('sst_dds')) {
      const colDds = existente('sst_dds')
      if (!colDds.fields.getByName('substitui')) {
        colDds.fields.add(
          new Field({ name: 'substitui', type: 'relation', collectionId: colDds.id, maxSelect: 1 }),
        )
        app.save(colDds)
      }
    }

    // 8) sst_epi_entrega ------------------------------------------------------
    criarSeNaoExiste('sst_epi_entrega', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: existente('sst_colaborador')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        {
          name: 'catalogo',
          type: 'relation',
          collectionId: existente('sst_epi_catalogo')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'quantidade', type: 'number', required: true, min: 1 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'motivo',
          type: 'select',
          values: ['Admissão', 'Troca por desgaste', 'Perda', 'Dano', 'Mudança de função'],
          required: true,
          maxSelect: 1,
        },
        { name: 'ca', type: 'text', max: 20 },
        { name: 'ca_validade', type: 'date' },
        {
          name: 'status',
          type: 'select',
          values: ['Ativa', 'Devolvida'],
          required: true,
          maxSelect: 1,
        },
        { name: 'devolucao_data', type: 'date' },
        { name: 'devolucao_estado', type: 'text', max: 200 },
        { name: 'assinatura', type: 'text' },
        { name: 'assinada', type: 'bool' },
        { name: 'assinada_em', type: 'date' },
        { name: 'assinatura_hash', type: 'text', max: 200 },
        { name: 'geoloc', type: 'text', max: 200 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_entrega_colab ON sst_epi_entrega (colaborador)'],
    })

    // 9) sst_epi_termo --------------------------------------------------------
    criarSeNaoExiste('sst_epi_termo', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: existente('sst_colaborador').id,
          required: true,
          maxSelect: 1,
        },
        { name: 'texto', type: 'text', required: true },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'assinatura', type: 'text' },
        { name: 'assinada', type: 'bool' },
        { name: 'assinada_em', type: 'date' },
        { name: 'assinatura_hash', type: 'text', max: 200 },
        { name: 'versao', type: 'number', min: 1 },
        {
          name: 'termo_original',
          type: 'relation',
          collectionId: existente('sst_epi_termo')?.id || '',
          maxSelect: 1,
        },
        { name: 'cancelado', type: 'bool' },
        { name: 'cancelamento_justificativa', type: 'text', max: 2000 },
        { name: 'cancelado_em', type: 'date' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_termo_colab ON sst_epi_termo (colaborador)'],
    })

    // 10) sst_epi_estoque_mov -------------------------------------------------
    criarSeNaoExiste('sst_epi_estoque_mov', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'catalogo',
          type: 'relation',
          collectionId: existente('sst_epi_catalogo').id,
          required: true,
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        {
          name: 'tipo',
          type: 'select',
          values: ['Entrada', 'Saída'],
          required: true,
          maxSelect: 1,
        },
        { name: 'quantidade', type: 'number', required: true, min: 1 },
        { name: 'data', type: 'date', required: true },
        { name: 'documento', type: 'text', max: 120 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_epi_mov ON sst_epi_estoque_mov (catalogo, obra)'],
    })

    // 11) sst_param_normativo -------------------------------------------------
    criarSeNaoExiste('sst_param_normativo', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'norma', type: 'text', required: true, max: 120 },
        { name: 'item', type: 'text', required: true, max: 120 },
        { name: 'descricao', type: 'text', max: 500 },
        { name: 'valor', type: 'text', required: true, max: 200 },
        { name: 'unidade', type: 'text', max: 40 },
        { name: 'vigencia_inicio', type: 'date' },
        { name: 'vigencia_fim', type: 'date' },
        { name: 'fonte', type: 'text', max: 300 },
        { name: 'ativo', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_param_un ON sst_param_normativo (norma, item)'],
    })

    // 12) sst_pin (PIN pessoal de assinatura) ---------------------------------
    criarSeNaoExiste('sst_pin', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        { name: 'dono', type: 'text', required: true, max: 200 },
        { name: 'pin', type: 'text', required: true, max: 40 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_pin_dono ON sst_pin (dono)'],
    })

    // 13) sst_audit_log (só leitura para o app; gravado pelo hook) ------------
    criarSeNaoExiste('sst_audit_log', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'colecao', type: 'text', required: true, max: 60 },
        { name: 'registro_id', type: 'text', required: true, max: 40 },
        {
          name: 'acao',
          type: 'select',
          values: ['criar', 'editar', 'cancelar'],
          required: true,
          maxSelect: 1,
        },
        { name: 'quem', type: 'text', max: 200 },
        { name: 'o_que', type: 'text', max: 1000 },
        { name: 'valor_anterior', type: 'text', max: 2000 },
        { name: 'valor_novo', type: 'text', max: 2000 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_audit ON sst_audit_log (colecao, registro_id)'],
    })

    // ============================ SEED (idempotente) =========================
    function dias(delta) {
      return new Date(Date.now() + delta * 86400000).toISOString()
    }

    function seedUm(col, campo, valor, dados) {
      try {
        return app.findFirstRecordByFilter(col.name, campo + " = '" + valor + "'")
      } catch (_) {}
      const r = new Record(col)
      for (const k in dados) r.set(k, dados[k])
      app.save(r)
      return r
    }

    const SEED = '(seed 0022)'

    // Empresas ----------------------------------------------------------------
    const empPlanner = seedUm(existente('sst_empresa'), 'nome', 'Planner Engenharia', {
      nome: 'Planner Engenharia',
      tipo: 'Própria',
      cnpj: '12.345.678/0001-90',
      contato: 'RH Planner',
      telefone: '(34) 99999-0001',
      obs: 'Empresa própria (dados fictícios de exemplo).',
    })
    const empSub = seedUm(existente('sst_empresa'), 'nome', 'Subempreiteira Exemplo Ltda', {
      nome: 'Subempreiteira Exemplo Ltda',
      tipo: 'Subempreiteiro',
      cnpj: '98.765.432/0001-10',
      contato: 'Responsável técnico (exemplo)',
      telefone: '(34) 99999-0002',
      docs: [
        { tipo: 'ART/RRT', validade: dias(120) },
        { tipo: 'Certidão trabalhista', validade: dias(25) },
      ],
      obs: 'Subempreiteiro fictício para exemplo.',
    })

    // Funções com matriz de EPIs ------------------------------------------------
    const EPI_BASE = [
      'Capacete de segurança',
      'Botina de segurança',
      'Luva de raspa',
      'Óculos de proteção',
    ]
    const funcoesSeed = [
      ['Engenheiro', ['Capacete de segurança', 'Botina de segurança'], ['Integração']],
      ['Encarregado', EPI_BASE, ['Integração', 'DDS — condutor']],
      ['Pedreiro', EPI_BASE.concat(['Máscara descartável PFF2']), ['Integração']],
      ['Pedreiro de acabamento', EPI_BASE.concat(['Máscara descartável PFF2']), ['Integração']],
      ['Armador', EPI_BASE, ['Integração']],
      ['Carpinteiro', EPI_BASE, ['Integração']],
      ['Pintor', EPI_BASE.concat(['Máscara descartável PFF2', 'Luva nitrílica']), ['Integração']],
      ['Bombeiro hidráulico', EPI_BASE, ['Integração']],
      ['Eletricista', EPI_BASE, ['Integração', 'Eletricidade']],
      ['Gesseiro', EPI_BASE.concat(['Máscara descartável PFF2']), ['Integração']],
      ['Almoxarife', ['Botina de segurança'], ['Integração']],
      [
        'Operador de betoneira',
        EPI_BASE.concat(['Protetor auricular plug', 'Protetor facial']),
        ['Integração', 'Máquinas'],
      ],
      [
        'Telhadista',
        EPI_BASE.concat(['Cinto de segurança tipo paraquedista', 'Talabarte duplo']),
        ['Integração', 'Altura'],
      ],
      ['Ajudante de pedreiro', EPI_BASE, ['Integração']],
      ['Ajudante de armador', EPI_BASE, ['Integração']],
      ['Ajudante de carpinteiro', EPI_BASE, ['Integração']],
      ['Ajudante de pintor', EPI_BASE, ['Integração']],
      ['Ajudante de bombeiro', EPI_BASE, ['Integração']],
      ['Ajudante de eletricista', EPI_BASE, ['Integração']],
      ['Ajudante de gesseiro', EPI_BASE, ['Integração']],
      [
        'Servente',
        ['Capacete de segurança', 'Botina de segurança', 'Luva de raspa'],
        ['Integração'],
      ],
      [
        'Operador de máquinas',
        EPI_BASE.concat(['Protetor auricular plug']),
        ['Integração', 'Máquinas'],
      ],
      ['Motorista', ['Botina de segurança'], ['Integração', 'Direção defensiva']],
      ['Vigia', ['Capacete de segurança', 'Botina de segurança'], ['Integração']],
    ]
    const mapFuncao = {}
    funcoesSeed.forEach((f) => {
      mapFuncao[f[0]] = seedUm(existente('sst_funcao'), 'nome', f[0], {
        nome: f[0],
        epis_obrigatorios: f[1],
        treinamentos_obrigatorios: f[2],
        ativo: true,
      })
    })

    // Catálogo de EPIs (2 CA vencendo <30 dias, 1 vencido) ----------------------
    const epaisSeed = [
      ['Capacete de segurança', 'Marca Segura', '31249', 400, 'Único', 39.9, 10],
      ['Botina de segurança', 'Calçados Fortes', '8793', 300, '39-44', 129.9, 20],
      ['Luva de raspa', 'Protege Já', '40244', 120, 'G', 18.5, 30],
      ['Óculos de proteção', 'Visionar', '16612', 250, 'Único', 12.9, 25],
      ['Máscara descartável PFF2', 'Respira Bem', '52101', 30, 'P/M', 4.5, 100],
      ['Protetor auricular plug', 'Silencio', '19564', 200, 'Único', 3.2, 50],
      ['Fita zebrada de sinalização', 'Sinaliza', '', 0, 'Rolo 200 m', 24.9, 4],
      ['Cinto de segurança tipo paraquedista', 'AlturaTotal', '28496', 500, 'M/G', 289.9, 5],
      ['Talabarte duplo em Y', 'AlturaTotal', '28497', 480, '1,8 m', 179.9, 5],
      ['Protetor facial acoplável', 'Visionar', '16613', 60, 'Único', 34.9, 10],
      ['Respirador semifacial com filtro', 'Respira Bem', '4865', 25, 'Único', 59.9, 8],
      ['Luva nitrílica', 'Protege Já', '17607', 45, 'G', 9.9, 40],
    ]
    const mapCatalogo = {}
    epaisSeed.forEach((x, i) => {
      let caVal = ''
      if (i === 4) caVal = dias(20)
      else if (i === 11) caVal = dias(25)
      else if (i === 9) caVal = dias(-10)
      else if (x[2]) caVal = dias(365 + i * 10)
      mapCatalogo[x[0]] = seedUm(existente('sst_epi_catalogo'), 'descricao', x[0], {
        descricao: x[0],
        fabricante: x[1],
        ca: x[2],
        ca_validade: caVal,
        vida_util_dias: x[3],
        tamanho: x[4],
        custo: x[5],
        estoque_minimo: x[6],
        ativo: true,
      })
    })

    // Colaboradores (2 inaptos: ASO vencido ×2 e 1 sem OS) ----------------------
    const obrasSeed = app.findRecordsByFilter('obras', "situacao = 'Em andamento'", 'codigo', 3, 0)
    const obra1 = obrasSeed.length > 0 ? obrasSeed[0] : null
    const obra2 = obrasSeed.length > 1 ? obrasSeed[1] : null

    const colsSeed = [
      [
        'Carlos Souza',
        '111.222.333-44',
        'MAT-0001',
        'Encarregado',
        empPlanner.id,
        -900,
        -20,
        60,
        true,
        'Ativo',
      ],
      [
        'Ana Pereira',
        '222.333.444-55',
        'MAT-0002',
        'Pedreiro',
        empPlanner.id,
        -800,
        -10,
        45,
        true,
        'Ativo',
      ],
      [
        'Marcos Lima',
        '333.444.555-66',
        'MAT-0003',
        'Armador',
        empPlanner.id,
        -700,
        -45,
        30,
        true,
        'Ativo',
      ],
      [
        'Jorge Alves',
        '444.555.666-77',
        'MAT-0004',
        'Eletricista',
        empPlanner.id,
        -600,
        -60,
        80,
        true,
        'Ativo',
      ],
      [
        'Rafael Dias',
        '555.666.777-88',
        'MAT-0005',
        'Operador de betoneira',
        empPlanner.id,
        -500,
        -30,
        20,
        true,
        'Ativo',
      ],
      [
        'Tiago Nunes',
        '666.777.888-99',
        'MAT-0006',
        'Carpinteiro',
        empPlanner.id,
        -400,
        -15,
        70,
        true,
        'Ativo',
      ],
      [
        'Bruno Martins',
        '777.888.999-00',
        'MAT-0007',
        'Pintor',
        empPlanner.id,
        -350,
        -25,
        50,
        true,
        'Ativo',
      ],
      [
        'Felipe Rocha',
        '888.999.000-11',
        'MAT-0008',
        'Servente',
        empPlanner.id,
        -300,
        100,
        90,
        false,
        'Ativo',
      ],
      [
        'Paulo Mendes',
        '999.000.111-22',
        'MAT-0009',
        'Motorista',
        empPlanner.id,
        -280,
        200,
        150,
        true,
        'Férias',
      ],
      [
        'Eduardo Costa',
        '101.202.303-40',
        'MAT-0010',
        'Vigia',
        empPlanner.id,
        -260,
        150,
        120,
        true,
        'Ativo',
      ],
      [
        'Wagner Pinto',
        '202.303.404-50',
        'MAT-0011',
        'Ajudante de pedreiro',
        empSub.id,
        -200,
        80,
        60,
        true,
        'Ativo',
      ],
      [
        'Diego Farias',
        '303.404.505-60',
        'MAT-0012',
        'Ajudante de armador',
        empSub.id,
        -180,
        90,
        40,
        true,
        'Ativo',
      ],
      [
        'Lucas Moreira',
        '404.505.606-70',
        'MAT-0013',
        'Ajudante de pintor',
        empSub.id,
        -150,
        110,
        55,
        true,
        'Ativo',
      ],
      [
        'Renato Silva',
        '505.606.707-80',
        'MAT-0014',
        'Gesseiro',
        empSub.id,
        -120,
        140,
        75,
        true,
        'Ativo',
      ],
      [
        'Sérgio Ramos',
        '606.707.808-90',
        'MAT-0015',
        'Telhadista',
        empSub.id,
        -100,
        160,
        85,
        true,
        'Ativo',
      ],
    ]
    const mapColab = {}
    colsSeed.forEach((c) => {
      const dados = {
        nome: c[0],
        cpf: c[1],
        matricula: c[2],
        funcao: mapFuncao[c[3]].id,
        empresa: c[4],
        admissao: dias(c[5]),
        aso_validade: c[6] === null ? '' : dias(c[6]),
        treinamento_validade: c[7] === null ? '' : dias(c[7]),
        os_assinada: c[8],
        situacao: c[9],
        criado_por: SEED,
      }
      if (obra1) dados.obra = obra1.id
      mapColab[c[0]] = seedUm(existente('sst_colaborador'), 'nome', c[0], dados)
    })

    // Entregas de EPI + entradas de estoque (só para a obra 1, se houver) -------
    if (obra1) {
      const entradas = [
        ['Capacete de segurança', 40],
        ['Botina de segurança', 40],
        ['Luva de raspa', 50],
        ['Óculos de proteção', 40],
        ['Máscara descartável PFF2', 120],
        ['Protetor auricular plug', 60],
        ['Fita zebrada de sinalização', 6],
        ['Máscara PFF2', 0], // ignora (inexistente)
      ]
      entradas.forEach((e) => {
        if (!mapCatalogo[e[0]]) return
        seedUm(existente('sst_epi_estoque_mov'), 'documento', 'NF-SEED-' + e[0], {
          catalogo: mapCatalogo[e[0]].id,
          obra: obra1.id,
          tipo: 'Entrada',
          quantidade: e[1],
          data: dias(-10),
          documento: 'NF-SEED-' + e[0],
          criado_por: SEED,
        })
      })

      colsSeed.forEach((c) => {
        const inapto = c[8] === false || c[6] < 0
        if (inapto) return
        const obrigatorios = mapFuncao[c[3]].get('epis_obrigatorios') || []
        obrigatorios.forEach((descEpi) => {
          const cat = mapCatalogo[descEpi]
          if (!cat) return
          seedUm(existente('sst_epi_entrega'), 'assinatura_hash', 'SEED-' + c[0] + '-' + descEpi, {
            colaborador: mapColab[c[0]].id,
            obra: obra1.id,
            catalogo: cat.id,
            quantidade: 1,
            data: dias(-5),
            motivo: 'Admissão',
            ca: cat.get('ca'),
            ca_validade: cat.get('ca_validade'),
            status: 'Ativa',
            assinada: true,
            assinada_em: dias(-5),
            assinatura_hash: 'SEED-' + c[0] + '-' + descEpi,
            criado_por: SEED,
          })
        })
      })
    }

    // Biblioteca de temas de DDS -----------------------------------------------
    const temasSeed = [
      ['Riscos na construção civil', false],
      ['Capacete de segurança', false],
      ['Por que usar EPI', false],
      ['Proteção dos olhos', false],
      ['Proteção das mãos', false],
      ['Lixadeira e esmerilhadeira', true],
      ['Uso correto do martelo', false],
      ['Uso seguro de facas', false],
      ['Pintura', false],
      ['Chapisco e reboco', false],
      ['Transporte manual de cargas', false],
      ['Prevenção de incêndio', true],
      ['Evacuação de emergência', true],
      ['Direção defensiva', false],
      ['Segurança na moto', false],
      ['Estresse no trabalho', false],
      ['Primeiros socorros — convulsão', true],
    ]
    const mapTema = {}
    temasSeed.forEach((t) => {
      mapTema[t[0]] = seedUm(existente('sst_dds_tema'), 'titulo', t[0], {
        titulo: t[0],
        descricao: 'Tema da biblioteca de DDS da Planner (Fase 1 SST).',
        critico: t[1],
        ativo: true,
      })
    })

    // Efetivo diário dos últimos 15 dias úteis da obra 1 ------------------------
    if (obra1) {
      const funcoesEfetivo = [
        ['Encarregado', 1, 0],
        ['Pedreiro', 2, 1],
        ['Servente', 3, 2],
        ['Carpinteiro', 1, 0],
        ['Armador', 1, 1],
        ['Ajudante de pedreiro', 2, 3],
      ]
      let d = new Date()
      let gravados = 0
      while (gravados < 15) {
        const dow = d.getDay()
        if (dow !== 0 && dow !== 6) {
          const iso = d.toISOString()
          const dia = iso.slice(0, 10)
          let qtd = 0
          const itens = funcoesEfetivo.map((f, i) => {
            const proprio = f[1] + ((gravados + i) % 2)
            const terceiro = f[2] + ((gravados + i) % 2 === 0 ? 0 : 1)
            qtd += proprio + terceiro
            return { funcao: f[0], proprio: proprio, terceiro: terceiro, horas: 8 }
          })
          // idêmpotência pela chave única obra+data+frente:
          let jaTem = false
          try {
            app.findFirstRecordByFilter(
              'sst_efetivo_diario',
              "obra = '" +
                obra1.id +
                "' && data >= '" +
                dia +
                " 00:00:00' && data < '" +
                dia +
                " 23:59:59' && frente = 'Frente 1'",
            )
            jaTem = true
          } catch (_) {}
          if (!jaTem) {
            const r = new Record(existente('sst_efetivo_diario'))
            r.set('obra', obra1.id)
            r.set('data', iso)
            r.set('clima', ['Sol', 'Nublado', 'Chuva'][gravados % 3])
            r.set('frente', 'Frente 1')
            r.set('itens', itens)
            r.set('homem_hora', qtd * 8)
            r.set('criado_por', SEED)
            app.save(r)
          }
          gravados++
        }
        d = new Date(d.getTime() - 86400000)
      }

      // 3 DDS rascunho (assinados depois pela tela) ------------------------------
      const presencaExemplo = [
        'Carlos Souza',
        'Ana Pereira',
        'Tiago Nunes',
        'Wagner Pinto',
        'Diego Farias',
      ]
      const ddsSeed = [
        ['Riscos na construção civil', -2, '07:30'],
        ['Proteção das mãos', -4, '07:35'],
        ['Prevenção de incêndio', -6, '07:30'],
      ]
      ddsSeed.forEach((x, i) => {
        seedUm(existente('sst_dds'), 'assinatura_hash', 'SEED-DDS-' + i, {
          obra: obra1.id,
          data: dias(x[1]),
          hora: x[2],
          encarregado: 'Carlos Souza',
          condutor: 'Carlos Souza',
          condutor_funcao: 'Encarregado',
          duracao_min: 10,
          tema: mapTema[x[0]].id,
          tema_critico: mapTema[x[0]].get('critico'),
          material_usado: 'Cartaz ilustrativo e EPIs de demonstração',
          desenvolvimento:
            'Diálogo sobre ' +
            x[0].toLowerCase() +
            ' com a equipe da Frente 1, com demonstração prática e dúvidas respondidas.',
          presencas: presencaExemplo.map((nome) => ({
            colaborador: mapColab[nome].id,
            nome: nome,
            funcao: String(mapColab[nome].get('matricula')),
            empresa: 'Planner Engenharia',
            assinatura: '',
          })),
          participantes: presencaExemplo.length,
          assinada: false,
          assinatura_hash: 'SEED-DDS-' + i,
          criado_por: SEED,
        })
      })

      // 1 termo de responsabilidade (rascunho, assina pela tela) ------------------
      seedUm(existente('sst_epi_termo'), 'assinatura_hash', 'SEED-TERMO-0', {
        colaborador: mapColab['Carlos Souza'].id,
        texto:
          'Recebi os EPIs descritos na minha ficha e DECLARO ter ciência do art. 158 da CLT (uso obrigatório do EPI fornecido pela empresa) e de que o desconto de EPI só ocorre nas hipóteses do art. 462, §1º, da CLT. Comprometo-me a usar, conservar e devolver os equipamentos.',
        revisao: 'rev.00',
        assinada: false,
        versao: 1,
        assinatura_hash: 'SEED-TERMO-0',
        criado_por: SEED,
      })
    }

    // Parâmetros normativos ------------------------------------------------------
    const paramsSeed = [
      [
        'Parâmetro interno',
        'sst.alerta_ca_dias',
        'Prazo de alerta para CA vencendo',
        '30',
        'dias',
        'Procedimento interno de SST',
      ],
      [
        'Parâmetro interno',
        'sst.meta_dds_min',
        'Meta de duração do DDS diário',
        '10',
        'minutos',
        'Procedimento interno de SST',
      ],
      [
        'Parâmetro interno',
        'sst.horas_turno',
        'Horas por turno para cálculo de homem-hora',
        '8',
        'horas',
        'Procedimento interno de SST',
      ],
      [
        'Parâmetro interno',
        'sst.validade_aso_meses',
        'Periodicidade de referência do ASO',
        '12',
        'meses',
        'Procedimento interno de SST',
      ],
      [
        'NR-6',
        'Ficha de EPI',
        'Entrega de EPI registrada com CA e assinatura do colaborador',
        'obrigatório',
        '-',
        'NR-6 — validar com o responsável técnico de SST',
      ],
      [
        'NR-18',
        'DDS',
        'Diálogo diário de segurança com registro de presença',
        'diário',
        '-',
        'NR-18 — validar com o responsável técnico de SST',
      ],
      [
        'CLT',
        'Art. 158',
        'Ciência do colaborador sobre o uso obrigatório do EPI fornecido',
        'obrigatório',
        '-',
        'CLT art. 158',
      ],
      [
        'CLT',
        'Art. 462 §1º',
        'Desconto de EPI somente nas hipóteses legais',
        'restrito',
        '-',
        'CLT art. 462, §1º',
      ],
    ]
    paramsSeed.forEach((p) => {
      seedUm(existente('sst_param_normativo'), 'item', p[1], {
        norma: p[0],
        item: p[1],
        descricao: p[2],
        valor: p[3],
        unidade: p[4],
        fonte: p[5],
        vigencia_inicio: dias(-365),
        ativo: true,
      })
    })

    console.log('[0022] seed SST concluído.')
  },
  (app) => {
    // down: remove coleções SST criadas nesta migração (ordem reversa das dependências)
    ;[
      'sst_audit_log',
      'sst_pin',
      'sst_param_normativo',
      'sst_epi_estoque_mov',
      'sst_epi_termo',
      'sst_epi_entrega',
      'sst_dds_tema',
      'sst_dds',
      'sst_efetivo_diario',
      'sst_colaborador',
      'sst_epi_catalogo',
      'sst_funcao',
      'sst_empresa',
    ].forEach((nome) => {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
        console.log('[0022/down] coleção ' + nome + ' removida.')
      } catch (_) {}
    })
  },
)
