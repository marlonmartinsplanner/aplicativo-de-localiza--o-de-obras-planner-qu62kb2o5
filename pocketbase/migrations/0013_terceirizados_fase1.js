// Migração 0013 — FASE 1 da Gestão de Contratos de Empreiteiros (Serviços Terceirizados).
//
// Cria as coleções do módulo (módulos 2.1 a 2.4 e 2.7 da especificação do usuário):
//   empreiteiros, documentos_empreiteiro, servicos_catalogo, itens_fvs_padrao,
//   contratos, itens_contrato, fvs, itens_fvs, medicoes_terceirizados, itens_medicao_terc
// Todas com acesso liberado para usuários logados (@request.auth.id != ''),
// índices nos campos usados em filtro/sort e created/updated autodate.
//
// Seed idempotente (regra do usuário): insere dados de exemplo APENAS se cada
// coleção estiver vazia — 2 obras (vinculadas às obras existentes do app quando
// possível), 4 empreiteiros e 6 serviços do catálogo (meio-fio, passeio em
// concreto com corte de junta, alvenaria, reboco, pavimento intertravado e
// drenagem), com FVS padrão, um contrato e uma medição de teste.
// Rodar de novo NÃO duplica nada.

const AUTH = "@request.auth.id != ''"

function criarColecao(app, def) {
  try {
    app.findCollectionByNameOrId(def.name)
    console.log('[0013] coleção ' + def.name + ' já existe — pulando criação.')
    return app.findCollectionByNameOrId(def.name)
  } catch (_) {
    const col = new Collection(def)
    app.save(col)
    console.log('[0013] coleção ' + def.name + ' criada.')
    return col
  }
}

function novoRegistro(app, nomeColecao, dados) {
  const rec = new Record(app.findCollectionByNameOrId(nomeColecao))
  for (const chave in dados) {
    rec.set(chave, dados[chave])
  }
  app.save(rec)
  return rec
}

migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1. SCHEMA — uma coleção por vez, sem referências cruzadas no create
    // ------------------------------------------------------------------
    const colEmpreiteiros = criarColecao(app, {
      name: 'empreiteiros',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'tipo', type: 'select', values: ['PF', 'PJ'], required: true, maxSelect: 1 },
        { name: 'cpf_cnpj', type: 'text', required: true, max: 20 },
        { name: 'nome_razao', type: 'text', required: true, max: 200 },
        { name: 'responsavel', type: 'text', max: 200 },
        { name: 'telefone', type: 'text', max: 30 },
        { name: 'email', type: 'text', max: 200 },
        { name: 'endereco', type: 'text', max: 300 },
        { name: 'chave_pix', type: 'text', max: 100 },
        { name: 'banco', type: 'text', max: 100 },
        { name: 'agencia', type: 'text', max: 20 },
        { name: 'conta', type: 'text', max: 30 },
        { name: 'especialidades', type: 'text', max: 300 },
        {
          name: 'status',
          type: 'select',
          values: ['Apto', 'Pendente', 'Bloqueado'],
          required: true,
          maxSelect: 1,
        },
        { name: 'obs', type: 'text', max: 500 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_empreiteiros_doc ON empreiteiros (cpf_cnpj)'],
    })

    const colDocsEmp = criarColecao(app, {
      name: 'documentos_empreiteiro',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'empreiteiro',
          type: 'relation',
          collectionId: colEmpreiteiros.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'tipo', type: 'text', required: true, max: 120 },
        { name: 'validade', type: 'date' },
        { name: 'observacao', type: 'text', max: 300 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_docs_empreiteiro ON documentos_empreiteiro (empreiteiro)'],
    })

    const colServicos = criarColecao(app, {
      name: 'servicos_catalogo',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'codigo', type: 'text', required: true, max: 40 },
        { name: 'descricao', type: 'text', required: true, max: 300 },
        {
          name: 'unidade',
          type: 'select',
          values: ['m²', 'm³', 'm', 'un', 'vb', 'h'],
          required: true,
          maxSelect: 1,
        },
        { name: 'grupo', type: 'text', max: 120 },
        { name: 'preco_referencia', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_servicos_catalogo_codigo ON servicos_catalogo (codigo)'],
    })

    const colFvsPadrao = criarColecao(app, {
      name: 'itens_fvs_padrao',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'servico',
          type: 'relation',
          collectionId: colServicos.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'codigo', type: 'text', required: true, max: 40 },
        { name: 'requisito', type: 'text', required: true, max: 300 },
        {
          name: 'metodo',
          type: 'select',
          values: ['visual', 'trena', 'nivel', 'prumo', 'esquadro', 'ensaio'],
          required: true,
          maxSelect: 1,
        },
        { name: 'valor_padrao', type: 'text', max: 120 },
        { name: 'tolerancia', type: 'text', max: 120 },
        { name: 'referencia_tecnica', type: 'text', max: 200 },
        { name: 'critico', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_fvs_padrao_servico ON itens_fvs_padrao (servico)'],
    })

    const colContratos = criarColecao(app, {
      name: 'contratos',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'numero', type: 'text', required: true, max: 60 },
        {
          name: 'obra',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('obras').id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'empreiteiro',
          type: 'relation',
          collectionId: colEmpreiteiros.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'data_assinatura', type: 'date' },
        { name: 'vigencia_inicio', type: 'date' },
        { name: 'vigencia_fim', type: 'date' },
        { name: 'objeto', type: 'text', max: 600 },
        {
          name: 'forma_medicao',
          type: 'select',
          values: ['Mensal', 'Quinzenal', 'Por etapa'],
          required: true,
          maxSelect: 1,
        },
        { name: 'retencao_tecnica', type: 'number' },
        { name: 'valor_total', type: 'number' },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_contratos_numero ON contratos (numero)'],
    })

    const colItensContrato = criarColecao(app, {
      name: 'itens_contrato',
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
        {
          name: 'servico',
          type: 'relation',
          collectionId: colServicos.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'item', type: 'text', required: true, max: 40 },
        { name: 'codigo_servico', type: 'text', max: 40 },
        { name: 'descricao', type: 'text', required: true, max: 300 },
        {
          name: 'unidade',
          type: 'select',
          values: ['m²', 'm³', 'm', 'un', 'vb', 'h'],
          required: true,
          maxSelect: 1,
        },
        { name: 'quantidade', type: 'number' },
        { name: 'preco_unitario', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_itens_contrato ON itens_contrato (contrato)'],
    })

    const colFvs = criarColecao(app, {
      name: 'fvs',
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
        {
          name: 'servico',
          type: 'relation',
          collectionId: colServicos.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'local', type: 'text', max: 300 },
        { name: 'data', type: 'date' },
        { name: 'inspetor', type: 'text', max: 200 },
        {
          name: 'resultado',
          type: 'select',
          values: ['Aprovada', 'Aprovada com ressalva', 'Reprovada'],
          required: true,
          maxSelect: 1,
        },
        { name: 'qtd_inspecionada', type: 'number' },
        { name: 'qtd_aprovada', type: 'number' },
        { name: 'observacao', type: 'text', max: 600 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_fvs_contrato ON fvs (contrato)'],
    })

    criarColecao(app, {
      name: 'itens_fvs',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'fvs',
          type: 'relation',
          collectionId: colFvs.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'codigo', type: 'text', max: 40 },
        { name: 'requisito', type: 'text', required: true, max: 300 },
        { name: 'metodo', type: 'text', max: 40 },
        { name: 'critico', type: 'bool', required: false },
        {
          name: 'resultado',
          type: 'select',
          values: ['Conforme', 'Não conforme', 'N.A.'],
          maxSelect: 1,
        },
        { name: 'valor_medido', type: 'text', max: 120 },
        { name: 'observacao', type: 'text', max: 300 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_itens_fvs ON itens_fvs (fvs)'],
    })

    const colMedicoes = criarColecao(app, {
      name: 'medicoes_terceirizados',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'numero', type: 'text', required: true, max: 60 },
        {
          name: 'contrato',
          type: 'relation',
          collectionId: colContratos.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'obra',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('obras').id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'empreiteiro',
          type: 'relation',
          collectionId: colEmpreiteiros.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'periodo', type: 'text', max: 60 },
        // período descritivo (ex.: "Abril/2025"); datas em data/vencimento
        { name: 'data', type: 'date' },
        { name: 'vencimento', type: 'date' },
        {
          name: 'status',
          type: 'select',
          values: ['Rascunho', 'Aguardando aprovação', 'Aprovada', 'Pago'],
          required: true,
          maxSelect: 1,
        },
        { name: 'retencao_tecnica', type: 'number' },
        { name: 'valor_total', type: 'number' },
        { name: 'observacao', type: 'text', max: 600 },
        { name: 'aprovada_por', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_medterc_contrato ON medicoes_terceirizados (contrato)'],
    })

    criarColecao(app, {
      name: 'itens_medicao_terc',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'medicao',
          type: 'relation',
          collectionId: colMedicoes.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'item_contrato',
          type: 'relation',
          collectionId: colItensContrato.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'qtd_medida', type: 'number' },
        { name: 'preco_unitario', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_itens_medterc ON itens_medicao_terc (medicao)'],
    })

    // ------------------------------------------------------------------
    // 2. SEED — idempotente: só popula coleções que ainda estão vazias
    // ------------------------------------------------------------------
    const seedEmpreiteiros = [
      {
        tipo: 'PJ',
        cpf_cnpj: '12.345.678/0001-90',
        nome_razao: 'Construtora Horizonte Ltda',
        responsavel: 'Carlos Alberto Nunes',
        telefone: '(31) 99876-1234',
        email: 'contato@horizonteeng.com.br',
        endereco: 'Av. Industrial, 1200 — Sete Lagoas/MG',
        chave_pix: '12.345.678/0001-90',
        banco: 'Banco do Brasil',
        agencia: '1234-5',
        conta: '98765-4',
        especialidades: 'Pavimentação intertravada, drenagem',
        status: 'Apto',
        obs: 'Contratada para obras viárias.',
      },
      {
        tipo: 'PJ',
        cpf_cnpj: '98.765.432/0001-10',
        nome_razao: 'PaviSolo Serviços de Infraestrutura ME',
        responsavel: 'Ana Lúcia Ferreira',
        telefone: '(31) 99123-4567',
        email: 'financeiro@pavisolo.com.br',
        endereco: 'Rua do Contorno, 45 — Matozinhos/MG',
        chave_pix: 'financeiro@pavisolo.com.br',
        banco: 'Itaú',
        agencia: '0456',
        conta: '11223-3',
        especialidades: 'Meio-fio, passeio em concreto',
        status: 'Apto',
        obs: '',
      },
      {
        tipo: 'PF',
        cpf_cnpj: '111.222.333-44',
        nome_razao: 'José Ramos da Silva',
        responsavel: 'José Ramos da Silva',
        telefone: '(31) 98455-7788',
        email: 'joseramos.alvenaria@gmail.com',
        endereco: 'Rua A, 310 — Prudente de Morais/MG',
        chave_pix: '111.222.333-44',
        banco: 'Caixa Econômica',
        agencia: '0101',
        conta: '55666-7',
        especialidades: 'Alvenaria, reboco',
        status: 'Pendente',
        obs: 'CND federal vence em breve — aguardando renovação.',
      },
      {
        tipo: 'PJ',
        cpf_cnpj: '44.555.666/0001-77',
        nome_razao: 'DrenoTec Engenharia Eireli',
        responsavel: 'Marcos Vinícius Andrade',
        telefone: '(31) 99777-0011',
        email: 'engenharia@drenotec.com.br',
        endereco: 'Rod. MG-010, km 42 — Pequi/MG',
        chave_pix: '44.555.666/0001-77',
        banco: 'Bradesco',
        agencia: '2233',
        conta: '44556-8',
        especialidades: 'Drenagem, redes de água pluvial',
        status: 'Bloqueado',
        obs: 'CNDT vencida — medições e novos contratos bloqueados até regularização.',
      },
    ]

    const seedServicos = [
      {
        codigo: 'TER-MF-001',
        descricao: 'Execução de meio-fio prefabricado de concreto',
        unidade: 'm',
        grupo: 'Pavimentação',
      },
      {
        codigo: 'TER-PA-002',
        descricao: 'Passeio em concreto com corte de junta',
        unidade: 'm²',
        grupo: 'Pavimentação',
      },
      {
        codigo: 'TER-AL-003',
        descricao: 'Alvenaria de vedação em bloco cerâmico',
        unidade: 'm²',
        grupo: 'Edificações',
      },
      {
        codigo: 'TER-RB-004',
        descricao: 'Reboco interno e externo em parede',
        unidade: 'm²',
        grupo: 'Edificações',
      },
      {
        codigo: 'TER-PI-005',
        descricao: 'Pavimento intertravado (bloco de concreto)',
        unidade: 'm²',
        grupo: 'Pavimentação',
      },
      {
        codigo: 'TER-DR-006',
        descricao: 'Drenagem pluvial — tubos e caixas',
        unidade: 'm',
        grupo: 'Infraestrutura',
      },
    ]

    if (app.countRecords('empreiteiros') === 0) {
      for (const e of seedEmpreiteiros) novoRegistro(app, 'empreiteiros', e)
      console.log('[0013] seed: 4 empreiteiros inseridos.')
    }
    if (app.countRecords('servicos_catalogo') === 0) {
      const precos = {
        'TER-MF-001': 78.5,
        'TER-PA-002': 62.0,
        'TER-AL-003': 148.0,
        'TER-RB-004': 95.0,
        'TER-PI-005': 118.0,
        'TER-DR-006': 210.0,
      }
      const criados = {}
      for (const s of seedServicos) {
        s.preco_referencia = precos[s.codigo]
        criados[s.codigo] = novoRegistro(app, 'servicos_catalogo', s).id
      }
      console.log('[0013] seed: 6 serviços do catálogo inseridos.')

      // FVS padrão por serviço (itens de verificação com método, tolerância e flag crítico)
      const fvsPadrao = {
        'TER-MF-001': [
          {
            codigo: 'MF-01',
            requisito: 'Prumo e alinhamento do meio-fio',
            metodo: 'prumo',
            valor_padrao: 'Desvio máx. 5 mm/m',
            tolerancia: '± 2 mm',
            referencia_tecnica: 'DNIT ES 251',
            critico: true,
          },
          {
            codigo: 'MF-02',
            requisito: 'Junteamento e acabamento superficial sem falhas',
            metodo: 'visual',
            valor_padrao: 'Sem rebarbas/falhas',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: false,
          },
        ],
        'TER-PA-002': [
          {
            codigo: 'PA-01',
            requisito: 'Espessura do passeio conforme projeto',
            metodo: 'trena',
            valor_padrao: '8 cm',
            tolerancia: '−5%',
            referencia_tecnica: 'ABNT NBR 9781',
            critico: true,
          },
          {
            codigo: 'PA-02',
            requisito: 'Corte de junta a cada 2 m, perpendicular',
            metodo: 'trena',
            valor_padrao: 'Espaçamento 2 m',
            tolerancia: '± 5 cm',
            referencia_tecnica: '',
            critico: false,
          },
          {
            codigo: 'PA-03',
            requisito: 'Caimento em direção à sarjeta (2%)',
            metodo: 'nivel',
            valor_padrao: '2%',
            tolerancia: '± 0,3%',
            referencia_tecnica: '',
            critico: true,
          },
        ],
        'TER-AL-003': [
          {
            codigo: 'AL-01',
            requisito: 'Prumo e alinhamento das fiadas',
            metodo: 'prumo',
            valor_padrao: 'Desvio máx. 5 mm em 2 m',
            tolerancia: '—',
            referencia_tecnica: 'ABNT NBR 15270',
            critico: false,
          },
          {
            codigo: 'AL-02',
            requisito: 'Assentamento com argamassa plena (juntas cheias)',
            metodo: 'visual',
            valor_padrao: 'Juntas 10 mm',
            tolerancia: '± 2 mm',
            referencia_tecnica: '',
            critico: false,
          },
          {
            codigo: 'AL-03',
            requisito: 'Escoramento e amarração de paredes',
            metodo: 'visual',
            valor_padrao: 'A cada 3 fiadas',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: true,
          },
        ],
        'TER-RB-004': [
          {
            codigo: 'RB-01',
            requisito: 'Planeza da superfície (régua de 2 m)',
            metodo: 'esquadro',
            valor_padrao: 'Desvio máx. 3 mm',
            tolerancia: '—',
            referencia_tecnica: 'ABNT NBR 13755',
            critico: false,
          },
          {
            codigo: 'RB-02',
            requisito: 'Ausência de fissuras e ocos',
            metodo: 'visual',
            valor_padrao: 'Sem fissuras/ocos',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: true,
          },
        ],
        'TER-PI-005': [
          {
            codigo: 'PI-01',
            requisito: 'Nivelamento entre blocos intertravados',
            metodo: 'nivel',
            valor_padrao: 'Desvio máx. 3 mm com régua 3 m',
            tolerancia: '± 2 mm',
            referencia_tecnica: 'ABNT NBR 9781',
            critico: true,
          },
          {
            codigo: 'PI-02',
            requisito: 'Assentamento de junta de areia (enchimento completo)',
            metodo: 'visual',
            valor_padrao: 'Juntas preenchidas',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: false,
          },
          {
            codigo: 'PI-03',
            requisito: 'Contenção e bordadura perimetral executada',
            metodo: 'visual',
            valor_padrao: 'Bordadura em todo perímetro',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: true,
          },
        ],
        'TER-DR-006': [
          {
            codigo: 'DR-01',
            requisito: 'Diâmetro e caimento do tubo conforme projeto',
            metodo: 'nivel',
            valor_padrao: 'Caimento mín. 0,5%',
            tolerancia: '—',
            referencia_tecnica: 'ABNT NBR 10844',
            critico: true,
          },
          {
            codigo: 'DR-02',
            requisito: 'Caixas de visita com revestimento e tampa',
            metodo: 'visual',
            valor_padrao: 'Conforme projeto',
            tolerancia: '—',
            referencia_tecnica: '',
            critico: false,
          },
        ],
      }
      for (const codigo in fvsPadrao) {
        for (const item of fvsPadrao[codigo]) {
          novoRegistro(app, 'itens_fvs_padrao', { servico: criados[codigo], ...item })
        }
      }
      console.log('[0013] seed: itens de FVS padrão inseridos.')

      // Contrato de exemplo + itens da planilha contratual
      if (app.countRecords('contratos') === 0) {
        let obraId = ''
        try {
          const alvo = app.findFirstRecordByFilter('obras', "nome ~ 'Intertravado'")
          obraId = alvo.id
        } catch (_) {
          const primeiras = app.findRecordsByFilter('obras', '', '-created', 1, 0)
          obraId = primeiras[0] ? primeiras[0].id : ''
        }
        if (obraId) {
          const empreiteiros = app.findRecordsByFilter('empreiteiros', '', 'created', 10, 0)
          const empId = empreiteiros[0] ? empreiteiros[0].id : ''
          if (empId) {
            const contrato = novoRegistro(app, 'contratos', {
              numero: 'CT-001/2025',
              obra: obraId,
              empreiteiro: empId,
              data_assinatura: '2025-03-10 00:00:00.000Z',
              vigencia_inicio: '2025-03-15 00:00:00.000Z',
              vigencia_fim: '2025-12-15 00:00:00.000Z',
              objeto:
                'Execução de pavimentação intertravada, meio-fio e passeio em concreto — obra de exemplo.',
              forma_medicao: 'Mensal',
              retencao_tecnica: 5,
              valor_total: 0,
              ativo: true,
            })
            let total = 0
            const num = { 'TER-PI-005': '01', 'TER-MF-001': '02', 'TER-PA-002': '03' }
            const qtd = { 'TER-PI-005': 1200, 'TER-MF-001': 450, 'TER-PA-002': 300 }
            for (const codigo in num) {
              const preco = precos[codigo]
              const subtotal = qtd[codigo] * preco
              total += subtotal
              novoRegistro(app, 'itens_contrato', {
                contrato: contrato.id,
                servico: criados[codigo],
                item: num[codigo],
                codigo_servico: codigo,
                descricao: seedServicos.find((s) => s.codigo === codigo).descricao,
                unidade: seedServicos.find((s) => s.codigo === codigo).unidade,
                quantidade: qtd[codigo],
                preco_unitario: preco,
              })
            }
            contrato.set('valor_total', total)
            app.save(contrato)
            console.log(
              '[0013] seed: contrato CT-001/2025 com 3 itens inserido (total ' +
                total.toFixed(2) +
                ').',
            )

            // Medição de teste com FVS aprovada correspondente
            const fvsRec = novoRegistro(app, 'fvs', {
              contrato: contrato.id,
              servico: criados['TER-PI-005'],
              local: 'Obra de exemplo — frente 1',
              data: '2025-04-05 00:00:00.000Z',
              inspetor: 'Eng. responsável da obra',
              resultado: 'Aprovada',
              qtd_inspecionada: 600,
              qtd_aprovada: 600,
              observacao: 'FVS de rotina — nenhum item reprovado.',
            })
            const padroes = app.findRecordsByFilter(
              'itens_fvs_padrao',
              'servico = "' + criados['TER-PI-005'] + '"',
              '',
              20,
              0,
            )
            for (const p of padroes) {
              novoRegistro(app, 'itens_fvs', {
                fvs: fvsRec.id,
                codigo: p.getString('codigo'),
                requisito: p.getString('requisito'),
                metodo: p.getString('metodo'),
                critico: p.getBool('critico'),
                resultado: 'Conforme',
                valor_medido: p.getString('valor_padrao'),
                observacao: '',
              })
            }
            const itensDoContrato = app.findRecordsByFilter(
              'itens_contrato',
              'contrato = "' + contrato.id + '" && codigo_servico = "TER-PI-005"',
              '',
              5,
              0,
            )
            if (itensDoContrato[0]) {
              const med = novoRegistro(app, 'medicoes_terceirizados', {
                numero: 'MED-001/2025',
                contrato: contrato.id,
                obra: obraId,
                empreiteiro: empId,
                periodo: 'Abril/2025',
                data: '2025-04-30 00:00:00.000Z',
                vencimento: '2025-05-15 00:00:00.000Z',
                status: 'Rascunho',
                retencao_tecnica: 5,
                valor_total: 600 * precos['TER-PI-005'],
                observacao: 'Medição de teste — FVS MED-001/2025 aprovada.',
              })
              novoRegistro(app, 'itens_medicao_terc', {
                medicao: med.id,
                item_contrato: itensDoContrato[0].id,
                qtd_medida: 600,
                preco_unitario: precos['TER-PI-005'],
              })
              console.log('[0013] seed: medição MED-001/2025 de teste inserida.')
            }
          }
        }
      }
    }
  },
  (app) => {
    const nomes = [
      'itens_medicao_terc',
      'medicoes_terceirizados',
      'itens_fvs',
      'fvs',
      'itens_contrato',
      'contratos',
      'itens_fvs_padrao',
      'servicos_catalogo',
      'documentos_empreiteiro',
      'empreiteiros',
    ]
    for (const n of nomes) {
      try {
        const col = app.findCollectionByNameOrId(n)
        app.delete(col)
      } catch (_) {}
    }
  },
)
