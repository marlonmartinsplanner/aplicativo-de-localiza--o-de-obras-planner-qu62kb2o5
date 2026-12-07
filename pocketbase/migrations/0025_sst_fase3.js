// Migração 0025 — SST FASE 3 (gestão): treinamentos (catálogo + turmas),
// saúde ocupacional (ASO + atestados), ocorrências/acidentes/CAT, CIPA,
// documentação legal da obra e parâmetros de KPIs.
//
// NOTAS (padrão 0022/0024):
//  - todo o corpo fica DENTRO do migrate (runtime goja);
//  - regras duras (CID exige consentimento, sync do semáforo com ASO/turma
//    concluída, imutabilidade de ocorrência fechada, prazo da CAT) vivem no
//    sst.pb.js — nada de lógica de negócio aqui;
//  - seed idempotente: procura pela chave única antes de criar;
//  - carga horária/periodicidade dos seeds ficam marcadas "validar com
//    responsável técnico" — parametrizáveis na aba correspondente.

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"
    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]
    function JSONF(nome, max) {
      return [{ name: nome, type: 'json', maxSize: max }]
    }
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
      console.log('[0025] coleção ' + nome + ' criada.')
      return col
    }

    const idObras = app.findCollectionByNameOrId('obras').id
    const idColab = existente('sst_colaborador')?.id || ''
    const idTurma = existente('sst_turma_treinamento')?.id || ''

    // 1) sst_treinamento — catálogo parametrizável --------------------------------
    criarSeNaoExiste('sst_treinamento', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'norma', type: 'text', max: 40 },
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'carga_padrao_horas', type: 'number', min: 0 },
        { name: 'periodicidade_meses', type: 'number', min: 0 },
        {
          name: 'modalidade',
          type: 'select',
          values: ['Presencial', 'EAD', 'Híbrido'],
          maxSelect: 1,
        },
        { name: 'conteudo_padrao', type: 'text', max: 5000 },
        { name: 'fonte', type: 'text', max: 200 },
        { name: 'ativo', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_trein_nome ON sst_treinamento (nome)'],
    })

    // 2) sst_turma_treinamento ------------------------------------------------------
    criarSeNaoExiste('sst_turma_treinamento', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        {
          name: 'treinamento',
          type: 'relation',
          collectionId: existente('sst_treinamento')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'codigo', type: 'text', max: 40 },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'data_inicio', type: 'date', required: true },
        { name: 'data_fim', type: 'date' },
        { name: 'carga_horas', type: 'number', min: 0 },
        { name: 'instrutor', type: 'text', max: 200 },
        { name: 'instrutor_qualificacao', type: 'text', max: 300 },
        { name: 'responsavel_tecnico', type: 'text', max: 200 },
        { name: 'responsavel_registro', type: 'text', max: 120 },
        { name: 'conteudo', type: 'text', max: 5000 },
        ...JSONF('presencas', 400000),
        {
          name: 'status',
          type: 'select',
          values: ['Planejada', 'Em andamento', 'Concluída', 'Cancelada'],
          maxSelect: 1,
        },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_turma_obra ON sst_turma_treinamento (obra, data_inicio)'],
    })

    // 3) sst_aso — saúde ocupacional ------------------------------------------------
    criarSeNaoExiste('sst_aso', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: idColab,
          required: true,
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        {
          name: 'tipo',
          type: 'select',
          values: [
            'Admissional',
            'Periódico',
            'Retorno ao trabalho',
            'Mudança de risco',
            'Demissional',
          ],
          maxSelect: 1,
        },
        { name: 'data', type: 'date', required: true },
        { name: 'validade', type: 'date' },
        { name: 'medico', type: 'text', max: 200 },
        { name: 'crm', type: 'text', max: 40 },
        {
          name: 'resultado',
          type: 'select',
          values: ['Apto', 'Apto com restrição', 'Inapto'],
          maxSelect: 1,
        },
        // aptidões específicas: [{ especialidade, apto, obs }]
        ...JSONF('aptidoes', 100000),
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_aso_colab ON sst_aso (colaborador, data)'],
    })

    // 4) sst_atestado — atestados/afastamentos (CID restrito ao perfil Saúde) -------
    criarSeNaoExiste('sst_atestado', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: idColab,
          required: true,
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        { name: 'data_inicio', type: 'date', required: true },
        { name: 'data_fim', type: 'date' },
        { name: 'dias', type: 'number', min: 0 },
        {
          name: 'tipo',
          type: 'select',
          values: ['Atestado médico', 'Afastamento INSS', 'Acidente de trabalho'],
          maxSelect: 1,
        },
        { name: 'cid', type: 'text', max: 20 },
        { name: 'consentimento', type: 'bool' },
        {
          name: 'laudo',
          type: 'file',
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
        },
        { name: 'observacao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_atest_colab ON sst_atestado (colaborador, data_inicio)'],
    })

    // 5) sst_ocorrencia — quase-acidente, incidente, acidente, doença ocupacional ---
    criarSeNaoExiste('sst_ocorrencia', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        { name: 'hora', type: 'text', max: 10 },
        {
          name: 'tipo',
          type: 'select',
          values: [
            'Quase-acidente',
            'Incidente',
            'Acidente sem afastamento',
            'Acidente com afastamento',
            'Doença ocupacional',
          ],
          maxSelect: 1,
        },
        { name: 'local', type: 'text', max: 300 },
        { name: 'descricao', type: 'text', max: 5000 },
        // envolvidos/testemunhas: [{ nome, funcao, matricula }]
        ...JSONF('envolvidos', 200000),
        ...JSONF('testemunhas', 200000),
        { name: 'parte_corpo', type: 'text', max: 200 },
        { name: 'agente_causador', type: 'text', max: 200 },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'colaborador', type: 'relation', collectionId: idColab, maxSelect: 1 },
        { name: 'dias_perdidos', type: 'number', min: 0 },
        { name: 'cat_gerada', type: 'bool' },
        { name: 'cat_data', type: 'date' },
        { name: 'cat_protocolo', type: 'text', max: 60 },
        { name: 'cat_prazo_limite', type: 'date' },
        // investigação 5 porquês: [{ porque, resposta }]
        ...JSONF('investigacao', 100000),
        { name: 'causa_raiz', type: 'text', max: 2000 },
        // plano de ação: [{ acao, responsavel, prazo, eficacia_verificada }]
        ...JSONF('plano_acao', 200000),
        {
          name: 'status',
          type: 'select',
          values: ['Aberta', 'Em investigação', 'Concluída', 'Fechada'],
          maxSelect: 1,
        },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_ocor_obra ON sst_ocorrencia (obra, data)'],
    })

    // 6) sst_cipa — processo eleitoral simplificado ----------------------------------
    criarSeNaoExiste('sst_cipa', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'ano', type: 'number', min: 2020 },
        {
          name: 'tipo',
          type: 'select',
          values: ['CIPA', 'Designado'],
          maxSelect: 1,
        },
        // dimensionamento NR-05: { efetivo, titulares, suplentes, secretarios, fonte }
        ...JSONF('dimensionamento', 60000),
        { name: 'edital_data', type: 'date' },
        ...JSONF('inscricoes', 200000),
        { name: 'votacao_data', type: 'date' },
        ...JSONF('apuracao', 200000),
        ...JSONF('eleitos', 100000),
        { name: 'posse_data', type: 'date' },
        { name: 'mandato_fim', type: 'date' },
        { name: 'treinamento_data', type: 'date' },
        // atas de reuniões: [{ data, pauta, resumo, arquivo }]
        ...JSONF('atas', 200000),
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_cipa_obra ON sst_cipa (obra, ano)'],
    })

    // 7) sst_doc_obra — documentação legal por obra ------------------------------------
    criarSeNaoExiste('sst_doc_obra', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        {
          name: 'tipo',
          type: 'select',
          values: [
            'PGR do canteiro',
            'PCMSO',
            'CNO',
            'Comunicação Prévia de Obra',
            'ART de execução',
            'ART de SST',
            'Projeto das instalações elétricas provisórias',
            'Plano de emergência e rota hospitalar',
            'CIPA ou designado',
            'SESMT dimensionado',
            'Convenção coletiva',
            'Acordo de compensação / banco de horas',
            'Documentação dos subempreiteiros',
          ],
          maxSelect: 1,
        },
        { name: 'vencimento', type: 'date' },
        {
          name: 'status',
          type: 'select',
          values: ['Ok', 'Pendente'],
          maxSelect: 1,
        },
        {
          name: 'arquivo',
          type: 'file',
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ],
        },
        { name: 'observacao', type: 'text', max: 1000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_docobra ON sst_doc_obra (obra, tipo)'],
    })

    // ============================ SEED (idempotente) ===========================
    function dias(delta) {
      var agora = new Date().getTime()
      var d = new Date(agora + delta * 86400000)
      if (isNaN(d.getTime())) d = new Date()
      return d.toISOString()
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
    const SEED = '(seed 0025)'

    // obra fictícia/existente para os seeds
    let obra = null
    try {
      obra = app.findFirstRecordByFilter('obras', 'nome != ""')
    } catch (_) {}
    let obraId = obra ? obra.id : ''
    let dois = []
    try {
      dois = app.findRecordsByFilter('sst_colaborador', "situacao = 'Ativo'", 'nome', 2, 0)
    } catch (_) {}

    // Catálogo de treinamentos (carga/periodicidade — validar com resp. técnico) --
    const colTrein = existente('sst_treinamento')
    const catálogo = [
      ['NR-18', 'NR-18 — Básico inicial (obra)', 4, 12, 'Presencial'],
      ['NR-18', 'NR-18 — Básico periódico', 4, 12, 'Presencial'],
      ['NR-35', 'NR-35 — Trabalho em altura', 8, 24, 'Presencial'],
      ['NR-10', 'NR-10 — Básico', 40, 24, 'Presencial'],
      ['NR-33', 'NR-33 — Trabalhador de espaço confinado', 8, 12, 'Presencial'],
      ['NR-33', 'NR-33 — Vigia de espaço confinado', 16, 12, 'Presencial'],
      ['NR-33', 'NR-33 — Supervisor de entrada', 40, 12, 'Presencial'],
      ['NR-12', 'NR-12 — Operação de máquina específica', 8, 12, 'Presencial'],
      ['NR-11', 'NR-11 — Transporte e movimentação de materiais', 8, 24, 'Presencial'],
      ['NR-05', 'CIPA — Treinamento para membros', 20, 12, 'Presencial'],
      ['NR-23', 'Brigada de emergência', 16, 12, 'Presencial'],
      ['-', 'Integração de colaboradores', 2, 0, 'Presencial'],
    ]
    const treins = {}
    if (colTrein) {
      catálogo.forEach(function (t) {
        treins[t[1]] = seedUm(colTrein, 'nome', t[1], {
          norma: t[0],
          nome: t[1],
          carga_padrao_horas: t[2],
          periodicidade_meses: t[3],
          modalidade: t[4],
          conteudo_padrao: 'Conteúdo programático conforme ' + (t[0] === '-' ? 'PGR' : t[0]),
          fonte: t[0] === '-' ? 'PGR' : t[0] + ' — validar com responsável técnico',
          ativo: true,
          criado_por: SEED,
        })
      })
    }

    // Turma concluída com presença dos 2 primeiros colaboradores -----------------
    const colTurma = existente('sst_turma_treinamento')
    if (colTurma && obraId && dois.length === 2 && treins['NR-18 — Básico periódico']) {
      const chave = 'TRM-0001'
      try {
        app.findFirstRecordByFilter('sst_turma_treinamento', "codigo = '" + chave + "'")
      } catch (_) {
        const r = new Record(colTurma)
        r.set('obra', obraId)
        r.set('treinamento', treins['NR-18 — Básico periódico'].id)
        r.set('codigo', chave)
        r.set('revisao', 'rev.00')
        r.set('data_inicio', dias(-30))
        r.set('data_fim', dias(-30))
        r.set('carga_horas', 4)
        r.set('instrutor', 'Instrutor de SST (exemplo)')
        r.set('instrutor_qualificacao', 'Técnico de Segurança — qualificação a validar')
        r.set('responsavel_tecnico', 'Responsável técnico de SST da obra (exemplo)')
        r.set('responsavel_registro', 'CREA a validar')
        r.set(
          'conteudo',
          'Programa NR-18 básico: riscos do canteiro, EPIs, procedimentos de emergência',
        )
        r.set(
          'presencas',
          JSON.stringify(
            dois.map(function (c) {
              return { colaborador: c.id, nome: c.getString('nome'), empresa: 'Seed' }
            }),
          ),
        )
        r.set('status', 'Concluída')
        r.set('criado_por', SEED)
        app.save(r)
        console.log('[0025] turma seed criada.')
      }
    }

    // ASOs — um apto (validade futura) e um vencido (semáforo vermelho) -----------
    const colAso = existente('sst_aso')
    if (colAso && dois.length === 2) {
      seedUm(colAso, 'data', dias(-60).slice(0, 10), {
        colaborador: dois[0].id,
        obra: dois[0].getString('obra') || obraId,
        tipo: 'Admissional',
        data: dias(-60).slice(0, 10),
        validade: dias(300).slice(0, 10),
        medico: 'Dr. Exemplo (PCMSO)',
        crm: 'CRM a validar',
        resultado: 'Apto',
        aptidoes: JSON.stringify([
          { especialidade: 'Altura', apto: true, obs: '' },
          { especialidade: 'Confinado', apto: true, obs: '' },
          { especialidade: 'Eletricidade', apto: false, obs: 'Avaliar no periódico' },
          { especialidade: 'Operação de máquinas', apto: true, obs: '' },
        ]),
        criado_por: SEED,
      })
      seedUm(colAso, 'data', dias(-400).slice(0, 10), {
        colaborador: dois[1].id,
        obra: dois[1].getString('obra') || obraId,
        tipo: 'Periódico',
        data: dias(-400).slice(0, 10),
        validade: dias(-40).slice(0, 10),
        medico: 'Dr. Exemplo (PCMSO)',
        crm: 'CRM a validar',
        resultado: 'Apto com restrição',
        aptidoes: JSON.stringify([{ especialidade: 'Altura', apto: false, obs: 'Restrito' }]),
        observacao: 'Exemplo de ASO vencido — semáforo vermelho.',
        criado_por: SEED,
      })
    }

    // Atestado com CID (consentimento dado no seed) --------------------------------
    const colAtest = existente('sst_atestado')
    if (colAtest && dois.length === 2) {
      seedUm(colAtest, 'data_inicio', dias(-20).slice(0, 10), {
        colaborador: dois[1].id,
        obra: dois[1].getString('obra') || obraId,
        data_inicio: dias(-20).slice(0, 10),
        data_fim: dias(-17).slice(0, 10),
        dias: 3,
        tipo: 'Atestado médico',
        cid: 'J02.9',
        consentimento: true,
        observacao: 'Seed — CID visível só para o perfil de Saúde Ocupacional.',
        criado_por: SEED,
      })
    }

    // Ocorrências — quase-acidente + acidente com afastamento (CAT) ----------------
    const colOcor = existente('sst_ocorrencia')
    if (colOcor && obraId) {
      seedUm(colOcor, 'data', dias(-30).slice(0, 10), {
        obra: obraId,
        data: dias(-30).slice(0, 10),
        hora: '09:15',
        tipo: 'Quase-acidente',
        local: 'Frente de escavação — vala 03 (exemplo)',
        descricao:
          'Material quase caiu de borda de vala sobre equipe. Sem lesão. Reportado por líder.',
        envolvidos: JSON.stringify(
          dois.map(function (c) {
            return { nome: c.getString('nome'), funcao: '', matricula: '' }
          }),
        ),
        testemunhas: JSON.stringify([]),
        agente_causador: 'Material mal armazenado',
        dias_perdidos: 0,
        cat_gerada: false,
        investigacao: JSON.stringify([
          { porque: 'Por que ocorreu?', resposta: 'Material armazenado junto à borda' },
          { porque: 'Por que armazenado ali?', resposta: 'Falta de área de acúmulo demarcada' },
        ]),
        causa_raiz: 'Ausência de área de acúmulo demarcada (exemplo)',
        plano_acao: JSON.stringify([
          {
            acao: 'Demarcar áreas de acúmulo na vala 03',
            responsavel: 'Mestre (exemplo)',
            prazo: dias(15).slice(0, 10),
            eficacia_verificada: false,
          },
        ]),
        status: 'Concluída',
        criado_por: SEED,
      })
      seedUm(colOcor, 'data', dias(-10).slice(0, 10), {
        obra: obraId,
        data: dias(-10).slice(0, 10),
        hora: '14:40',
        tipo: 'Acidente com afastamento',
        local: 'Central de concreto (exemplo)',
        descricao: 'Corte em mão durante ajuste de forma. Encaminhado ao serviço de saúde.',
        envolvidos: JSON.stringify(
          dois.length ? [{ nome: dois[1].getString('nome'), funcao: '', matricula: '' }] : [],
        ),
        parte_corpo: 'Mão direita',
        agente_causador: 'Ferramenta cortante',
        dias_perdidos: 15,
        cat_gerada: true,
        cat_data: dias(-9).slice(0, 10),
        cat_protocolo: 'CAT-EXEMPLO-001',
        investigacao: JSON.stringify([
          { porque: 'Por que houve o corte?', resposta: 'Retirada de proteção para ajuste' },
        ]),
        causa_raiz: 'Uso de procedimento improvisado (exemplo)',
        plano_acao: JSON.stringify([
          {
            acao: 'Reforçar treinamento de ajuste de formas',
            responsavel: 'Engenharia (exemplo)',
            prazo: dias(20).slice(0, 10),
            eficacia_verificada: false,
          },
        ]),
        status: 'Em investigação',
        criado_por: SEED,
      })
    }

    // CIPA --------------------------------------------------------------------------
    const colCipa = existente('sst_cipa')
    if (colCipa && obraId) {
      try {
        app.findFirstRecordByFilter('sst_cipa', 'ano = 2026')
      } catch (_) {
        const r = new Record(colCipa)
        r.set('obra', obraId)
        r.set('ano', 2026)
        r.set('tipo', 'CIPA')
        r.set(
          'dimensionamento',
          JSON.stringify({
            efetivo: 120,
            titulares: 2,
            suplentes: 2,
            secretarios: 1,
            fonte: 'Tabela NR-05 vigente — validar com responsável técnico',
          }),
        )
        r.set('edital_data', dias(-90).slice(0, 10))
        r.set(
          'inscricoes',
          JSON.stringify(
            dois.map(function (c) {
              return { nome: c.getString('nome'), funcao: '', empresa: 'Seed' }
            }),
          ),
        )
        r.set('votacao_data', dias(-60).slice(0, 10))
        r.set(
          'apuracao',
          JSON.stringify(
            dois.map(function (c, i) {
              return { nome: c.getString('nome'), votos: i === 0 ? 18 : 9 }
            }),
          ),
        )
        r.set(
          'eleitos',
          JSON.stringify(
            dois.length ? [{ nome: dois[0].getString('nome'), cargo: 'Titular' }] : [],
          ),
        )
        r.set('posse_data', dias(-55).slice(0, 10))
        r.set('mandato_fim', dias(680).slice(0, 10))
        r.set('treinamento_data', dias(-50).slice(0, 10))
        r.set(
          'atas',
          JSON.stringify([
            { data: dias(-30).slice(0, 10), pauta: 'Reunião mensal', resumo: 'Exemplo de ata.' },
          ]),
        )
        r.set('criado_por', SEED)
        app.save(r)
        console.log('[0025] cipa seed criada.')
      }
    }

    // Documentação legal da obra -----------------------------------------------------
    const colDoc = existente('sst_doc_obra')
    const docs = [
      ['PGR do canteiro', dias(200), 'Ok'],
      ['PCMSO', dias(100), 'Ok'],
      ['CNO', dias(30), 'Ok'],
      ['Comunicação Prévia de Obra', dias(400), 'Ok'],
      ['ART de execução', dias(500), 'Ok'],
      ['ART de SST', 0, 'Pendente'],
      ['Projeto das instalações elétricas provisórias', dias(300), 'Ok'],
      ['Plano de emergência e rota hospitalar', dias(120), 'Ok'],
      ['CIPA ou designado', dias(200), 'Ok'],
      ['SESMT dimensionado', 0, 'Pendente'],
      ['Convenção coletiva', dias(180), 'Ok'],
      ['Acordo de compensação / banco de horas', dias(250), 'Ok'],
      ['Documentação dos subempreiteiros', dias(-10), 'Ok'],
    ]
    if (colDoc && obraId) {
      docs.forEach(function (d) {
        seedUm(colDoc, 'tipo', d[0], {
          obra: obraId,
          tipo: d[0],
          vencimento: d[1] ? dias(d[1]).slice(0, 10) : '',
          status: d[2],
          observacao: d[1] === -10 ? 'Seed — documento vencido para testar o alerta.' : '',
          criado_por: SEED,
        })
      })
    }

    // Parâmetros de fórmulas de KPI (parametrizáveis — nunca fixos no código) ---------
    const colParam = existente('sst_param_normativo')
    if (colParam) {
      seedUm(colParam, 'item', 'Taxa de frequência', {
        norma: 'KPI-SST',
        item: 'Taxa de frequência',
        descricao: 'TF = (acidentes com afastamento × 1.000.000) ÷ homem-hora do efetivo diário',
        valor: '1000000',
        unidade: 'fator',
        fonte: 'S-2210/eSocial + efetivo diário — validar com responsável técnico',
        ativo: true,
        criado_por: SEED,
      })
      seedUm(colParam, 'item', 'Taxa de gravidade', {
        norma: 'KPI-SST',
        item: 'Taxa de gravidade',
        descricao: 'TG = (dias perdidos × 1.000.000) ÷ homem-hora do efetivo diário',
        valor: '1000000',
        unidade: 'fator',
        fonte: 'S-2210/eSocial — validar com responsável técnico',
        ativo: true,
        criado_por: SEED,
      })
      seedUm(colParam, 'item', 'Dias sem acidente', {
        norma: 'KPI-SST',
        item: 'Dias sem acidente',
        descricao: 'Dias corridos desde o último acidente (com ou sem afastamento)',
        valor: 'dias corridos',
        unidade: 'dias',
        fonte: 'sst_ocorrencia — validar com responsável técnico',
        ativo: true,
        criado_por: SEED,
      })
    }

    console.log('[0025] SST Fase 3 aplicada.')
  },
  (app) => {
    // down — idempotente: remove o que a fase 3 criou
    ;[
      'sst_doc_obra',
      'sst_cipa',
      'sst_ocorrencia',
      'sst_atestado',
      'sst_aso',
      'sst_turma_treinamento',
      'sst_treinamento',
    ].forEach(function (nome) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch (_) {}
    })
  },
)
