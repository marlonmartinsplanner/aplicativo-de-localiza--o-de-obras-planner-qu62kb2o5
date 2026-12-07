// Migração 0025 — SST FASE 3 (gestão): treinamentos (catálogo + turmas),
// saúde ocupacional (ASO + atestados com CID), ocorrências/acidentes/CAT,
// CIPA (mandato) e checklist dos 13 documentos legais da obra.
//
// NOTAS (padrão 0022/0024):
//  - todo o corpo fica DENTRO do migrate (runtime goja: nada fora de callbacks);
//  - nomes de coleção/campo EXATAMENTE os do service src/services/seguranca3.ts
//    (sst_fase3_treinamentos, sst_fase3_turmas, sst_fase3_aso, sst_fase3_atestados,
//    sst_fase3_ocorrencias, sst_fase3_cipa, sst_fase3_docs — camelCase);
//  - regras duras (CID visível só ao perfil Saúde, imutabilidade do registro
//    assinado, alerta CAT D+1) vivem no hook pocketbase/hooks/sst3.pb.js;
//  - seed idempotente na obra fictícia existente, criado_por '(seed 0025)'.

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

    // 1) sst_fase3_treinamentos — catálogo parametrizável -------------------------
    criarSeNaoExiste('sst_fase3_treinamentos', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        { name: 'nome', type: 'text', required: true, max: 200 },
        { name: 'nr', type: 'text', max: 20 },
        {
          name: 'modalidade',
          type: 'select',
          values: ['presencial', 'ead', 'distancia'],
          maxSelect: 1,
        },
        { name: 'cargaHoraria', type: 'number', min: 0 },
        { name: 'periodicidadeMeses', type: 'number', min: 0 },
        { name: 'ativo', type: 'bool' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst3_trein_nome ON sst_fase3_treinamentos (nome)'],
    })

    // 2) sst_fase3_turmas — turma com lista de presença ---------------------------
    criarSeNaoExiste('sst_fase3_turmas', {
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
          collectionId: existente('sst_fase3_treinamentos')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'inicio', type: 'date', required: true },
        { name: 'fim', type: 'date' },
        { name: 'instrutor', type: 'text', max: 200 },
        { name: 'qualificacaoInstrutor', type: 'text', max: 300 },
        { name: 'respTecnico', type: 'text', max: 200 },
        { name: 'conteudo', type: 'text', max: 5000 },
        // [{ colaborador, nome, status: presente|falta|justificado, resultado: aprovado|reprovado|'' }]
        ...JSONF('itens', 400000),
        { name: 'concluida', type: 'bool' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst3_turma_obra ON sst_fase3_turmas (obra, inicio)'],
    })

    // 3) sst_fase3_aso — ASO com aptidões específicas ------------------------------
    criarSeNaoExiste('sst_fase3_aso', {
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
          values: ['admissional', 'periodico', 'retorno', 'mudanca_risco', 'demissional'],
          required: true,
          maxSelect: 1,
        },
        { name: 'medico', type: 'text', max: 200 },
        { name: 'crm', type: 'text', max: 40 },
        { name: 'dataEmissao', type: 'date', required: true },
        { name: 'validade', type: 'date' },
        {
          name: 'resultado',
          type: 'select',
          values: ['apto', 'apto_com_restricao', 'inapto'],
          maxSelect: 1,
        },
        // { altura, confinado, eletricidade, maquinas }
        ...JSONF('aptidoes', 60000),
        { name: 'obs', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst3_aso_colab ON sst_fase3_aso (colaborador, dataEmissao)'],
    })

    // 4) sst_fase3_atestados — atestados/afastamentos (CID protegido por consentimento)
    criarSeNaoExiste('sst_fase3_atestados', {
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
        { name: 'tipo', type: 'select', values: ['atestado', 'afastamento'], maxSelect: 1 },
        { name: 'inicio', type: 'date', required: true },
        { name: 'fim', type: 'date' },
        { name: 'diasPerdidos', type: 'number', min: 0 },
        { name: 'cid', type: 'text', max: 20 },
        { name: 'consentimento', type: 'bool' },
        { name: 'obs', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst3_atest_colab ON sst_fase3_atestados (colaborador, inicio)'],
    })

    // 5) sst_fase3_ocorrencias — quase-acidente … doença ocupacional, CAT D+1 -------
    criarSeNaoExiste('sst_fase3_ocorrencias', {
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
            'quase_acidente',
            'incidente',
            'acidente_sem_afastamento',
            'acidente_com_afastamento',
            'doenca_ocupacional',
          ],
          required: true,
          maxSelect: 1,
        },
        { name: 'dataHora', type: 'date', required: true },
        { name: 'local', type: 'text', max: 300 },
        { name: 'envolvidos', type: 'text', max: 2000 },
        { name: 'testemunhas', type: 'text', max: 2000 },
        { name: 'descricao', type: 'text', max: 5000 },
        { name: 'parteCorpo', type: 'text', max: 200 },
        { name: 'agenteCausador', type: 'text', max: 200 },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        // investigação 5 porquês
        ...JSONF('porques', 100000),
        { name: 'cat', type: 'text', max: 60 },
        { name: 'catData', type: 'date' },
        { name: 'catPrazo', type: 'date' },
        // plano de ação: [{ oQue, responsavel, prazo, concluida, eficaciaVerificada }]
        ...JSONF('acoes', 200000),
        { name: 'assinaturaHash', type: 'text', max: 200 },
        { name: 'assinaturaDataUrl', type: 'text' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst3_ocor_obra ON sst_fase3_ocorrencias (obra, dataHora)'],
    })

    // 6) sst_fase3_cipa — mandato/processo eleitoral --------------------------------
    criarSeNaoExiste('sst_fase3_cipa', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'ano', type: 'number', min: 2020 },
        { name: 'efetivos', type: 'number', min: 0 },
        { name: 'suplentes', type: 'number', min: 0 },
        { name: 'totalTabela', type: 'number', min: 0 },
        { name: 'eleicaoData', type: 'date' },
        { name: 'posseData', type: 'date' },
        { name: 'treinamentoData', type: 'date' },
        // [{ nome, tipo: efetivo|suplente|designado }]
        ...JSONF('membros', 200000),
        // [{ data, pauta, ata }]
        ...JSONF('reunioes', 200000),
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst3_cipa_obra ON sst_fase3_cipa (obra, ano)'],
    })

    // 7) sst_fase3_docs — checklist dos 13 documentos legais por obra ----------------
    criarSeNaoExiste('sst_fase3_docs', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'documento', type: 'text', required: true, max: 200 },
        { name: 'vencimento', type: 'date' },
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
        { name: 'obs', type: 'text', max: 1000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst3_doc_un ON sst_fase3_docs (obra, documento)'],
    })

    // ============================ SEED (idempotente) ===========================
    function dias(delta) {
      var d = new Date(Date.now() + delta * 86400000)
      if (isNaN(d.getTime())) d = new Date()
      return d.toISOString().slice(0, 10)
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

    let obra = null
    try {
      obra = app.findFirstRecordByFilter('obras', 'nome != ""')
    } catch (_) {}
    const obraId = obra ? obra.id : ''
    let dois = []
    try {
      dois = app.findRecordsByFilter('sst_colaborador', "situacao = 'Ativo'", 'nome', 2, 0)
    } catch (_) {}

    // Catálogo de treinamentos (carga/periodicidade — validar com resp. técnico) --
    const colTrein = existente('sst_fase3_treinamentos')
    const catalogo = [
      ['NR-18', 'NR-18 — Básico inicial (obra)', 4, 12],
      ['NR-35', 'NR-35 — Trabalho em altura', 8, 24],
      ['NR-10', 'NR-10 — Básico', 40, 24],
      ['NR-33', 'NR-33 — Espaço confinado (trabalhador)', 8, 12],
      ['NR-12', 'NR-12 — Operação de máquinas', 8, 12],
      ['NR-11', 'NR-11 — Movimentação de materiais', 8, 24],
      ['NR-05', 'CIPA — Treinamento para membros', 20, 12],
      ['NR-23', 'Brigada de emergência', 16, 12],
      ['-', 'Integração de colaboradores', 2, 0],
    ]
    const treins = {}
    if (colTrein) {
      catalogo.forEach(function (t) {
        treins[t[1]] = seedUm(colTrein, 'nome', t[1], {
          nome: t[1],
          nr: t[0],
          modalidade: 'presencial',
          cargaHoraria: t[2],
          periodicidadeMeses: t[3],
          ativo: true,
          criado_por: SEED,
        })
      })
    }

    // Turma concluída com presença -------------------------------------------------
    const colTurma = existente('sst_fase3_turmas')
    if (colTurma && obraId && dois.length === 2 && treins['NR-35 — Trabalho em altura']) {
      try {
        app.findFirstRecordByFilter('sst_fase3_turmas', "instrutor = '(seed 0025) instrutor'")
      } catch (_) {
        const r = new Record(colTurma)
        r.set('obra', obraId)
        r.set('treinamento', treins['NR-35 — Trabalho em altura'].id)
        r.set('inicio', dias(-30))
        r.set('fim', dias(-30))
        r.set('instrutor', '(seed 0025) instrutor')
        r.set('qualificacaoInstrutor', 'Técnico de Segurança — validar')
        r.set('respTecnico', 'Responsável técnico SST (exemplo)')
        r.set('conteudo', 'Programa NR-35: riscos de altura, ancoragem, resgate')
        r.set(
          'itens',
          JSON.stringify(
            dois.map(function (c) {
              return {
                colaborador: c.id,
                nome: c.getString('nome'),
                status: 'presente',
                resultado: 'aprovado',
              }
            }),
          ),
        )
        r.set('concluida', true)
        r.set('criado_por', SEED)
        app.save(r)
        console.log('[0025] turma seed criada.')
      }
    }

    // ASOs — apto + vencido ----------------------------------------------------------
    const colAso = existente('sst_fase3_aso')
    if (colAso && dois.length === 2) {
      seedUm(colAso, 'dataEmissao', dias(-60), {
        colaborador: dois[0].id,
        obra: dois[0].getString('obra') || obraId,
        tipo: 'periodico',
        medico: 'Dr. Exemplo (PCMSO)',
        crm: 'CRM a validar',
        dataEmissao: dias(-60),
        validade: dias(300),
        resultado: 'apto',
        aptidoes: JSON.stringify({
          altura: true,
          confinado: true,
          eletricidade: false,
          maquinas: true,
        }),
        obs: 'Seed — aptidões exemplo.',
        criado_por: SEED,
      })
      seedUm(colAso, 'dataEmissao', dias(-400), {
        colaborador: dois[1].id,
        obra: dois[1].getString('obra') || obraId,
        tipo: 'periodico',
        medico: 'Dr. Exemplo (PCMSO)',
        crm: 'CRM a validar',
        dataEmissao: dias(-400),
        validade: dias(-40),
        resultado: 'apto_com_restricao',
        aptidoes: JSON.stringify({
          altura: false,
          confinado: false,
          eletricidade: false,
          maquinas: true,
        }),
        obs: 'Seed — ASO vencido para testar o alerta.',
        criado_por: SEED,
      })
    }

    // Atestado com CID (consentimento dado no seed) -----------------------------------
    const colAtest = existente('sst_fase3_atestados')
    if (colAtest && dois.length === 2) {
      seedUm(colAtest, 'inicio', dias(-20), {
        colaborador: dois[1].id,
        obra: dois[1].getString('obra') || obraId,
        tipo: 'atestado',
        inicio: dias(-20),
        fim: dias(-17),
        diasPerdidos: 3,
        cid: 'J02.9',
        consentimento: true,
        obs: 'Seed — CID visível só para o perfil Saúde Ocupacional.',
        criado_por: SEED,
      })
    }

    // Ocorrências — quase-acidente + acidente com afastamento (CAT) --------------------
    const colOcor = existente('sst_fase3_ocorrencias')
    if (colOcor && obraId) {
      seedUm(colOcor, 'dataHora', dias(-30) + 'T09:15:00Z', {
        obra: obraId,
        tipo: 'quase_acidente',
        dataHora: dias(-30) + 'T09:15:00Z',
        local: 'Frente de escavação — vala 03 (exemplo)',
        descricao: 'Material quase caiu de borda de vala sobre equipe. Sem lesão.',
        envolvidos: dois
          .map(function (c) {
            return c.getString('nome')
          })
          .join(', '),
        agenteCausador: 'Material mal armazenado',
        porques: JSON.stringify([
          { porque: 'Por que ocorreu?', resposta: 'Material junto à borda da vala' },
          { porque: 'Por que estava ali?', resposta: 'Falta de área de acúmulo demarcada' },
        ]),
        acoes: JSON.stringify([
          {
            oQue: 'Demarcar áreas de acúmulo na vala 03',
            responsavel: 'Mestre (exemplo)',
            prazo: dias(15),
            concluida: false,
            eficaciaVerificada: false,
          },
        ]),
        criado_por: SEED,
      })
      seedUm(colOcor, 'dataHora', dias(-10) + 'T14:40:00Z', {
        obra: obraId,
        tipo: 'acidente_com_afastamento',
        dataHora: dias(-10) + 'T14:40:00Z',
        local: 'Central de concreto (exemplo)',
        descricao: 'Corte em mão durante ajuste de forma. Encaminhado ao serviço de saúde.',
        envolvidos: dois.length ? dois[1].getString('nome') : '',
        parteCorpo: 'Mão direita',
        agenteCausador: 'Ferramenta cortante',
        cat: 'CAT-EXEMPLO-001',
        catData: dias(-9),
        catPrazo: dias(-9),
        porques: JSON.stringify([
          { porque: 'Por que houve o corte?', resposta: 'Proteção retirada para ajuste' },
        ]),
        acoes: JSON.stringify([
          {
            oQue: 'Reforçar treinamento de ajuste de formas',
            responsavel: 'Engenharia (exemplo)',
            prazo: dias(20),
            concluida: false,
            eficaciaVerificada: false,
          },
        ]),
        criado_por: SEED,
      })
    }

    // CIPA — mandato 2026 ---------------------------------------------------------------
    const colCipa = existente('sst_fase3_cipa')
    if (colCipa && obraId) {
      try {
        app.findFirstRecordByFilter('sst_fase3_cipa', 'ano = 2026')
      } catch (_) {
        const r = new Record(colCipa)
        r.set('obra', obraId)
        r.set('ano', 2026)
        r.set('efetivos', 2)
        r.set('suplentes', 2)
        r.set('totalTabela', 4)
        r.set('eleicaoData', dias(-60))
        r.set('posseData', dias(-55))
        r.set('treinamentoData', dias(-50))
        r.set(
          'membros',
          JSON.stringify(
            dois.map(function (c, i) {
              return { nome: c.getString('nome'), tipo: i === 0 ? 'efetivo' : 'suplente' }
            }),
          ),
        )
        r.set(
          'reunioes',
          JSON.stringify([{ data: dias(-30), pauta: 'Reunião mensal (exemplo)', ata: '' }]),
        )
        r.set('criado_por', SEED)
        app.save(r)
        console.log('[0025] cipa seed criada.')
      }
    }

    // Documentação legal — os 13 documentos ----------------------------------------------
    const colDoc = existente('sst_fase3_docs')
    const docs = [
      ['PGR do canteiro', 200],
      ['PCMSO', 100],
      ['CNO', 30],
      ['Comunicação Prévia de Obra', 400],
      ['ART de execução', 500],
      ['ART de SST', -10],
      ['Projeto instalações elétricas provisórias', 300],
      ['Plano de emergência e rota hospitalar', 120],
      ['CIPA ou designado', 200],
      ['SESMT dimensionado', 0],
      ['Convenção coletiva', 180],
      ['Acordo de compensação / banco de horas', 250],
      ['Documentação dos subempreiteiros', -5],
    ]
    if (colDoc && obraId) {
      docs.forEach(function (d) {
        seedUm(colDoc, 'documento', d[0], {
          obra: obraId,
          documento: d[0],
          vencimento: d[1] === 0 ? '' : dias(d[1]),
          obs: d[1] < 0 ? 'Seed — vencido para testar o alerta.' : '',
          criado_por: SEED,
        })
      })
    }

    console.log('[0025] SST Fase 3 aplicada.')
  },
  (app) => {
    ;[
      'sst_fase3_docs',
      'sst_fase3_cipa',
      'sst_fase3_ocorrencias',
      'sst_fase3_atestados',
      'sst_fase3_aso',
      'sst_fase3_turmas',
      'sst_fase3_treinamentos',
    ].forEach(function (nome) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch (_) {}
    })
  },
)
