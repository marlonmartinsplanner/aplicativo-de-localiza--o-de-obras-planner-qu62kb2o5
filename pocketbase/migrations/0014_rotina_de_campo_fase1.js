// Migração 0014 — FASE 1 das Diretrizes 2026 — ROTINA DE CAMPO.
//
// Cria as coleções dos novos módulos:
//   perfis (papéis por e-mail), colaboradores, integracoes, temas_dds,
//   dds, presencas_dds, aprs, epis, epis_inspecao, acidentes, ocorrencias,
//   rdos, config_rdo (JSON estruturado), rotinas_prazo (parâmetros do motor
//   de cobrança), log_auditoria.
// Todas com acesso a usuários logados (@request.auth.id != ''), índices nos
// campos usados em filtro/sort e created/updated autodate.
//
// Seed idempotente (guard isEmpty): papéis por e-mail (usuários já existem no
// auth — cria só o que falta), 14 temas de DDS da empresa, atividades críticas
// de APR, parâmetros do motor de prazos e colaboradores/registros de exemplo
// amarrados às 2 obras já existentes.
// Rodar de novo NÃO duplica nada.

const AUTH = "@request.auth.id != ''"

function criarColecao(app, def) {
  try {
    return app.findCollectionByNameOrId(def.name)
  } catch (_) {
    const col = new Collection(def)
    app.save(col)
    console.log('[0014] coleção ' + def.name + ' criada.')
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

/** Guard isEmpty: popula a coleção só se ainda estiver vazia. */
function colecaoVazia(app, nome) {
  try {
    return app.countRecords(nome) === 0
  } catch (_) {
    return false
  }
}

/** Procura usuário do auth pelo e-mail (sem lançar quando não existe). */
function buscarUsuario(app, email) {
  try {
    return app.findAuthRecordByEmail('_pb_users_auth_', email)
  } catch (_) {
    return null
  }
}

const DATA_20XX = (d, h) => d + 'T' + (h || '12:00:00') + '.000Z'

migrate(
  (app) => {
    const idObras = app.findCollectionByNameOrId('obras').id
    const idEmpreiteiros = app.findCollectionByNameOrId('empreiteiros').id

    // ------------------------------------------------------------------
    // 1. SCHEMA
    // ------------------------------------------------------------------
    const colPerfis = criarColecao(app, {
      name: 'perfis',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'email', type: 'email', required: true },
        {
          name: 'papel',
          type: 'select',
          values: [
            'Diretoria',
            'Coordenação',
            'Engenheiro',
            'Técnico',
            'Mestre',
            'Segurança',
            'Compras',
            'Financeiro',
            'Jurídico',
            'RH',
          ],
          required: true,
          maxSelect: 1,
        },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_perfis_email ON perfis (email)'],
    })

    const colColaboradores = criarColecao(app, {
      name: 'colaboradores',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'cpf', type: 'text', required: true, max: 20 },
        {
          name: 'empresa',
          type: 'select',
          values: ['Própria', 'Empreiteiro'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'empreiteiro',
          type: 'relation',
          collectionId: idEmpreiteiros,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'funcao', type: 'text', required: true, max: 120 },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_colaboradores_cpf ON colaboradores (cpf)'],
    })

    const colIntegracoes = criarColecao(app, {
      name: 'integracoes',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: colColaboradores.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'data', type: 'date', required: true },
        { name: 'instrutor', type: 'text', required: true, max: 200 },
        { name: 'conteudo', type: 'editor', maxSize: 200000 },
        { name: 'assinatura', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_integracoes_colab ON integracoes (colaborador)'],
    })

    const colTemasDds = criarColecao(app, {
      name: 'temas_dds',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'tema', type: 'text', required: true, max: 200 },
        {
          name: 'categoria',
          type: 'select',
          values: ['Geral', 'Altura', 'Elétrico', 'Máquinas e ferramentas', 'Saúde', 'EPI'],
          required: true,
          maxSelect: 1,
        },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_temas_dds_tema ON temas_dds (tema)'],
    })

    const colDds = criarColecao(app, {
      name: 'dds',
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
        { name: 'data', type: 'date', required: true },
        {
          name: 'tema',
          type: 'relation',
          collectionId: colTemasDds.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'condutor', type: 'text', required: true, max: 200 },
        { name: 'duracao_min', type: 'number' },
        // "foto obrigatória" é validada no formulário (seed não anexa arquivo)
        {
          name: 'foto',
          type: 'file',
          maxSelect: 3,
          maxSize: 8388608,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'sugestoes', type: 'editor', maxSize: 100000 },
        { name: 'sugestoes_avaliar', type: 'bool', required: false },
        { name: 'encaminhada_para', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_dds_obra_data ON dds (obra, data)'],
    })

    const colPresencas = criarColecao(app, {
      name: 'presencas_dds',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'dds',
          type: 'relation',
          collectionId: colDds.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'empresa', type: 'text', max: 200 },
        { name: 'assinatura', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_presencas_dds ON presencas_dds (dds)'],
    })

    const colAprs = criarColecao(app, {
      name: 'aprs',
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
        {
          name: 'atividade_critica',
          type: 'select',
          values: [
            'Trabalho em altura',
            'Escavação e valas',
            'Içamento',
            'Eletricidade',
            'Espaço confinado',
            'Demolição',
            'Máquinas pesadas',
          ],
          required: true,
          maxSelect: 1,
        },
        { name: 'etapas', type: 'editor', maxSize: 200000 },
        { name: 'riscos', type: 'editor', maxSize: 200000 },
        { name: 'medidas_controle', type: 'editor', maxSize: 200000 },
        { name: 'epi_epc', type: 'text', max: 500 },
        { name: 'responsaveis', type: 'text', max: 500 },
        { name: 'assinaturas', type: 'text', max: 500 },
        {
          name: 'status',
          type: 'select',
          values: ['Em elaboração', 'Aprovada', 'Reprovada'],
          required: true,
          maxSelect: 1,
        },
        { name: 'data', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_aprs_obra ON aprs (obra)'],
    })

    const colEpis = criarColecao(app, {
      name: 'epis',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: colColaboradores.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'epi', type: 'text', required: true, max: 200 },
        { name: 'ca', type: 'text', required: true, max: 20 },
        { name: 'validade', type: 'date' },
        { name: 'quantidade', type: 'number' },
        { name: 'data_entrega', type: 'date', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_epis_colab ON epis (colaborador)'],
    })

    const colEpisInsp = criarColecao(app, {
      name: 'epis_inspecao',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'epi',
          type: 'relation',
          collectionId: colEpis.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'local', type: 'text', max: 300 },
        { name: 'data', type: 'date', required: true },
        { name: 'inspetor', type: 'text', required: true, max: 200 },
        {
          name: 'resultado',
          type: 'select',
          values: ['Conforme', 'Não conforme'],
          required: true,
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', max: 600 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_epis_inspecao ON epis_inspecao (epi)'],
    })

    const colAcidentes = criarColecao(app, {
      name: 'acidentes',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'tipo',
          type: 'select',
          values: ['Acidente', 'Incidente', 'Quase acidente'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'data', type: 'date', required: true },
        { name: 'descricao', type: 'editor', maxSize: 200000, required: true },
        { name: 'comunicado_rh', type: 'bool', required: false },
        { name: 'comunicado_rh_em', type: 'date' },
        { name: 'notificada_diretoria', type: 'bool', required: false },
        { name: 'notificada_sst', type: 'bool', required: false },
        { name: 'investigacao', type: 'editor', maxSize: 200000 },
        { name: 'plano_acao', type: 'editor', maxSize: 200000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_acidentes_obra ON acidentes (obra)'],
    })

    const colOcorrencias = criarColecao(app, {
      name: 'ocorrencias',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'numero', type: 'text', required: true, max: 20 },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          required: true,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'data', type: 'date', required: true },
        { name: 'solicitante', type: 'text', required: true, max: 200 },
        {
          name: 'vinculo',
          type: 'select',
          values: [
            'Colaborador',
            'Empreiteiro',
            'Fiscalização',
            'Morador',
            'Concessionária',
            'Outro',
          ],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'tipo',
          type: 'select',
          values: [
            'Reclamação',
            'Dano a terceiro',
            'Interferência',
            'Solicitação da fiscalização',
            'Segurança',
            'Ambiental',
            'Outro',
          ],
          required: true,
          maxSelect: 1,
        },
        { name: 'descricao', type: 'editor', maxSize: 200000, required: true },
        { name: 'relato', type: 'editor', maxSize: 200000 },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 5,
          maxSize: 8388608,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'parecer_tecnico', type: 'editor', maxSize: 200000 },
        { name: 'providencias', type: 'editor', maxSize: 200000 },
        { name: 'prazo', type: 'date' },
        { name: 'responsavel', type: 'text', max: 200 },
        {
          name: 'status',
          type: 'select',
          values: ['Aberta', 'Em andamento', 'Encerrada'],
          required: true,
          maxSelect: 1,
        },
        { name: 'visto_engenharia', type: 'bool', required: false },
        { name: 'visto_diretoria', type: 'bool', required: false },
        { name: 'vista_engenharia_em', type: 'date' },
        { name: 'vista_diretoria_em', type: 'date' },
        { name: 'enviada_diretoria', type: 'bool', required: false },
        { name: 'motivo_encaminhamento', type: 'text', max: 300 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_ocorrencias_numero ON ocorrencias (numero)'],
    })

    const colRdos = criarColecao(app, {
      name: 'rdos',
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
        { name: 'data', type: 'date', required: true },
        {
          name: 'condicao_dia',
          type: 'select',
          values: ['Trabalhável', 'Parcialmente trabalhável', 'Impraticável'],
          required: true,
          maxSelect: 1,
        },
        {
          name: 'clima_manha',
          type: 'select',
          values: ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento'],
          required: true,
          maxSelect: 1,
        },
        { name: 'chuva_manha_mm', type: 'number' },
        {
          name: 'clima_tarde',
          type: 'select',
          values: ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento'],
          required: true,
          maxSelect: 1,
        },
        { name: 'chuva_tarde_mm', type: 'number' },
        {
          name: 'clima_noite',
          type: 'select',
          values: ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento'],
          required: true,
          maxSelect: 1,
        },
        { name: 'chuva_noite_mm', type: 'number' },
        // Efetivo: JSON [{nome, empresa, funcao, integrado, quantidade, bloqueado}] ou [{obra_ou_grupo, qtd}]
        { name: 'efetivo_proprio', type: 'json', maxSize: 2000000 },
        { name: 'efetivo_empreiteiro', type: 'json', maxSize: 2000000 },
        { name: 'equipamentos', type: 'editor', maxSize: 200000 },
        { name: 'servicos_producao', type: 'editor', maxSize: 400000 },
        { name: 'materiais_recebidos', type: 'editor', maxSize: 200000 },
        { name: 'concretagens', type: 'editor', maxSize: 200000 },
        // Visitas de fiscalização: JSON [{data, presentes, orientacoes, prazo}]
        { name: 'visitas_fiscalizacao', type: 'json', maxSize: 400000 },
        { name: 'ocorrencias_rdo', type: 'editor', maxSize: 200000 },
        {
          name: 'dds_realizado',
          type: 'relation',
          collectionId: colDds.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 8,
          maxSize: 8388608,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'assinatura_engenheiro', type: 'text', required: true, max: 200 },
        { name: 'fechado', type: 'bool', required: false },
        { name: 'adendo', type: 'editor', maxSize: 200000 },
        { name: 'adendo_autor', type: 'text', max: 200 },
        { name: 'adendo_em', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_rdos_obra_data ON rdos (obra, data)'],
    })

    const colRotinas = criarColecao(app, {
      name: 'rotinas_prazo',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'codigo', type: 'text', required: true, max: 60 },
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'descricao', type: 'text', max: 400 },
        // Parâmetros configuráveis do motor de cobrança (nada fixo no código)
        { name: 'prazo_valor', type: 'number' },
        {
          name: 'prazo_unidade',
          type: 'select',
          values: ['horas', 'horas_uteis', 'dias', 'turno', 'dia_semana'],
          required: true,
          maxSelect: 1,
        },
        { name: 'escala_para', type: 'text', max: 200 },
        { name: 'responsavel', type: 'text', max: 200 },
        { name: 'acao_atraso', type: 'text', max: 400 },
        {
          name: 'validacao_pendente',
          type: 'select',
          values: ['nenhuma', 'Contador', 'Jurídico', 'Engenheiro'],
          required: true,
          maxSelect: 1,
        },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_rotinas_codigo ON rotinas_prazo (codigo)'],
    })

    const colConfigRdo = criarColecao(app, {
      name: 'config_rdo',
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
          cascadeDelete: true,
        },
        // Frentes de serviço do dia (nome, responsável, atividade crítica, APR vinculada)
        { name: 'frentes', type: 'json', maxSize: 400000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_config_rdo_obra ON config_rdo (obra)'],
    })

    criarColecao(app, {
      name: 'log_auditoria',
      type: 'base',
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'modulo', type: 'text', required: true, max: 80 },
        { name: 'colecao', type: 'text', max: 80 },
        { name: 'registro_id', type: 'text', max: 40 },
        {
          name: 'acao',
          type: 'select',
          values: ['criar', 'editar', 'excluir', 'adendo', 'aprovar', 'encaminhar'],
          required: true,
          maxSelect: 1,
        },
        { name: 'quem', type: 'text', required: true, max: 200 },
        { name: 'quem_email', type: 'text', max: 200 },
        { name: 'o_que', type: 'text', max: 400 },
        { name: 'valor_anterior', type: 'text', max: 600 },
        { name: 'valor_novo', type: 'text', max: 600 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_log_modulo ON log_auditoria (modulo, created)'],
    })

    // ------------------------------------------------------------------
    // 2. SEED — idempotente (guard isEmpty por coleção)
    // ------------------------------------------------------------------

    // Papéis: usuários já existem no auth; cria o perfil só quando o e-mail existe
    const papaisSeed = [
      {
        nome: 'Marlon Martins',
        email: 'marlon_martins@construtoraplanner.com.br',
        papel: 'Diretoria',
      },
      {
        nome: 'Francisco (Coordenação)',
        email: 'francisco@construtoraplanner.com.br',
        papel: 'Coordenação',
      },
      {
        nome: 'Douglas (Engenheiro)',
        email: 'douglas@construtoraplanner.com.br',
        papel: 'Engenheiro',
      },
      { nome: 'Thais (Engenheira)', email: 'thais@construtoraplanner.com.br', papel: 'Engenheiro' },
      {
        nome: 'Marcos (Engenheiro)',
        email: 'marcos@construtoraplanner.com.br',
        papel: 'Engenheiro',
      },
      { nome: 'Henrique (Técnico)', email: 'henrique@construtoraplanner.com.br', papel: 'Técnico' },
      { nome: 'Rafael (Técnico)', email: 'rafael@construtoraplanner.com.br', papel: 'Técnico' },
      { nome: 'Fernando (Mestre)', email: 'fernando@construtoraplanner.com.br', papel: 'Mestre' },
      { nome: 'Xavier (Mestre)', email: 'xavier@construtoraplanner.com.br', papel: 'Mestre' },
      {
        nome: 'Marcos Paulo (Mestre)',
        email: 'marcospaulo@construtoraplanner.com.br',
        papel: 'Mestre',
      },
      { nome: 'Hélio (Mestre)', email: 'helio@construtoraplanner.com.br', papel: 'Mestre' },
      { nome: 'Bilu (Mestre)', email: 'bilu@construtoraplanner.com.br', papel: 'Mestre' },
    ]
    if (colecaoVazia(app, 'perfis')) {
      let criados = 0
      for (const p of papaisSeed) {
        if (buscarUsuario(app, p.email)) {
          novoRegistro(app, 'perfis', { ...p, ativo: true })
          criados++
        }
      }
      console.log('[0014] seed: ' + criados + ' perfis criados (e-mails existentes no auth).')
    }

    // Temas de DDS da empresa (carga inicial do usuário)
    const temasSeed = [
      { tema: 'Riscos na construção civil', categoria: 'Geral' },
      { tema: 'Queda de materiais', categoria: 'Geral' },
      { tema: 'Dermatoses', categoria: 'Saúde' },
      { tema: 'Queda de nível e andaimes', categoria: 'Altura' },
      { tema: 'Trabalho em altura', categoria: 'Altura' },
      { tema: 'Choque elétrico e "gambiarras"', categoria: 'Elétrico' },
      { tema: 'Serra circular e coifa', categoria: 'Máquinas e ferramentas' },
      {
        tema: 'Sinalização e bloqueio de equipamentos em manutenção',
        categoria: 'Máquinas e ferramentas',
      },
      { tema: 'Ferramentas', categoria: 'Máquinas e ferramentas' },
      { tema: 'Fundações e escavações', categoria: 'Geral' },
      { tema: 'Madeiras com pregos', categoria: 'Saúde' },
      { tema: 'EPIs', categoria: 'EPI' },
      { tema: 'Capacete', categoria: 'EPI' },
      { tema: 'Proteção dos olhos', categoria: 'EPI' },
    ]
    if (colecaoVazia(app, 'temas_dds')) {
      for (const t of temasSeed) novoRegistro(app, 'temas_dds', { ...t, ativo: true })
      console.log('[0014] seed: ' + temasSeed.length + ' temas de DDS inseridos.')
    }

    // Parâmetros configuráveis do motor de prazos (seção 2 das Diretrizes 2026)
    const rotinasSeed = [
      {
        codigo: 'RDO_DIARIO',
        nome: 'RDO diário',
        descricao: 'RDO enviado até as 10h do dia seguinte.',
        prazo_valor: 10,
        prazo_unidade: 'horas',
        escala_para: 'Coordenação',
        responsavel: 'Engenheiro da obra',
        acao_atraso: '1º dia: alerta ao engenheiro da obra. 2º dia: escala para a Coordenação.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'DDS_DIARIO',
        nome: 'DDS diário',
        descricao: 'DDS antes do início das atividades.',
        prazo_valor: 1,
        prazo_unidade: 'turno',
        escala_para: 'Coordenação',
        responsavel: 'Mestre/Técnico de segurança',
        acao_atraso: 'Frente com status "sem DDS" no painel da obra.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'APR_CRITICA',
        nome: 'APR antes de atividade crítica',
        descricao: 'APR aprovada antes de liberar qualquer frente com atividade crítica.',
        prazo_valor: 1,
        prazo_unidade: 'turno',
        escala_para: 'Coordenação',
        responsavel: 'Engenheiro da obra',
        acao_atraso: 'Bloqueia a liberação da frente.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'PLANEJAMENTO_SEMANAL',
        nome: 'Planejamento semanal',
        descricao: 'Planejamento semanal toda sexta-feira.',
        prazo_valor: 5,
        prazo_unidade: 'dia_semana',
        escala_para: 'Coordenação',
        responsavel: 'Engenheiro da obra',
        acao_atraso: 'Atraso → alerta à Coordenação no sábado.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'MATERIAL_72H',
        nome: 'Solicitação de material',
        descricao: 'Pedido com antecedência mínima de 72 horas úteis.',
        prazo_valor: 72,
        prazo_unidade: 'horas_uteis',
        escala_para: 'Compras',
        responsavel: 'Engenheiro/Mestre',
        acao_atraso: 'Pedido marcado como EMERGENCIAL com justificativa obrigatória.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'RESPOSTA_TECNICA',
        nome: 'Resposta técnica interna',
        descricao: 'Resposta a solicitação técnica em até 48 horas.',
        prazo_valor: 48,
        prazo_unidade: 'horas',
        escala_para: 'Coordenação',
        responsavel: 'Engenheiro responsável',
        acao_atraso: 'Escala para a Coordenação.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'ACIDENTE_RH',
        nome: 'Comunicação de acidente ao RH',
        descricao: 'Comunicação IMEDIATA ao RH em caso de acidente.',
        prazo_valor: 0,
        prazo_unidade: 'horas',
        escala_para: 'Diretoria',
        responsavel: 'Todos',
        acao_atraso: 'Acidente sem comunicação imediata = não conformidade SST.',
        validacao_pendente: 'nenhuma',
        ativo: true,
      },
      {
        codigo: 'FISCALIZACAO_RDO',
        nome: 'Visita da fiscalização no RDO',
        descricao: 'Visita da fiscalização registrada no RDO do MESMO DIA.',
        prazo_valor: 24,
        prazo_unidade: 'horas',
        escala_para: 'Diretoria',
        responsavel: 'Engenheiro da obra',
        acao_atraso: 'Visita registrada após 24h escala à Diretoria.',
        validacao_pendente: 'Engenheiro',
        ativo: true,
      },
    ]
    if (colecaoVazia(app, 'rotinas_prazo')) {
      for (const r of rotinasSeed) novoRegistro(app, 'rotinas_prazo', r)
      console.log('[0014] seed: ' + rotinasSeed.length + ' rotinas de prazo inseridas.')
    }

    // Atividades críticas de APR (lista configurável — espelha o select da coleção aprs)
    if (colecaoVazia(app, 'config_rdo')) {
      console.log('[0014] seed: config_rdo deixada vazia (cada obra cadastra suas frentes).')
    }

    // Colaboradores + registros de exemplo (amarrados às obras existentes)
    const obras = app.findRecordsByFilter('obras', '', '-created', 2, 0)
    if (obras.length === 0) {
      console.log('[0014] seed: nenhuma obra encontrada — exemplos pulados.')
      return
    }
    const obra1 = obras[0].id
    const obra2 = obras.length > 1 ? obras[1].id : obra1

    if (colecaoVazia(app, 'colaboradores')) {
      const colabsSeed = [
        {
          nome: 'Antônio Carlos Souza',
          cpf: '111.444.777-35',
          empresa: 'Própria',
          funcao: 'Carpinteiro',
          ativo: true,
        },
        {
          nome: 'João Batista Oliveira',
          cpf: '529.982.247-25',
          cpfEmp: true,
          empresa: 'Empreiteiro',
          funcao: 'Servente',
          ativo: true,
        },
        {
          nome: 'Rita de Cássia Lima',
          cpf: '123.456.789-09',
          empresa: 'Própria',
          funcao: 'Eletricista',
          ativo: true,
        },
        {
          nome: 'Sebastião Alves Rocha',
          cpf: '987.654.321-00',
          empresa: 'Própria',
          funcao: 'Operador de betoneira',
          ativo: true,
        },
      ]
      const criados = []
      for (const c of colabsSeed) {
        const rec = novoRegistro(app, 'colaboradores', {
          nome: c.nome,
          cpf: c.cpf,
          empresa: c.empresa,
          funcao: c.funcao,
          ativo: c.ativo,
        })
        criados.push(rec)
      }

      // Empreiteiro exemplo: vincula o colaborador PJ ao primeiro empreiteiro seed
      let empId = ''
      try {
        const emp = app.findFirstRecordByFilter('empreiteiros', '', '-created', 1, 0)
        if (emp) {
          criados[1].set('empreiteiro', emp.id)
          app.save(criados[1])
        }
      } catch (_) {}

      // Integração: 3 registrados, 1 SEM (João) → aparece BLOQUEADO no efetivo
      for (const c of criados) {
        if (c.getString('nome').includes('João')) continue // sem integração = bloqueado
        novoRegistro(app, 'integracoes', {
          colaborador: c.id,
          data: '2025-01-10T12:00:00.000Z',
          instrutor: 'Henrique (Técnico de segurança)',
          conteudo:
            'Integração de segurança: riscos da obra, rotas de fuga, EPIs obrigatórios, procedimentos de emergência.',
          assinatura: c.getString('nome'),
        })
      }
      console.log('[0014] seed: 4 colaboradores (1 sem integração → bloqueado) + 3 integrações.')

      // EPIs entregues (com CA e validade) — 1 vencido para o alerta
      novoRegistro(app, 'epis', {
        colaborador: criados[0].id,
        obra: obra1,
        epi: 'Capacete classe B',
        ca: '39061',
        validade: '2027-06-30T12:00:00.000Z',
        quantidade: 1,
        data_entrega: '2025-01-11T12:00:00.000Z',
      })
      novoRegistro(app, 'epis', {
        colaborador: criados[2].id,
        obra: obra1,
        epi: 'Protetor facial acrílico',
        ca: '14089',
        validade: '2025-01-01T12:00:00.000Z',
        quantidade: 1,
        data_entrega: '2025-01-11T12:00:00.000Z',
      })
      console.log('[0014] seed: 2 entregas de EPI (1 com validade vencida).')
    }

    // DDS de exemplo (ontem) — com participantes e foto pendente de upload manual
    if (colecaoVazia(app, 'dds')) {
      const temas = app.findRecordsByFilter('temas_dds', 'tema = "Trabalho em altura"', '', 1, 0)
      if (temas[0]) {
        const ontem = new Date()
        ontem.setDate(ontem.getDate() - 1)
        const ddsRec = novoRegistro(app, 'dds', {
          obra: obra1,
          data: ontem.toISOString(),
          tema: temas[0].id,
          condutor: 'Henrique (Técnico de segurança)',
          duracao_min: 10,
          sugestoes: 'Equipe pediu caixa de areia adicional na frente 2.',
          sugestoes_avaliar: true,
          encaminhada_para: 'Compras',
        })
        novoRegistro(app, 'presencas_dds', {
          dds: ddsRec.id,
          nome: 'Antônio Carlos Souza',
          empresa: 'Própria',
          assinatura: 'Antônio C. Souza',
        })
        console.log('[0014] seed: DDS de exemplo com 1 participante.')
      }
    }

    // APR aprovada de exemplo (obra 1)
    if (colecaoVazia(app, 'aprs')) {
      novoRegistro(app, 'aprs', {
        obra: obra1,
        atividade_critica: 'Escavação e valas',
        etapas:
          '1. Sondagem e sinalização da área\n2. Abertura com escoramento\n3. Inspeção diária das valas',
        riscos: 'Sepultamento, queda de pessoas e máquinas, interferência com redes enterradas.',
        medidas_controle:
          'Escoramento, sinalização, escada a cada 7,5 m, inspeção antes de cada turno.',
        epi_epc: 'EPI: capacete, botina, luvas. EPC: sinalização, escoramento, barreira.',
        responsaveis: 'Eng. responsável da obra; Mestre de campo',
        assinaturas: 'Eng. responsável da obra',
        status: 'Aprovada',
        data: '2025-02-01T12:00:00.000Z',
      })
      console.log('[0014] seed: APR de exemplo (Escavação e valas, aprovada).')
    }

    // Ocorrência de exemplo: 000100 (encaminhada à Diretoria — envolve concessionária)
    if (colecaoVazia(app, 'ocorrencias')) {
      novoRegistro(app, 'ocorrencias', {
        numero: '000100',
        obra: obra1,
        data: '2025-02-15T08:30:00.000Z',
        solicitante: 'Morador Sr. Geraldo',
        vinculo: 'Morador',
        tipo: 'Interferência',
        descricao:
          'Trânsito de caminhões na Rua das Acácias após fechamento de via pela concessionária de água.',
        relato: 'Frente de obra parcialmente interditada; morador pediu cronograma de horários.',
        parecer_tecnico: '',
        providencias: 'Aguardando retorno da concessionária — prazo 5 dias úteis.',
        prazo: '2025-02-22T12:00:00.000Z',
        responsavel: 'Eng. responsável da obra',
        status: 'Aberta',
        vista_engenharia_em: '2025-02-15T12:00:00.000Z',
        enviada_diretoria: true,
        motivo_encaminhamento:
          'Envolvimento de órgão/concessionária pública — encaminhamento automático à Diretoria.',
      })
      console.log('[0014] seed: ocorrência 000100 de exemplo.')
    }
  },
  (app) => {
    const nomes = [
      'config_rdo',
      'log_auditoria',
      'rotinas_prazo',
      'rdos',
      'ocorrencias',
      'acidentes',
      'epis_inspecao',
      'epis',
      'aprs',
      'presencas_dds',
      'dds',
      'temas_dds',
      'integracoes',
      'colaboradores',
      'perfis',
    ]
    for (const n of nomes) {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    }
  },
)
