// Migração 0024 — SST FASE 2 (controle de risco):
// sst_apr_modelo (biblioteca), sst_apr, sst_os_funcao, sst_os_operacional,
// sst_pt + sst_pt_executante (permissão de trabalho), sst_inspecao_canteiro
// (NR-24/PRO/andaimes/escada/escavação/instalações provisórias/combate a incêndio)
// + seed idempotente (5 modelos de APR, 2 APRs, OS por função + operacional,
// 1 PT de altura com executantes aptos, 1 inspeção de canteiro com 2 NCs).
//
// NOTAS (padrão 0022/0023):
//  - todo o corpo fica DENTRO do migrate (runtime goja);
//  - regras duras (PT sem APR válida recusa, executante inapto recusa, expiração)
//    vivem em pocketbase/hooks/sst.pb.js (estendido) — seed usa criado_por '(seed…';
//  - seed idempotente: procura pela chave única antes de criar.

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"
    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]
    const JSONF = (max) => ({ type: 'json', maxSize: max })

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
      console.log('[0024] coleção ' + nome + ' criada.')
      return col
    }

    function campoSeFaltando(nomeCol, nomeCampo, campo) {
      const col = existente(nomeCol)
      if (!col) return
      if (col.fields.getByName(nomeCampo)) return
      col.fields.add(new Field(campo))
      app.save(col)
você  }

    const idObras = app.findCollectionByNameOrId('obras').id

    // 1) sst_apr_modelo — biblioteca de APRs por serviço típico ----------------
    criarSeNaoExiste('sst_apr_modelo', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'servico', type: 'text', required: true, max: 200 },
        { name: 'descricao_atividade', type: 'text', max: 5000 },
        { name: 'ambiente', type: 'text', max: 2000 },
        { name: 'etapas', JSONF(1500000) },
        { name: 'epis_requeridos', type: 'json', maxSize: 40000 },
        { name: 'epcs_requeridos', type: 'json', maxSize: 40000 },
        { name: 'riscos_check', JSONF(60000) },
        { name: 'interferencia_terceiros', type: 'bool' },
        { name: 'at', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_apr_modelo_serv ON sst_apr_modelo (servico)'],
    })
    campoSeFaltando('sst_apr_modelo', 'interferencia_terceiros', { name: 'interferencia_terceiros', type: 'bool' })
    campoSeFaltando('sst_apr_modelo', 'at', { name: 'at', type: 'bool' })

    // 2) sst_apr ----------------------------------------------------------------
    criarSeNaoExiste('sst_apr', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'numero', type: 'number', min: 1 },
        { name: 'codigo', type: 'text', max: 40 },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'modelo', type: 'relation', collectionId: existente('sst_apr_modelo')?.id || '', maxSelect: 1 },
        { name: 'os_vinculada', type: 'relation', collectionId: existente('sst_os_operacional')?.id || '', maxSelect: 1 },
        { name: 'solicitante', type: 'text', max: 200 },
        { name: 'cliente', type: 'text', max: 200 },
        { name: 'coordenacao', type: 'text', max: 200 },
        { name: 'data_hora_inicio', type: 'date' },
        { name: 'setor_frente', type: 'text', max: 200 },
        { name: 'tipo', select: null },
        { name: 'descricao_atividade', type: 'text', max: 5000 },
        { name: 'ambiente', type: 'text', max: 2000 },
        { name: 'etapas', JSONF(1500000) },
        { name: 'riscos_check', JSONF(60000) },
        { name: 'epis_requeridos', type: 'json', maxSize: 40000 },
        { name: 'epcs_requeridos', type: 'json', maxSize: 40000 },
        { name: 'o_que_devo_fazer', JSONF(60000) },
        { name: 'interferencia', JSONF(40000) },
        { name: 'autorizados', JSONF(200000) },
        { name: 'status', select2: null },
        { name: 'valida_ate', type: 'date' },
        { name: 'risco_maximo', type: 'number', min: 1, max: 25 },
        { name: 'aprovado_por_seg', type: 'text', max: 200 },
        { name: 'aprovado_por_lider', type: 'text', max: 200 },
        { name: 'aprovado_em', type: 'date' },
        { name: 'motivo_recusa', type: 'text', max: 2000 },
        { name: 'cancelada', type: 'bool' },
        { name: 'cancelamento_justificativa', type: 'text', max: 2000 },
        { name: 'aprs_versoes', type: 'relation', collectionId: 'sst_apr', maxSelect: 9999 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_apr_obra ON sst_apr (obra, numero)'],
    })
    // campos select são declarados por nome (compat com seed das fases anteriores)
    ;[
      ['tipo', ['Planejada', 'Emergencial']],
      ['status', ['Pendente', 'Aprovada', 'Recusada', 'Expirada', 'Cancelada']],
    ].forEach(([nome, vals]) =>
      campoSeFaltando('sst_apr', nome, { name: nome, type: 'select', values: vals, maxSelect: 1 }),
    )
    campoSeFaltando('sst_apr', 'aprs_versoes', { name: 'aprs_versoes', type: 'relation', collectionId: 'sst_apr', maxSelect: 9999 })

    // 3) sst_os_funcao — OS de segurança por função (NR-01) -----------------------
    criarSeNaoExiste('sst_os_funcao', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'funcao', type: 'relation', collectionId: existente('sst_funcao')?.id || '', required: true, maxSelect: 1 },
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        { name: 'versao', type: 'number', min: 1 },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'riscos', JSONF(100000) },
        { name: 'medidas_prevencao', JSONF(100000) },
        { name: 'epis_obrigatorios', type: 'json', maxSize: 40000 },
        { name: 'procedimentos', JSONF(100000) },
        { name: 'proibicoes', JSONF(100000) },
        { name: 'emergencia', type: 'text', max: 5000 },
        { name: 'consequencias', type: 'text', max: 2000 },
        { name: 'assinada', type: 'bool' },
        { name: 'assinada_em', type: 'date' },
        { name: 'assinatura_hash', type: 'text', max: 200 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_osfun_funcao ON sst_os_funcao (funcao)'],
    })

    // 4) sst_os_operacional ---------------------------------------------------------
    criarSeNaoExiste('sst_os_operacional', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'numero', type: 'number', min: 1 },
        { name: 'codigo', type: 'text', max: 40 },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'solicitante', type: 'text', max: 200 },
        { name: 'local_frente', type: 'text', max: 200 },
        { name: 'descricao_servico', type: 'text', max: 5000 },
        { name: 'data_prevista', type: 'date' },
        { name: 'hora_inicio', type: 'text', max: 10 },
        { name: 'hora_fim', type: 'text', max: 10 },
        { name: 'equipe', JSONF(200000) },
        { name: 'equipamentos', JSONF(60000) },
        { name: 'materiais', type: 'text', max: 2000 },
        { name: 'apr', type: 'relation', collectionId: existente('sst_apr')?.id || '', maxSelect: 1 },
        { name: 'pt', type: 'relation', collectionId: existente('sst_pt')?.id || '', maxSelect: 1 },
        { name: 'status', select: null },
        { name: 'fotos_antes', type: 'file', maxSelect: 6, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
        { name: 'fotos_depois', type: 'file', maxSelect: 6, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
        { name: 'encerrada_em', type: 'date' },
        { name: 'assinatura_encerramento', type: 'text' },
        { name: 'motivo_suspensao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_osop_obra ON sst_os_operacional (obra, numero)'],
    })
    campoSeFaltando('sst_os_operacional', 'status', {
      name: 'status',
      type: 'select',
      values: ['Aberta', 'Em execução', 'Suspensa', 'Concluída', 'Cancelada'],
      maxSelect: 1,
    })
    campoSeFaltando('sst_os_operacional', 'equipe', { name: 'equipe', type: 'json', maxSize: 200000 })

    // 5) sst_pt — permissão para trabalho especial --------------------------------
    criarSeNaoExiste('sst_pt', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: null,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'numero', type: 'number', min: 1 },
        { name: 'codigo', type: 'text', max: 40 },
        { name: 'revisao', type: 'text', max: 20 },
        { name: 'tipo', select: null },
        { name: 'apr', type: 'relation', collectionId: existente('sst_apr')?.id || '', required: true, maxSelect: 1 },
        { name: 'empresa_executante', type: 'relation', collectionId: existente('sst_empresa')?.id || '', maxSelect: 1 },
        { name: 'setor', type: 'text', max: 200 },
        { name: 'descricao', type: 'text', max: 5000 },
        { name: 'data', type: 'date', required: true },
        { name: 'hora_inicio', type: 'text', max: 10 },
        { name: 'hora_fim', type: 'text', max: 10 },
        { name: 'epis', JSONF(40000) },
        { name: 'epcs', JSONF(40000) },
        { name: 'emitente', type: 'text', max: 200 },
        { name: 'responsavel_equipe', type: 'text', max: 200 },
        { name: 'telefones_emergencia', type: 'text', max: 300 },
        { name: 'executantes', JSONF(200000) },
        { name: 'versos', JSONF(40000) },
        { name: 'status', select3: null },
        { name: 'fechada_em', type: 'date' },
        { name: 'fechamento_motivo', select4: null },
        { name: 'fechamento_irregularidades', type: 'text', max: 2000 },
        { name: 'fechamento_responsavel', type: 'text', max: 200 },
        { name: 'assinatura_responsavel', type: 'text' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_pt_obra ON sst_pt (obra, numero)'],
    })
    ;[
      ['tipo', ['Altura (NR-35)', 'Espaço confinado (NR-33)', 'Escavação', 'Eletricidade (NR-10)', 'Trabalho a quente', 'Içamento de carga', 'Outros']],
      ['status', ['Aberta', 'Fechada', 'Expirada', 'Cancelada']],
      ['fechamento_motivo', ['Conclusão', 'Expiração', 'Cancelamento por condições adversas', 'Irregularidades']],
    ].forEach(([nome, vals]) =>
      campoSeFaltando('sst_pt', nome, { name: nome, type: 'select', values: vals, maxSelect: 1 }),
    )
    campoSeFaltando('sst_pt', 'versos', { name: 'versos', type: 'json', maxSize: 40000 })

    // 6) sst_pt_executante (linhas da PT) ---------------------------------------
    criarSeNaoExiste('sst_pt_executante', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'pt', type: 'relation', collectionId: existente('sst_pt')?.id || '', required: true, maxSelect: 1 },
        { name: 'colaborador', type: 'relation', collectionId: existente('sst_colaborador')?.id || '', required: true, maxSelect: 1 },
        { name: 'aptidao_esp', type: 'text', max: 200 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_ptexec_un ON sst_pt_executante (pt, colaborador)'],
    })

    // 7) sst_inspecao_canteiro (NR-12/NR-24 de canteiro) ---------------------------
    criarSeNaoExiste('sst_inspecao_canteiro', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        { name: 'area', select: null },
        { name: 'inspetor', type: 'text', max: 200 },
        { name: 'itens', JSONF(400000) },
        { name: 'conforme', type: 'bool' },
        { name: 'fotos', type: 'file', maxSelect: 6, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_inspc_obra ON sst_inspecao_canteiro (obra, data)'],
    })
    campoSeFaltando('sst_inspecao_canteiro', 'area', {
      name: 'area',
      type: 'select',
      values: ['Áreas de vivência (NR-24)', 'Proteções coletivas', 'Andaimes', 'Escadas', 'Escavações', 'Instalações elétricas provisórias', 'Combate a incêndio'],
      maxSelect: 1,
    })
    campoSeFaltando('sst_inspecao_canteiro', 'itens', { name: 'itens', type: 'json', maxSize: 400000 })

    // ============================ SEED (idempotente) ===========================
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
    const SEED = '(seed 0024)'

    // Biblioteca de APRs (5 modelos de exemplo) ------------------------------
    const RISCOS_CHECK = [
      'atropelamento', 'colisão', 'carga suspensa', 'partes móveis', 'produtos químicos',
      'superfícies aquecidas', 'desidratação', 'desmoronamento', 'choque elétrico',
      'equipamento pressurizado', 'esforço físico intenso', 'espaço confinado',
      'animais peçonhentos', 'gases e vapores', 'poeiras', 'fumos metálicos', 'vetores',
      'prensamento', 'iluminação inadequada', 'centelhas', 'projeção de partículas',
      'radiações ionizantes', 'radiações não ionizantes', 'incêndio/explosão', 'ruído',
      'vibrações', 'trabalho a quente', 'queda de altura', 'tropeço', 'umidade',
      'piso escorregadio', 'transporte manual de carga', 'cortantes/perfurantes',
      'postura inadequada/ergonomia', 'ferramentas que geram risco', 'queda de materiais',
      'rompimento de cabos', 'intempéries',
    ]
    const FATORES_PSI = ['pressão de prazo', 'jornada estendida', 'trabalho isolado']
    const OQDEVO = [
      'Manter o local de trabalho limpo e organizado',
      'Verificar combate a incêndio acessível',
      'Fazer pré-uso das máquinas antes de operar',
      'Aplicar LOTO antes de intervenção',
      'Sinalizar e isolar a área',
      'Não ficar sob carga suspensa',
      'Garantir ventilação no ambiente',
      'Testar ausência de tensão',
      'Aterramento temporário aplicado',
      'Requisitos de eletricidade/espaço confinado atendidos',
      'Confirmar que estou treinado para a atividade',
    ]

    const biblioteca = [
      ['Escavação de vala', ['Liberar área e sinalizar', 'Marcar e escavar', 'Escoramento/escoramento de vala', 'Assentamento', 'Retroescavação e compactação', 'Encerramento']],
      ['Meio-fio e pavimentação CBUQ', ['Liberar frente', 'Pintura de ligação', 'Forma e lança de CBUQ', 'Compactação', 'Reabertura ao tráfego']],
      ['Formas, armação e concretagem', ['Montagem de forma', 'Armação', 'Passagem de ferragens', 'Concretagem', 'Desforma']],
      ['Instalações elétricas', ['Desenergização e LOTO', 'Teste de ausência de tensão', 'Execução', 'Reenergização e teste']],
      ['Betoneira, serra circular, policorte e furadeira', ['Posicionar e nivelar', 'Pré-uso NR-12', 'Operação', 'Limpeza e LOTO ao fim']],
    ]

    const mapModelo = {}
    biblioteca.forEach(([servico, etapas]) => {
      mapModelo[servico] = seedUm(existente('sst_apr_modelo'), 'servico', servico, {
        servico,
        descricao_atividade: 'Execução de ' + servico.toLowerCase() + ' em canteiro (modelo — validar com responsável técnico).',
        ambiente: 'Canteiro de obras; validar característica do ambiente com responsável técnico.',
        etapas: etapas.map((t, i) => ({
          etapa: t, ordem: i + 1,
          perigos: 'validar com responsável técnico',
          consequencias: 'validar com responsável técnico',
          probabilidade: 3, severidade: 3,
          controles: [{ hierarquia: 'EPC', medida: 'validar com responsável técnico' }],
          risco_residual: 'Médio',
        })),
        epis_requeridos: ['Capacete de segurança', 'Botina de segurança', 'Luva de raspa', 'Óculos de proteção'],
        epcs_requeridos: ['Sinalização e isolamento', 'Proteção coletiva'],
        riscos_check: RISCOS_CHECK.map((r) => ({ risco: r, marcado: false })),
        interferencia_terceiros: false,
        at: true,
      })
    })

    // APRs -------------------------------------------------------------------
    const obrasSeed = app.findRecordsByFilter('obras', '', 'codigo', 3, 0)
    const obra1 = obrasSeed.length > 0 ? obrasSeed[0] : null
    const obra2 = obrasSeed.length > 1 ? obrasSeed[1] : null
    if (obra1) {
      seedUm(existente('sst_apr'), 'codigo', 'APR-0001', {
        obra: obra1.id, numero: 1, codigo: 'APR-0001', revisao: 'rev.00',
        modelo: mapModelo['Escavação de vala'].id,
        solicitante: 'Engenharia Planner', cliente: 'Cliente exemplo',
        data_hora_inicio: dias(0), setor_frente: 'Frente 1 — vala', tipo: 'Planejada',
        descricao_atividade: 'Escavação de vala para rede de águas pluviais (exemplo).',
        ambiente: 'Área externa, terreno natural, tráfego de máquinas próximo.',
        etapas: [
          { etapa: 'Liberar área e sinalizar', ordem: 1, perigos: 'atropelamento, colisão', consequencias: 'atropelamento de trabalhador', probabilidade: 2, severidade: 4, controles: [{ hierarquia: 'administrativa', medida: 'sinalizar e isolar com fita zebrada' }], risco_residual: 'Baixo' },
          { etapa: 'Escavar', ordem: 2, perigos: 'desmoronamento, queda de materiais', consequencias: 'soterramento', probabilidade: 3, severidade: 5, controles: [{ hierarquia: 'EPC', medida: 'escoramento e talude conforme projeto' }], risco_residual: 'Médio' },
        ],
        riscos_check: RISCOS_CHECK.map((r) => ({ risco: r, marcado: r === 'desmoronamento' || r === 'queda de materiais' || r === 'colisão' })),
        epis_requeridos: ['Capacete de segurança', 'Botina de segurança', 'Luva de raspa', 'Óculos de proteção'],
        epcs_requeridos: ['Fita zebrada de sinalização', 'Escoramento'],
        o_que_devo_fazer: OQDEVO.map((t, i) => ({ texto: t, ordem: i + 1 })),
        interferencia: null,
        autorizados: [],
        status: 'Aprovada', valida_ate: dias(30), risco_maximo: 15,
        aprovado_por_seg: 'Segurança do Trabalho', aprovado_por_lider: 'Encarregado', aprovado_em: dias(0),
        criado_por: SEED,
      })
      seedUm(existente('sst_apr'), 'codigo', 'APR-0002', {
        obra: obra1.id, numero: 2, codigo: 'APR-0002', revisao: 'rev.00',
        modelo: mapModelo['Formas, armação e concretagem'].id,
        solicitante: 'Produção', cliente: 'Cliente exemplo',
        data_hora_inicio: dias(0), setor_frente: 'Frente 2 — laje', tipo: 'Planejada',
        descricao_atividade: 'Montagem de forma e concretagem de laje (exemplo pendente).',
        ambiente: 'Canteiro, trabalho em altura no perímetro da laje.',
        etapas: [
          { etapa: 'Montagem de forma', ordem: 1, perigos: 'queda de altura, queda de materiais', consequencias: 'fratura grave', probabilidade: 3, severidade: 5, controles: [{ hierarquia: 'EPC', medida: 'guarda-corpo e rodapé no perímetro' }], risco_residual: 'Médio' },
        ],
        riscos_check: RISCOS_CHECK.map((r) => ({ risco: r, marcado: r === 'queda de altura' || r === 'queda de materiais' })),
        epis_requeridos: ['Capacete de segurança', 'Botina de segurança', 'Luva de raspa', 'Óculos de proteção'],
        epcs_requeridos: ['Guarda-corpo', 'Rede de proteção'],
        o_que_devo_fazer: OQDEVO.map((t, i) => ({ texto: t, ordem: i + 1 })),
        autorizados: [],
        status: 'Pendente', valida_ate: '', risco_maximo: 15,
        criado_por: SEED,
      })
    }

    // OS por função + OS operacional -----------------------------------------
    if (obra1) {
      const encFuncao = app.findFirstRecordByFilter('sst_funcao', "nome = 'Encarregado'")
      seedUm(existente('sst_os_funcao'), 'id', 'x', {}) // noop guard
      const osFun = existente('sst_os_funcao')
      if (encFuncao) {
        const ja = (() => {
          try {
            return app.findFirstRecordByFilter('sst_os_funcao', 'funcao = {:f} && versao = {:v}', { f: encFuncao.id, v: 1 })
          } catch (_) { return null }
        })()
        if (!ja) {
          const r = new Record(osFun)
          r.set('funcao', encFuncao.id)
          r.set('obra', obra1.id)
          r.set('versao', 1)
          r.set('revisao', 'rev.00')
          r.set('riscos', [{ risco: 'queda de materiais', medida: 'usar capacete e não permanecer sob carga suspensa' }, { risco: 'esforço físico intenso', medida: 'usar carrinho e transporte manual adequado' }])
          r.set('medidas_prevencao', [{ medida: 'Participar do DDS diário' }, { medida: 'Usar EPI obrigatório da função' }])
          r.set('epis_obrigatorios', [{ descricao: 'Capacete de segurança' }, { descricao: 'Botina de segurança' }, { descricao: 'Luva de raspa' }, { descricao: 'Óculos de proteção' }])
          r.set('procedimentos', [{ p: 'Seguir APR da atividade' }, { p: 'Reportar imediatamente qualquer incidente' }])
          r.set('proibicoes', [{ p: 'Não operar máquinas sem treinamento' }, { p: 'Não retirar proteções coletivas' }])
          r.set('emergencia', 'Telefones de emergência: validar com responsável técnico.')
          r.set('consequencias', 'Descumprir esta OS sujeita o colaborador às medidas disciplinares previstas em lei.')
          r.set('criado_por', SEED)
          app.save(r)
        }
      }
      seedUm(existente('sst_os_operacional'), 'codigo', 'OS-0001', {
        obra: obra1.id, numero: 1, codigo: 'OS-0001', revisao: 'rev.00',
        solicitante: 'Produção', local_frente: 'Frente 1 — vala',
        descricao_servico: 'Escavação de vala para drenagem (exemplo).',
        data_prevista: dias(0), hora_inicio: '07:30', hora_fim: '17:00',
        equipe: [], equipamentos: [{ descricao: 'Retroescavadeira' }], materiais: 'Tubos, brita (exemplo)',
        apr: app.findFirstRecordByFilter('sst_apr', "codigo = 'APR-0001'").id,
        status: 'Aberta', criado_por: SEED,
      })

      // PT de altura com executantes aptos --------------------------------
      const apr1 = app.findFirstRecordByFilter('sst_apr', "codigo = 'APR-0001'")
      const ptCol = existente('sst_pt')
      const r = new Record(ptCol)
      r.set('obra', obra1.id)
      r.set('numero', 1)
      r.set('codigo', 'PT-0001')
      r.set('revisao', 'rev.00')
      r.set('tipo', 'Altura (NR-35)')
      r.set('apr', apr1.id)
      r.set('data', dias(0))
      r.set('hora_inicio', '08:00')
      r.set('hora_fim', '17:00')
      r.set('descricao', 'Içamento e montagem de guarda-corpo na frente 1 (exemplo).')
      r.set('epis', ['Cinto de segurança tipo paraquedista', 'Talabarte duplo em Y'])
      r.set('epcs', ['Linha de vida', 'Sinalização'])
      r.set('emitente', 'Segurança do Trabalho')
      r.set('responsavel_equipe', 'Encarregado')
      r.set('telefones_emergencia', 'validar com responsável técnico')
      r.set('executantes', [])
      r.set('versos', [{ area: 'geral', itens: [{ texto: 'EPIs/EPCs conferidos', ok: true }, { texto: 'Equipe treinada para a atividade', ok: true }] }, { area: 'altura', itens: [{ texto: 'Ancoragem verificada', ok: true }, { texto: 'Linha de vida instalada', ok: true }, { texto: 'Isolamento da área sob a atividade', ok: true }] }])
      r.set('status', 'Aberta')
      r.set('criado_por', SEED)
      app.save(r)
      // executantes aptos: colaboradores Ativo, ASO/treinamento futuros
      const hoje = new Date().toISOString().slice(0, 10)
      app.findRecordsByFilter('sst_colaborador', 'situacao = "Ativo"', 'nome', 3, 0).forEach((c) => {
        const aso = c.getString('aso_validade').slice(0, 10)
        const tre = c.getString('treinamento_validade').slice(0, 10)
        if (aso && tre && aso >= hoje && tre >= hoje && c.getBool('os_assinada')) {
          const ex = new Record(existente('sst_pt_executante'))
          ex.set('pt', r.id)
          ex.set('colaborador', c.id)
          ex.set('aptidao_esp', 'Treinamento de altura válido')
          ex.set('criado_por', SEED)
          app.save(ex)
        }
      })
    }

    // Inspeção de canteiro com 2 NCs ----------------------------------------
    if (obra1) {
      seedUm(existente('sst_inspecao_canteiro'), 'id', 'y', {}) // noop guard
      const r = new Record(existente('sst_inspecao_canteiro'))
      r.set('obra', obra1.id)
      r.set('data', dias(0))
      r.set('area', 'Áreas de vivência (NR-24)')
      r.set('inspetor', 'Segurança do Trabalho')
      r.set('itens', [
        { texto: 'Vestiários limpos e arejados', ok: true, nc_prazo: '', nc_resp: '', nc_verificado: false },
        { texto: 'Refeitório adequado', ok: false, nc: 'Pia do refeitório obstruída', nc_prazo: dias(7), nc_resp: 'Encarregado', nc_verificado: false },
        { texto: 'Ambulatório com materiais de primeiros socorros', ok: false, nc: 'Reposição de curativos', nc_prazo: dias(3), nc_resp: 'Segurança do Trabalho', nc_verificado: false },
      ])
      r.set('conforme', false)
      r.set('criado_por', SEED)
      app.save(r)
    }

    console.log('[0024] SST Fase 2: schema e seed idempotente aplicados.')
  },
  (app) => {
    // down: apenas remove coleções criadas nesta fase (seed sai junto)
    ;['sst_inspecao_canteiro', 'sst_pt_executante', 'sst_pt', 'sst_os_operacional', 'sst_os_funcao', 'sst_apr', 'sst_apr_modelo'].forEach((n) => {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    })
  },
)
