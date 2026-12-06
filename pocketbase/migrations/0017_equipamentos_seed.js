// Migração 0017 — SEED operacional do módulo EQUIPAMENTOS:
// ~30 ativos (classes A em lote por obra, B serializados com CAF, C estacionários,
// D máquinas/veículos com placa e horímetro), 2 contratos de locação com franquia
// (unidade 'hora', pro_rata, status Ativo) e 1 mês de partes diárias dos
// equipamentos locados (dias úteis, minutos inteiros, horímetro com 1 casa).
//
// NOTA: idempotente — cada registro é buscado pelo código/número antes de criar.
// NOTA: todo o corpo fica DENTRO do migrate — o runtime goja não aceita
// declarações fora dele. Helpers recebem o NOME da coleção (string).

migrate(
  (app) => {
    function existir(nomeColecao, filtro) {
      try {
        return app.findFirstRecordByFilter(nomeColecao, filtro)
      } catch (_) {
        return null
      }
    }

    function obraPorCodigo(codigo) {
      const rec = existir('obras', "codigo = '" + codigo + "'")
      return rec ? rec.id : ''
    }

    // Obras reais (por código — seguro em replay)
    const OB_SEDE = obraPorCodigo('OBR')
    const OB_ASC = obraPorCodigo('OBR-000007')
    const OB_DRUMMOND = obraPorCodigo('OBR-000033')
    const OB_INHAUMA = obraPorCodigo('OBR-000039')
    const OB_CONGONHAS = obraPorCodigo('OBR-000042')
    const obrasClasse = {
      A: [OB_SEDE, OB_ASC, OB_DRUMMOND, OB_INHAUMA, OB_CONGONHAS],
      B: [OB_SEDE, OB_ASC, OB_DRUMMOND],
      C: [OB_SEDE, OB_ASC],
      D: [OB_SEDE, OB_INHAUMA, OB_CONGONHAS],
    }

    // ---------- Categorias ligadas aos modelos de checklist (0016) ----------
    function categoriaId(nome, classe, modeloNome) {
      if (existir('equip_categorias', "nome = '" + nome + "' && classe = '" + classe + "'"))
        return null
      const rec = new Record(app.findCollectionByNameOrId('equip_categorias'))
      rec.set('nome', nome)
      rec.set('classe', classe)
      if (modeloNome) {
        const m = existir('equip_modelos_checklist', "nome = '" + modeloNome + "'")
        if (m) rec.set('modelo_checklist', m.id)
      }
      app.save(rec)
      return rec.id
    }
    const CAT_MANUAL = categoriaId(
      'Ferramenta manual (lote)',
      'A',
      'Ferramentas manuais (lote) — pré-uso',
    )
    const CAT_FURADEIRA = categoriaId('Furadeira', 'B', 'Furadeira — pré-uso')
    const CAT_MARTELETE = categoriaId('Martelete', 'B', 'Martelete — pré-uso')
    const CAT_ESTACIONARIO = categoriaId(
      'Equipamento estacionário',
      'C',
      'Equipamento estacionário — NR-12',
    )
    const CAT_MAQUINA = categoriaId('Máquina/veículo', 'D', 'Máquina/veículo — inspeção')

    // ---------- Ativos ----------
    // [classe, descrição, origem, fabricante, modelo, extra]
    const defsA = [
      ['Pá quadrada (lote)', 'Tramontina', '43170/205', { quantidade: 12, unidade: 'un' }],
      ['Picareta (lote)', 'Tramontina', '55555/105', { quantidade: 8, unidade: 'un' }],
      ['Carrinho de mão (lote)', 'Trapp', 'MC-65', { quantidade: 10, unidade: 'un' }],
      ['Cavadeira (lote)', 'Tramontina', '43111/105', { quantidade: 6, unidade: 'un' }],
      ['Marreta (lote)', 'Gedore', '660', { quantidade: 5, unidade: 'un' }],
      ['Enxada e enxadão (lote)', 'Tramontina', '55000', { quantidade: 9, unidade: 'un' }],
    ]
    const defsB = [
      [
        'Furadeira de impacto 3/8" 700W',
        'Bosch',
        'GSR 7-14 E',
        { serie: 'BSH-FD-2201', tensao: '220V', categoria: CAT_FURADEIRA },
      ],
      [
        'Furadeira de impacto 1/2" 750W',
        'Makita',
        'HP1631',
        { serie: 'MK-FD-1145', tensao: '127V', categoria: CAT_FURADEIRA },
      ],
      [
        'Martelete rompedor SDS-Plus 800W',
        'Bosch',
        'GBH 2-26',
        { serie: 'BSH-MR-3302', tensao: '220V', categoria: CAT_MARTELETE },
      ],
      [
        'Martelete perfurador 720W',
        'Makita',
        'HR2470',
        { serie: 'MK-MP-1180', tensao: '127V', categoria: CAT_MARTELETE },
      ],
      [
        'Esmerilhadeira angular 4.1/2" 750W',
        'Bosch',
        'GWS 750',
        { serie: 'BSH-EM-4410', tensao: '220V' },
      ],
      [
        'Esmerilhadeira angular 7" 2200W',
        'Makita',
        'GA7020',
        { serie: 'MK-EM-1216', tensao: '220V' },
      ],
      [
        'Parafusadeira/furadeira 18V (kit)',
        'Dewalt',
        'DCD776',
        { serie: 'DW-PF-5520', tensao: '18V bateria' },
      ],
      ['Serra circular 7.1/4" 1400W', 'Makita', '5704R', { serie: 'MK-SC-1311', tensao: '220V' }],
      ['Lixadeira orbital 350W', 'Bosch', 'GSS 230', { serie: 'BSH-LO-4518', tensao: '127V' }],
      ['Trena a laser 40m', 'Bosch', 'GLM 40', { serie: 'BSH-TL-4607', tensao: 'pilha AAA' }],
    ]
    const defsC = [
      ['Betoneira 400L', 'Cramer', '400 ES', { potencia: '3 CV', tensao: '220V trifásico' }],
      [
        'Serra circular de bancada 1.5 CV',
        'Schulz',
        'SC-12',
        { potencia: '1,5 CV', tensao: '220V' },
      ],
      [
        'Compressor de ar 25 pés 250L',
        'Schulz',
        'CSV 25/250',
        { potencia: '7,5 CV', tensao: '220/380V' },
      ],
      [
        'Compactador de placa 550 kg',
        'Wacker Neuson',
        'DPU 5545',
        { potencia: '5,5 HP', tensao: 'gasolina' },
      ],
      ['Vibrador de imersão 48 mm', 'Sommer', 'SG-48', { potencia: '5 CV', tensao: '220V' }],
      ['Betoneira 250L', 'Menegotti', '250 Plus', { potencia: '2 CV', tensao: '127V' }],
    ]
    const defsD = [
      [
        'Retroescavadeira 4x2 78 kW',
        'Case',
        '580N',
        { placa: 'FLU-7A21', ano: 2019, horimetro: 12500.5, odometro: 42300 },
      ],
      [
        'Caminhão caçamba 6m³',
        'Mercedes-Benz',
        'Atego 1725',
        { placa: 'FLU-8B32', ano: 2020, horimetro: 8300.2, odometro: 118500 },
      ],
      [
        'Pá carregadeira 95 kW',
        'Caterpillar',
        '930M',
        { placa: '', ano: 2018, horimetro: 9800.8, odometro: 0 },
      ],
      [
        'Motoniveladora 112 kW',
        'Komatsu',
        'GD555',
        { placa: '', ano: 2017, horimetro: 14200.1, odometro: 0 },
      ],
      [
        'Rolo compactador liso 10 t',
        'Dynapac',
        'CA152',
        { placa: '', ano: 2019, horimetro: 6100.4, odometro: 0 },
      ],
      [
        'Caminhão pipa 8.000 L',
        'Volkswagen',
        'Delivery 13.180',
        { placa: 'FLU-9C43', ano: 2021, horimetro: 5400.9, odometro: 76500 },
      ],
      [
        'Escavadeira hidráulica 22 t',
        'Komatsu',
        'PC200-8',
        { placa: '', ano: 2016, horimetro: 15600.3, odometro: 0 },
      ],
      [
        'Caminhão basculante 10m³',
        'Ford',
        'Cargo 1719',
        { placa: 'FLU-0D54', ano: 2018, horimetro: 9700.6, odometro: 132000 },
      ],
    ]

    let seqA = 0
    let seqB = 0
    let seqC = 0
    let seqD = 0
    let contador = 0

    function criarAtivo(classe, descricao, origem, fabricante, modelo, extra) {
      const codigo = 'CAF-' + classe + '-' + ('000' + ++contador).slice(-3)
      if (existir('equip_ativos', "codigo_caf = '" + codigo + "'")) return null
      const rec = new Record(app.findCollectionByNameOrId('equip_ativos'))
      rec.set('codigo_caf', codigo)
      rec.set('descricao', descricao)
      rec.set('classe', classe)
      rec.set('origem', origem)
      rec.set('fabricante', fabricante)
      rec.set('modelo', modelo)
      const CATS = { A: CAT_MANUAL, B: extra.categoria, C: CAT_ESTACIONARIO, D: CAT_MAQUINA }
      if (CATS[classe]) rec.set('categoria', CATS[classe])
      if (extra.serie) rec.set('numero_serie', extra.serie)
      if (extra.placa) rec.set('placa', extra.placa)
      if (extra.chassi) rec.set('chassi', extra.chassi)
      if (extra.ano) rec.set('ano', extra.ano)
      if (extra.potencia) rec.set('potencia', extra.potencia)
      if (extra.tensao) rec.set('tensao', extra.tensao)
      if (extra.horimetro != null) rec.set('horimetro', extra.horimetro)
      if (extra.odometro != null) rec.set('odometro', extra.odometro)
      if (extra.status) rec.set('status', extra.status)
      else rec.set('status', 'Disponível')
      rec.set('responsavel', 'Almoxarifado central')
      rec.set('criado_por', 'seed-0017')
      app.save(rec)
      return rec.id
    }

    for (const d of defsA) {
      const obras = obrasClasse.A
      const obra = obras[seqA % obras.length]
      const id = criarAtivo('A', d[0], 'Próprio', d[1], d[2], Object.assign({ obra: obra }, d[3]))
      if (id) {
        const obraId = obra
        if (
          obraId &&
          !existir('equip_ativos_lote', "nome = '" + d[0] + "' && obra = '" + obraId + "'")
        ) {
          const lote = new Record(app.findCollectionByNameOrId('equip_ativos_lote'))
          lote.set('nome', d[0])
          lote.set('obra', obraId)
          lote.set('quantidade', d[3].quantidade)
          lote.set('unidade', d[3].unidade)
          lote.set('criado_por', 'seed-0017')
          app.save(lote)
        }
      }
      seqA++
    }
    for (const d of defsB) {
      const obras = obrasClasse.B
      const extra = Object.assign({ obra: obras[seqB % obras.length] }, d[3])
      criarAtivo('B', d[0], 'Próprio', d[1], d[2], extra)
      seqB++
    }
    for (const d of defsC) {
      const obras = obrasClasse.C
      const extra = Object.assign({ obra: obras[seqC % obras.length] }, d[3])
      criarAtivo('C', d[0], 'Próprio', d[1], d[2], extra)
      seqC++
    }
    for (const d of defsD) {
      const obras = obrasClasse.D
      const extra = Object.assign({ obra: obras[seqD % obras.length] }, d[3])
      criarAtivo('D', d[0], 'Próprio', d[1], d[2], extra)
      seqD++
    }

    // ---------- Contratos de locação (franquia, pro_rata, Ativo) ----------
    const RETRO = existir('equip_ativos', "placa = 'FLU-7A21'")
    const CACAMBA = existir('equip_ativos', "placa = 'FLU-8B32'")
    // Locação grava 'Em uso' no ativo (não 'Locado' — não é valor do select)
    for (const a of [RETRO, CACAMBA]) {
      if (a && a.get('status') === 'Disponível') {
        a.set('status', 'Em uso')
        app.save(a)
      }
    }
    const agora = new Date()
    const mesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1)
    const inicioMes =
      mesAnterior.getFullYear() +
      '-' +
      ('0' + (mesAnterior.getMonth() + 1)).slice(-2) +
      '-01 08:00:00.000Z'
    const dataAquisicaoContrato = new Date(agora.getFullYear(), agora.getMonth() - 2, 15)
    const dataInicioContrato =
      dataAquisicaoContrato.getFullYear() +
      '-' +
      ('0' + (dataAquisicaoContrato.getMonth() + 1)).slice(-2) +
      '-15 08:00:00.000Z'

    function criarContrato(
      numero,
      locador,
      ativo,
      obra,
      descricao,
      tarifa,
      franquia,
      horimetroInicial,
    ) {
      if (!ativo) return null
      if (existir('equip_contratos_locacao', "numero = '" + numero + "'")) return null
      const rec = new Record(app.findCollectionByNameOrId('equip_contratos_locacao'))
      rec.set('numero', numero)
      rec.set('locador', locador)
      rec.set('ativo', ativo.id)
      rec.set('descricao_equipamento', descricao)
      if (obra) rec.set('obra', obra)
      rec.set('unidade', 'hora')
      rec.set('tarifa', tarifa)
      rec.set('franquia_horas_mes', franquia)
      rec.set('pro_rata', true)
      rec.set('dias_uteis_apenas', false)
      rec.set('com_operador', true)
      rec.set('com_combustivel', false)
      rec.set('valor_mobilizacao', 1500)
      rec.set('valor_desmobilizacao', 1500)
      rec.set('seguro', 'RCF e RCTR por conta do locador')
      rec.set('data_inicio', dataInicioContrato)
      rec.set('status', 'Ativo')
      rec.set('horimetro_inicial', horimetroInicial)
      app.save(rec)
      return rec.id
    }

    const CT1 = criarContrato(
      'LOC-2026-001',
      'Locadora Beta Máquinas Ltda',
      RETRO,
      OB_INHAUMA || OB_SEDE,
      'Retroescavadeira 4x2 — Case 580N (FLU-7A21)',
      350,
      160,
      12500.5,
    )
    const CT2 = criarContrato(
      'LOC-2026-002',
      'Locadora Gama Equipamentos SA',
      CACAMBA,
      OB_CONGONHAS || OB_SEDE,
      'Caminhão caçamba 6m³ — Mercedes Atego 1725 (FLU-8B32)',
      280,
      180,
      8300.2,
    )

    // ---------- Partes diárias: 1 mês (mês anterior) dos equipamentos locados ----------
    function criarParte(ativoRec, contratoId, obraId, dataISO, horas, parados, operador, frente) {
      const chave =
        "ativo = '" +
        ativoRec.id +
        "' && data >= '" +
        dataISO.slice(0, 10) +
        "' && data < '" +
        dataISO.slice(0, 10) +
        " 23:59:59'"
      if (existir('equip_partes_diarias', chave)) return
      const totalMin = Math.round(horas * 60)
      const minParados = parados.reduce(function (s, p) {
        return s + p.minutos
      }, 0)
      const rec = new Record(app.findCollectionByNameOrId('equip_partes_diarias'))
      rec.set('ativo', ativoRec.id)
      rec.set('obra', obraId || ativoRec.get('obra') || '')
      if (contratoId) rec.set('contrato', contratoId)
      rec.set('data', dataISO)
      rec.set('frente', frente)
      rec.set('operador', operador)
      rec.set('hora_inicio', '07:00')
      rec.set('hora_fim', '17:00')
      rec.set('horimetro_inicial', ativoRec.get('horimetro') || 0)
      const novoH = arred1((ativoRec.get('horimetro') || 0) + horas)
      rec.set('horimetro_final', novoH)
      rec.set('minutos_produtivos', totalMin - minParados)
      rec.set('minutos_parados', parados)
      rec.set('descricao_servico', 'Serviço rotineiro de obra conforme frente de serviço')
      rec.set('status', 'Aprovada')
      rec.set('aprovada_por', 'Engenharia (seed)')
      rec.set('criado_por', 'seed-0017')
      app.save(rec)
      ativoRec.set('horimetro', novoH)
      app.save(ativoRec)
    }

    function arred1(v) {
      return Math.round(v * 10) / 10
    }

    const diasDoMes = []
    const ultimoDia = new Date(mesAnterior.getFullYear(), mesAnterior.getMonth() + 1, 0).getDate()
    for (let d = 1; d <= ultimoDia; d++) {
      const dt = new Date(mesAnterior.getFullYear(), mesAnterior.getMonth(), d)
      const wd = dt.getDay()
      if (wd !== 0 && wd !== 6) diasDoMes.push(dt)
    }
    let totalPartes = 0
    for (const par of [
      {
        ativo: RETRO,
        contrato: CT1,
        obra: OB_INHAUMA || OB_SEDE,
        locadorFixo: 'Locadora Beta Máquinas Ltda',
        operador: 'José Carlos Ribeiro',
        frente: 'Pavimentação — trecho 2',
      },
      {
        ativo: CACAMBA,
        contrato: CT2,
        obra: OB_CONGONHAS || OB_SEDE,
        locadorFixo: 'Locadora Gama Equipamentos SA',
        operador: 'Antônio Marcos Silva',
        frente: 'Transporte de bota-fora',
      },
    ]) {
      if (!par.ativo) continue
      const mesChave =
        mesAnterior.getFullYear() + '-' + ('0' + (mesAnterior.getMonth() + 1)).slice(-2)
      const jaTem = existir(
        'equip_partes_diarias',
        "ativo = '" +
          par.ativo.id +
          "' && data >= '" +
          mesChave +
          "-01' && data < '" +
          mesChave +
          "-28'",
      )
      if (jaTem) continue
      let dia = 0
      for (const dt of diasDoMes) {
        const horas = arred1(8 + (dia % 3) * 0.5)
        const parados =
          dia % 4 === 3
            ? [{ motivo: 'Abastecimento', minutos: 30 }]
            : dia % 7 === 5
              ? [{ motivo: 'Chuva', minutos: 60 }]
              : []
        const iso =
          dt.getFullYear() +
          '-' +
          ('0' + (dt.getMonth() + 1)).slice(-2) +
          '-' +
          ('0' + dt.getDate()).slice(-2) +
          ' 07:00:00.000Z'
        criarParte(par.ativo, par.contrato, par.obra, iso, horas, parados, par.operador, par.frente)
        dia++
        totalPartes++
      }
      // recarrega o ativo para o próximo contrato partir do horímetro atualizado
      const atualizado = existir('equip_ativos', "id = '" + par.ativo.id + "'")
      if (atualizado) par.ativo = atualizado
    }

    console.log(
      '[0017] seed OK: ativos=' +
        app.countRecords('equip_ativos') +
        ' contratos=' +
        app.countRecords('equip_contratos_locacao') +
        ' partes novas=' +
        totalPartes,
    )
  },
  (app) => {
    // Reverso: remove apenas o que a 0017 criou (marcado criado_por = 'seed-0017')
    for (const nome of [
      'equip_partes_diarias',
      'equip_contratos_locacao',
      'equip_ativos',
      'equip_ativos_lote',
    ]) {
      try {
        for (const r of app.findRecordsByFilter(nome, "criado_por = 'seed-0017'", '', 0, 0))
          app.delete(r)
      } catch (_) {}
    }
  },
)
