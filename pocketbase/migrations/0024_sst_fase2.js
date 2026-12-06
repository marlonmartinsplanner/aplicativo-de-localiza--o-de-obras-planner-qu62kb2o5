// Migração 0024 — SST FASE 2 (controle de risco):
// sst_apr_modelo (biblioteca), sst_apr, sst_os_funcao, sst_os_operacional,
// sst_pt + sst_pt_executante (permissão de trabalho), sst_inspecao_canteiro
// + seed idempotente (5 modelos de APR, 2 APRs, OS por função + operacional,
// 1 PT de altura, 1 inspeção de canteiro com 2 NCs).
//
// NOTAS (padrão 0022):
//  - todo o corpo fica DENTRO do migrate (runtime goja);
//  - regras duras (PT sem APR válida recusa, executante inapto recusa,
//    expiração da PT, NR-12 Inapto bloqueia APR/OS) vivem no sst.pb.js;
//  - seed idempotente: procura pela chave única antes de criar.
//  - textos normativos ficam como "validar com responsável técnico" — não
//    inventamos subitens/prazos de norma aqui.

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"
    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]
    // devolve ARRAY para poder ser espalhado em fields: [...JSONF(...)]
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
      console.log('[0024] coleção ' + nome + ' criada.')
      return col
    }

    const idObras = app.findCollectionByNameOrId('obras').id
    // Relacionamentos para coleções criadas DEPOIS no mesmo arquivo (ciclo
    // sst_apr.os_vinculada <-> sst_os_operacional) seguem o padrão da 0022:
    // a coleção nasce SEM o campo e ele é ADICIONADO no fim do up, quando
    // todas já existem. sst_pt.apr e sst_pt_executante.pt apontam para
    // coleções já criadas antes deles, então nascem ligadas direto.
    function ligaDepois(col, nomeCampo, alvoId) {
      try {
        if (!alvoId || col.fields.getByName(nomeCampo)) return
        col.fields.add(
          new Field({ name: nomeCampo, type: 'relation', collectionId: alvoId, maxSelect: 1 }),
        )
        app.save(col)
      } catch (e) {
        console.log('[0024] ligaDepois ' + col.name + '.' + nomeCampo + ': ' + e)
      }
    }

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
        ...JSONF('etapas', 1500000),
        ...JSONF('epis_requeridos', 40000),
        ...JSONF('epcs_requeridos', 40000),
        ...JSONF('riscos_check', 60000),
        { name: 'interferencia_terceiros', type: 'bool' },
        { name: 'at', type: 'bool' },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_apr_modelo_serv ON sst_apr_modelo (servico)'],
    })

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
        {
          name: 'modelo',
          type: 'relation',
          collectionId: existente('sst_apr_modelo')?.id || '',
          maxSelect: 1,
        },
        // os_vinculada -> sst_os_operacional: campo adicionado no fim do up (ligaDepois)
        { name: 'solicitante', type: 'text', max: 200 },
        { name: 'cliente', type: 'text', max: 200 },
        { name: 'coordenacao', type: 'text', max: 200 },
        { name: 'data_hora_inicio', type: 'date' },
        { name: 'setor_frente', type: 'text', max: 200 },
        {
          name: 'tipo',
          type: 'select',
          values: ['Planejada', 'Emergencial'],
          maxSelect: 1,
        },
        { name: 'descricao_atividade', type: 'text', max: 5000 },
        { name: 'ambiente', type: 'text', max: 2000 },
        ...JSONF('etapas', 1500000),
        ...JSONF('riscos_check', 60000),
        ...JSONF('epis_requeridos', 40000),
        ...JSONF('epcs_requeridos', 40000),
        ...JSONF('o_que_devo_fazer', 60000),
        ...JSONF('interferencia', 40000),
        ...JSONF('autorizados', 200000),
        {
          name: 'status',
          type: 'select',
          values: ['Pendente', 'Aprovada', 'Recusada', 'Expirada', 'Cancelada'],
          maxSelect: 1,
        },
        { name: 'valida_ate', type: 'date' },
        { name: 'risco_maximo', type: 'number', min: 1, max: 25 },
        { name: 'aprovado_por_seg', type: 'text', max: 200 },
        { name: 'aprovado_por_lider', type: 'text', max: 200 },
        { name: 'aprovado_em', type: 'date' },
        { name: 'motivo_recusa', type: 'text', max: 2000 },
        { name: 'cancelada', type: 'bool' },
        { name: 'cancelamento_justificativa', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_apr_obra ON sst_apr (obra, numero)'],
    })

    // 3) sst_os_funcao — OS de segurança por função ------------------------------
    criarSeNaoExiste('sst_os_funcao', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'funcao',
          type: 'relation',
          collectionId: existente('sst_funcao')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'obra', type: 'relation', collectionId: idObras, maxSelect: 1 },
        { name: 'versao', type: 'number', min: 1 },
        { name: 'revisao', type: 'text', max: 20 },
        ...JSONF('riscos', 100000),
        ...JSONF('medidas_prevencao', 100000),
        ...JSONF('epis_obrigatorios', 40000),
        ...JSONF('procedimentos', 100000),
        ...JSONF('proibicoes', 100000),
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

    // 4) sst_os_operacional ------------------------------------------------------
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
        ...JSONF('equipe', 200000),
        ...JSONF('equipamentos', 60000),
        { name: 'materiais', type: 'text', max: 2000 },
        // apr -> sst_apr e pt -> sst_pt: campos adicionados no fim do up (ligaDepois)
        {
          name: 'status',
          type: 'select',
          values: ['Aberta', 'Em execução', 'Suspensa', 'Concluída', 'Cancelada'],
          maxSelect: 1,
        },
        {
          name: 'fotos_antes',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        {
          name: 'fotos_depois',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'encerrada_em', type: 'date' },
        { name: 'assinatura_encerramento', type: 'text' },
        { name: 'motivo_suspensao', type: 'text', max: 2000 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_osop_obra ON sst_os_operacional (obra, numero)'],
    })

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
        {
          name: 'tipo',
          type: 'select',
          values: [
            'Altura (NR-35)',
            'Espaço confinado (NR-33)',
            'Escavação',
            'Eletricidade (NR-10)',
            'Trabalho a quente',
            'Içamento de carga',
            'Outros',
          ],
          maxSelect: 1,
        },
        {
          name: 'apr',
          type: 'relation',
          collectionId: existente('sst_apr')?.id || '',
          required: true,
          maxSelect: 1,
        },
        {
          name: 'empresa_executante',
          type: 'relation',
          collectionId: existente('sst_empresa')?.id || '',
          maxSelect: 1,
        },
        { name: 'setor', type: 'text', max: 200 },
        { name: 'descricao', type: 'text', max: 5000 },
        { name: 'data', type: 'date', required: true },
        { name: 'hora_inicio', type: 'text', max: 10 },
        { name: 'hora_fim', type: 'text', max: 10 },
        ...JSONF('epis', 40000),
        ...JSONF('epcs', 40000),
        { name: 'emitente', type: 'text', max: 200 },
        { name: 'responsavel_equipe', type: 'text', max: 200 },
        { name: 'telefones_emergencia', type: 'text', max: 300 },
        ...JSONF('executantes', 200000),
        ...JSONF('versos', 40000),
        {
          name: 'status',
          type: 'select',
          values: ['Aberta', 'Fechada', 'Expirada', 'Cancelada'],
          maxSelect: 1,
        },
        { name: 'fechada_em', type: 'date' },
        {
          name: 'fechamento_motivo',
          type: 'select',
          values: [
            'Conclusão',
            'Expiração',
            'Cancelamento por condições adversas',
            'Irregularidades',
          ],
          maxSelect: 1,
        },
        { name: 'fechamento_irregularidades', type: 'text', max: 2000 },
        { name: 'fechamento_responsavel', type: 'text', max: 200 },
        { name: 'assinatura_responsavel', type: 'text' },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_pt_obra ON sst_pt (obra, numero)'],
    })

    // 6) sst_pt_executante (linhas da PT) ------------------------------------------
    criarSeNaoExiste('sst_pt_executante', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        {
          name: 'pt',
          type: 'relation',
          collectionId: existente('sst_pt')?.id || '',
          required: true,
          maxSelect: 1,
        },
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: existente('sst_colaborador')?.id || '',
          required: true,
          maxSelect: 1,
        },
        { name: 'aptidao_esp', type: 'text', max: 200 },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sst_ptexec_un ON sst_pt_executante (pt, colaborador)'],
    })

    // 7) sst_inspecao_canteiro ----------------------------------------------------
    criarSeNaoExiste('sst_inspecao_canteiro', {
      listRule: AUTH,
      viewRule: AUTH,
      createRule: AUTH,
      updateRule: AUTH,
      deleteRule: AUTH,
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'area',
          type: 'select',
          values: [
            'Áreas de vivência (NR-24)',
            'Proteções coletivas',
            'Andaimes',
            'Escadas',
            'Escavações',
            'Instalações elétricas provisórias',
            'Combate a incêndio',
          ],
          maxSelect: 1,
        },
        { name: 'inspetor', type: 'text', max: 200 },
        ...JSONF('itens', 400000),
        { name: 'conforme', type: 'bool' },
        {
          name: 'fotos',
          type: 'file',
          maxSelect: 6,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: ['CREATE INDEX idx_sst_inspc_obra ON sst_inspecao_canteiro (obra, data)'],
    })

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
      'atropelamento',
      'colisão',
      'carga suspensa',
      'partes móveis',
      'produtos químicos',
      'superfícies aquecidas',
      'desidratação',
      'desmoronamento',
      'choque elétrico',
      'equipamento pressurizado',
      'esforço físico intenso',
      'espaço confinado',
      'animais peçonhentos',
      'gases e vapores',
      'poeiras',
      'fumos metálicos',
      'vetores',
      'prensamento',
      'iluminação inadequada',
      'centelhas',
      'projeção de partículas',
      'radiações ionizantes',
      'radiações não ionizantes',
      'incêndio/explosão',
      'ruído',
      'vibrações',
      'trabalho a quente',
      'queda de altura',
      'tropeço',
      'umidade',
      'piso escorregadio',
      'transporte manual de carga',
      'cortantes/perfurantes',
      'postura inadequada/ergonomia',
      'ferramentas que geram risco',
      'queda de materiais',
      'rompimento de cabos',
      'intempéries',
    ]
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
      [
        'Escavação de vala',
        [
          'Liberar área e sinalizar',
          'Marcar e escavar',
          'Escoramento da vala',
          'Assentamento',
          'Retroescavação e compactação',
          'Encerramento',
        ],
      ],
      [
        'Meio-fio e pavimentação CBUQ',
        [
          'Liberar frente',
          'Pintura de ligação',
          'Forma e lança de CBUQ',
          'Compactação',
          'Reabertura ao tráfego',
        ],
      ],
      [
        'Formas, armação e concretagem',
        ['Montagem de forma', 'Armação', 'Passagem de ferragens', 'Concretagem', 'Desforma'],
      ],
      [
        'Instalações elétricas',
        [
          'Desenergização e LOTO',
          'Teste de ausência de tensão',
          'Execução',
          'Reenergização e teste',
        ],
      ],
      [
        'Betoneira, serra circular, policorte e furadeira',
        ['Posicionar e nivelar', 'Pré-uso NR-12', 'Operação', 'Limpeza e LOTO ao fim'],
      ],
    ]

    const mapModelo = {}
    biblioteca.forEach(([servico, etapas]) => {
      mapModelo[servico] = seedUm(existente('sst_apr_modelo'), 'servico', servico, {
        servico,
        descricao_atividade:
          'Execução de ' +
          servico.toLowerCase() +
          ' em canteiro (modelo — validar com responsável técnico).',
        ambiente: 'Canteiro de obras; validar característica do ambiente com responsável técnico.',
        etapas: etapas.map((t, i) => ({
          etapa: t,
          ordem: i + 1,
          perigos: 'validar com responsável técnico',
          consequencias: 'validar com responsável técnico',
          probabilidade: 3,
          severidade: 3,
          controles: [{ hierarquia: 'EPC', medida: 'validar com responsável técnico' }],
          risco_residual: 'Médio',
        })),
        epis_requeridos: [
          'Capacete de segurança',
          'Botina de segurança',
          'Luva de raspa',
          'Óculos de proteção',
        ],
        epcs_requeridos: ['Sinalização e isolamento', 'Proteção coletiva'],
        riscos_check: RISCOS_CHECK.map((r) => ({ risco: r, marcado: false })),
        interferencia_terceiros: false,
        at: true,
      })
    })

    // APRs -------------------------------------------------------------------
    const obrasSeed = app.findRecordsByFilter('obras', '', '-created', 2, 0)
    const obra1 = obrasSeed.length > 0 ? obrasSeed[0] : null
    if (obra1) {
      const apr1 = seedUm(existente('sst_apr'), 'codigo', 'APR-0001', {
        obra: obra1.id,
        numero: 1,
        codigo: 'APR-0001',
        revisao: 'rev.00',
        modelo: mapModelo['Escavação de vala'] ? mapModelo['Escavação de vala'].id : '',
        solicitante: 'Engenharia Planner',
        cliente: 'Cliente exemplo',
        data_hora_inicio: dias(0),
        setor_frente: 'Frente 1 — vala',
        tipo: 'Planejada',
        descricao_atividade: 'Escavação de vala para rede de águas pluviais (exemplo).',
        ambiente: 'Área externa, terreno natural, tráfego de máquinas próximo.',
        etapas: [
          {
            etapa: 'Liberar área e sinalizar',
            ordem: 1,
            perigos: 'atropelamento, colisão',
            consequencias: 'atropelamento de trabalhador',
            probabilidade: 2,
            severidade: 4,
            controles: [
              { hierarquia: 'administrativa', medida: 'sinalizar e isolar com fita zebrada' },
            ],
            risco_residual: 'Baixo',
          },
          {
            etapa: 'Escavar',
            ordem: 2,
            perigos: 'desmoronamento, queda de materiais',
            consequencias: 'soterramento',
            probabilidade: 3,
            severidade: 5,
            controles: [{ hierarquia: 'EPC', medida: 'escoramento e talude conforme projeto' }],
            risco_residual: 'Médio',
          },
        ],
        riscos_check: RISCOS_CHECK.map((r) => ({
          risco: r,
          marcado: r === 'desmoronamento' || r === 'queda de materiais' || r === 'colisão',
        })),
        epis_requeridos: [
          'Capacete de segurança',
          'Botina de segurança',
          'Luva de raspa',
          'Óculos de proteção',
        ],
        epcs_requeridos: ['Fita zebrada de sinalização', 'Escoramento'],
        o_que_devo_fazer: OQDEVO.map((t, i) => ({ texto: t, ordem: i + 1 })),
        interferencia: null,
        autorizados: [],
        status: 'Aprovada',
        valida_ate: dias(30),
        risco_maximo: 15,
        aprovado_por_seg: 'Segurança do Trabalho',
        aprovado_por_lider: 'Encarregado',
        aprovado_em: dias(0),
        criado_por: SEED,
      })
      seedUm(existente('sst_apr'), 'codigo', 'APR-0002', {
        obra: obra1.id,
        numero: 2,
        codigo: 'APR-0002',
        revisao: 'rev.00',
        modelo: mapModelo['Formas, armação e concretagem']
          ? mapModelo['Formas, armação e concretagem'].id
          : '',
        solicitante: 'Produção',
        cliente: 'Cliente exemplo',
        data_hora_inicio: dias(0),
        setor_frente: 'Frente 2 — laje',
        tipo: 'Planejada',
        descricao_atividade: 'Montagem de forma e concretagem de laje (exemplo pendente).',
        ambiente: 'Canteiro, trabalho em altura no perímetro da laje.',
        etapas: [
          {
            etapa: 'Montagem de forma',
            ordem: 1,
            perigos: 'queda de altura, queda de materiais',
            consequencias: 'fratura grave',
            probabilidade: 3,
            severidade: 5,
            controles: [{ hierarquia: 'EPC', medida: 'guarda-corpo e rodapé no perímetro' }],
            risco_residual: 'Médio',
          },
        ],
        riscos_check: RISCOS_CHECK.map((r) => ({
          risco: r,
          marcado: r === 'queda de altura' || r === 'queda de materiais',
        })),
        epis_requeridos: [
          'Capacete de segurança',
          'Botina de segurança',
          'Luva de raspa',
          'Óculos de proteção',
        ],
        epcs_requeridos: ['Guarda-corpo', 'Rede de proteção'],
        o_que_devo_fazer: OQDEVO.map((t, i) => ({ texto: t, ordem: i + 1 })),
        autorizados: [],
        status: 'Pendente',
        risco_maximo: 15,
        criado_por: SEED,
      })

      // OS por função (Encarregado) + OS operacional --------------------------
      let encFuncao = null
      try {
        encFuncao = app.findFirstRecordByFilter('sst_funcao', "nome = 'Encarregado'")
      } catch (_) {}
      if (encFuncao) {
        seedUm(existente('sst_os_funcao'), 'funcao', encFuncao.id, {
          funcao: encFuncao.id,
          obra: obra1.id,
          versao: 1,
          revisao: 'rev.00',
          riscos: [
            {
              risco: 'queda de materiais',
              medida: 'usar capacete e não permanecer sob carga suspensa',
            },
            {
              risco: 'esforço físico intenso',
              medida: 'usar carrinho e transporte manual adequado',
            },
          ],
          medidas_prevencao: [
            { medida: 'Participar do DDS diário' },
            { medida: 'Usar EPI obrigatório da função' },
          ],
          epis_obrigatorios: [
            { descricao: 'Capacete de segurança' },
            { descricao: 'Botina de segurança' },
            { descricao: 'Luva de raspa' },
            { descricao: 'Óculos de proteção' },
          ],
          procedimentos: [
            { p: 'Seguir APR da atividade' },
            { p: 'Reportar imediatamente qualquer incidente' },
          ],
          proibicoes: [
            { p: 'Não operar máquinas sem treinamento' },
            { p: 'Não retirar proteções coletivas' },
          ],
          emergencia: 'Telefones de emergência: validar com responsável técnico.',
          consequencias:
            'Descumprir esta OS sujeita o colaborador às medidas disciplinares previstas em lei.',
          criado_por: SEED,
        })
      }
      const osOp = seedUm(existente('sst_os_operacional'), 'codigo', 'OS-0001', {
        obra: obra1.id,
        numero: 1,
        codigo: 'OS-0001',
        revisao: 'rev.00',
        solicitante: 'Produção',
        local_frente: 'Frente 1 — vala',
        descricao_servico: 'Escavação de vala para drenagem (exemplo).',
        data_prevista: dias(0),
        hora_inicio: '07:30',
        hora_fim: '17:00',
        equipe: [],
        equipamentos: [{ descricao: 'Retroescavadeira' }],
        materiais: 'Tubos, brita (exemplo)',
        apr: apr1 ? apr1.id : '',
        status: 'Aberta',
        criado_por: SEED,
      })

      // PT de altura (executantes só entram se estiverem APTOS agora) ---------
      const r = new Record(existente('sst_pt'))
      r.set('obra', obra1.id)
      r.set('numero', 1)
      r.set('codigo', 'PT-0001')
      r.set('revisao', 'rev.00')
      r.set('tipo', 'Altura (NR-35)')
      r.set('apr', apr1 ? apr1.id : '')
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
      r.set('versos', [
        {
          area: 'geral',
          itens: [
            { texto: 'EPIs/EPCs conferidos', ok: true },
            { texto: 'Equipe treinada para a atividade', ok: true },
          ],
        },
        {
          area: 'altura',
          itens: [
            { texto: 'Ancoragem verificada', ok: true },
            { texto: 'Linha de vida instalada', ok: true },
            { texto: 'Isolamento da área sob a atividade', ok: true },
          ],
        },
      ])
      r.set('status', 'Aberta')
      r.set('criado_por', SEED)
      let ptSeed = null
      try {
        ptSeed = app.findFirstRecordByFilter('sst_pt', "codigo = 'PT-0001'")
      } catch (_) {}
      if (!ptSeed) {
        app.save(r)
        ptSeed = r
      }
      // executantes aptos AGORA: colaboradores Ativo, ASO/treinamento futuros e OS assinada
      const hoje = new Date().toISOString().slice(0, 10)
      app
        .findRecordsByFilter('sst_colaborador', 'situacao = "Ativo"', 'nome', 3, 0)
        .forEach((c) => {
          const aso = (c.getString('aso_validade') || '').slice(0, 10)
          const tre = (c.getString('treinamento_validade') || '').slice(0, 10)
          if (aso && tre && aso >= hoje && tre >= hoje && c.getBool('os_assinada')) {
            const ex = new Record(existente('sst_pt_executante'))
            ex.set('pt', ptSeed.id)
            ex.set('colaborador', c.id)
            ex.set('aptidao_esp', 'Treinamento de altura válido')
            ex.set('criado_por', SEED)
            try {
              app.save(ex)
            } catch (err) {
              console.log('[0024] executante seed pulado: ' + err)
            }
          }
        })
      void osOp
    }

    // Inspeção de canteiro com 2 NCs ------------------------------------------
    if (obra1) {
      const temInsp = (() => {
        try {
          return (
            app.findRecordsByFilter('sst_inspecao_canteiro', 'obra = {:o}', '', 1, 0, {
              o: obra1.id,
            }).length > 0
          )
        } catch (_) {
          return false
        }
      })()
      if (!temInsp) {
        const ir = new Record(existente('sst_inspecao_canteiro'))
        ir.set('obra', obra1.id)
        ir.set('data', dias(0))
        ir.set('area', 'Áreas de vivência (NR-24)')
        ir.set('inspetor', 'Segurança do Trabalho')
        ir.set('itens', [
          {
            texto: 'Vestiários limpos e arejados',
            ok: true,
            nc: '',
            nc_prazo: '',
            nc_resp: '',
            nc_verificado: false,
          },
          {
            texto: 'Refeitório adequado',
            ok: false,
            nc: 'Pia do refeitório obstruída',
            nc_prazo: dias(7),
            nc_resp: 'Encarregado',
            nc_verificado: false,
          },
          {
            texto: 'Ambulatório com materiais de primeiros socorros',
            ok: false,
            nc: 'Reposição de curativos',
            nc_prazo: dias(3),
            nc_resp: 'Segurança do Trabalho',
            nc_verificado: false,
          },
        ])
        ir.set('conforme', false)
        ir.set('criado_por', SEED)
        app.save(ir)
      }
    }

    // Relacionamentos internos da Fase 2, agora que todas as coleções existem
    // (padrão da 0022: o campo nasce depois, via fields.add).
    ligaDepois(existente('sst_apr'), 'os_vinculada', existente('sst_os_operacional')?.id || '')
    ligaDepois(existente('sst_os_operacional'), 'apr', existente('sst_apr')?.id || '')
    ligaDepois(existente('sst_os_operacional'), 'pt', existente('sst_pt')?.id || '')
    const colPtR = existente('sst_pt')
    const colPtExec = existente('sst_pt_executante')
    if (colPtR && colPtExec && existente('sst_apr')) {
      const fPtApr = colPtR.fields.getByName('apr')
      if (fPtApr && fPtApr.collectionId !== existente('sst_apr').id) {
        fPtApr.collectionId = existente('sst_apr').id
        app.save(colPtR)
      }
      const fPtPt = colPtExec.fields.getByName('pt')
      if (fPtPt && fPtPt.collectionId !== colPtR.id) {
        fPtPt.collectionId = colPtR.id
        app.save(colPtExec)
      }
    }

    console.log('[0024] SST Fase 2: schema e seed idempotente aplicados.')
  },
  (app) => {
    // down: apenas remove as coleções criadas nesta fase (seed sai junto)
    ;[
      'sst_inspecao_canteiro',
      'sst_pt_executante',
      'sst_pt',
      'sst_os_operacional',
      'sst_os_funcao',
      'sst_apr',
      'sst_apr_modelo',
    ].forEach((n) => {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    })
  },
)
