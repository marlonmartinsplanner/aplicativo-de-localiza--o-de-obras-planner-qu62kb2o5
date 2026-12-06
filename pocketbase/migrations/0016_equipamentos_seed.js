// Migração 0016 — SEED do módulo EQUIPAMENTOS: modelos de checklist validados
// pelo usuário (furadeira 7 itens, martelete 9, ferramentas manuais por lote,
// estacionários NR-12 33 itens, máquinas/veículos 73 itens) e parâmetros de
// configuração (tolerâncias e antecedência — tudo editável no app).
//
// Itens críticos pré-marcados (validação do usuário, sujeita a ajuste):
// freios, direção, cinto, alarme de ré, extintor, proteções de partes móveis,
// botoeira de emergência, aterramento, travas e pinos, vazamentos relevantes,
// trincas no chassi, cabo/plugue danificado em ferramenta elétrica.
//
// NOTA (ordem): aplica-se depois da 0015, que cria as coleções equip_*.
// NOTA: todo o corpo fica DENTRO do migrate — o runtime goja não aceita
// declarações fora dele (nem funções auxiliares, nem const de módulo).
// Os helpers recebem o NOME da coleção (string), nunca o objeto Collection.

migrate(
  (app) => {
    function it(l) {
      // l: [texto, critico]
      return { texto: l[0], critico: !!l[1] }
    }

    function upsertModelo(app, nome, tipo, classe, itens, grupos) {
      let rec
      try {
        rec = app.findFirstRecordByFilter(
          'equip_modelos_checklist',
          "nome = '" + nome.replace(/'/g, "\\'") + "'",
        )
      } catch (_) {
        rec = null
      }
      if (!rec) {
        rec = new Record(app.findCollectionByNameOrId('equip_modelos_checklist'))
        rec.set('nome', nome)
      }
      rec.set('tipo', tipo)
      rec.set('aplicavel_classe', classe)
      rec.set('ativo', true)
      if (grupos)
        rec.set(
          'itens',
          itens.map(function (i, ix) {
            return { ordem: ix + 1, grupo: grupos[ix] || '', texto: i.texto, critico: i.critico }
          }),
        )
      else
        rec.set(
          'itens',
          itens.map(function (i, ix) {
            return { ordem: ix + 1, grupo: '', texto: i.texto, critico: i.critico }
          }),
        )
      app.save(rec)
      console.log('[0016] modelo de checklist: ' + nome + ' (' + itens.length + ' itens)')
    }

    function upsertParam(app, parametro, valor, descricao) {
      let rec
      try {
        rec = app.findFirstRecordByFilter('equip_config', "parametro = '" + parametro + "'")
      } catch (_) {
        rec = null
      }
      if (!rec) {
        rec = new Record(app.findCollectionByNameOrId('equip_config'))
        rec.set('parametro', parametro)
        rec.set('valor', valor)
        rec.set('descricao', descricao)
        app.save(rec)
        console.log('[0016] parâmetro: ' + parametro)
      }
    }

    // ---------- Furadeira (7 itens) ----------
    upsertModelo(app, 'Furadeira — pré-uso', 'Pré-uso', 'B', [
      it(['Corpo da máquina (trincas/quebras)', false]),
      it(['Condição do cabo', true]),
      it(['Plugue do cabo', true]),
      it(['Interruptor', false]),
      it(['Condição do mandril', false]),
      it(['Chave de mandril presente', false]),
      it(['Teste funcional', false]),
    ])

    // ---------- Martelete (9 itens) ----------
    upsertModelo(app, 'Martelete — pré-uso', 'Pré-uso', 'B', [
      it(['Corpo da máquina (trincas/quebras)', false]),
      it(['Condição do cabo', true]),
      it(['Plugue do cabo', true]),
      it(['Interruptor', false]),
      it(['Engate', false]),
      it(['Ferramentas rompedoras', false]),
      it(['Trava de segurança de fixação', false]),
      it(['Sistema absorvedor de impacto', false]),
      it(['Teste funcional', false]),
    ])

    // ---------- Pré-uso de ferramentas manuais por lote (classe A) ----------
    // Sem itens ferroviários (tenaz de trilho/dormente, apito) — premissa validada.
    const ferramentas = [
      'Pá',
      'Garfo',
      'Enxada',
      'Foice',
      'Picareta',
      'Carrinho de mão',
      'Cavadeira',
      'Alavanca',
      'Marreta',
      'Enxadão',
      'Machado',
      'Martelo',
      'Lima',
      'Motosserra',
    ]
    const criterios = [
      'Trincas',
      'Quebras',
      'Tamanho',
      'Aderência',
      'Farpa',
      'Fixação',
      'Rebarbas',
      'Desgaste',
      'Afiação',
    ]
    const itensLote = []
    for (const f of ferramentas) {
      for (const c of criterios) itensLote.push(it([f + ' — ' + c, false]))
    }
    itensLote.push(it(['Motosserra — folga da corrente', true]))
    upsertModelo(app, 'Ferramentas manuais (lote) — pré-uso', 'Lote', 'A', itensLote)

    // ---------- Estacionários NR-12 (33 itens, Mecânica/geral + Elétrica) ----------
    const estMecanica = [
      it(['Correia da hélice do motor', false]),
      it(['Óleo do motor', false]),
      it(['Óleo hidráulico', false]),
      it(['Coletor de serragem', false]),
      it(['Reservatório de ar', false]),
      it(['Base bem fixada', false]),
      it(['Identificação com nome dos operadores', false]),
      it(['Delimitação da área', false]),
      it(['Proteção de partes rotativas', true]),
      it(['Proteção de partes quentes', false]),
      it(['Coifa de proteção do disco', true]),
      it(['Chave de emergência tipo botoeira', true]),
      it(['Proteção contra intempéries', false]),
      it(['Vazamentos', true]),
      it(['Travas, pinos e contrapinos', true]),
      it(['Lâmpadas com proteção', false]),
      it(['Escadas de acesso', false]),
      it(['Selo NR-12', false]),
      it(['Crachá', false]),
      it(['Histórico de manutenção', false]),
      it(['Assento adequado', false]),
      it(['Extintor', true]),
      it(['Condições do local', false]),
      it(['Sinalização', false]),
      it(['Bacia de contenção', false]),
      it(['Proteção nas molas espirais', false]),
    ]
    const estEletrica = [
      it(['Painel conforme projeto', false]),
      it(['Chave de acionamento', false]),
      it(['Cabeamento em eletroduto sem improvisos', false]),
      it(['Tomadas de piso com caixa protetora', false]),
      it(['Motor com desligamento automático', false]),
      it(['Aterramento', true]),
      it(['Outros', false]),
    ]
    const estGrupos = []
      .concat(
        estMecanica.map(function () {
          return 'Mecânica/geral'
        }),
      )
      .concat(
        estEletrica.map(function () {
          return 'Elétrica'
        }),
      )
    upsertModelo(
      app,
      'Equipamento estacionário — NR-12',
      'Pré-uso',
      'C',
      estMecanica.concat(estEletrica),
      estGrupos,
    )

    // ---------- Máquinas e veículos (73 itens, 3 grupos) ----------
    const maqMecanica = [
      it(['Capotaria/cabine', false]),
      it(['Cinto de segurança', true]),
      it(['Para-choque e chaparias', false]),
      it(['Para-brisa', false]),
      it(['Para-barro', false]),
      it(['Extintor', true]),
      it(['Tanque', false]),
      it(['Pneus/esteira', false]),
      it(['Suspensão', false]),
      it(['Folgas nos cubos', false]),
      it(['Estabilizadores', false]),
      it(['Chassi (trincas)', true]),
      it(['Correias e hélice', false]),
      it(['Reservatório de ar', false]),
      it(['Arrefecimento', false]),
      it(['Sistema de abastecimento', false]),
      it(["Bomba d'água", false]),
      it(['Direção hidráulica', true]),
      it(['Cruzetas e cardã', false]),
      it(['Barras e terminais de direção', true]),
      it(['Direção (folgas e vibrações)', true]),
      it(['Freio de serviço', true]),
      it(['Freio de estacionamento', true]),
      it(['Embreagem', false]),
      it(['Filtros e óleo', false]),
      it(['Câmbio/transmissão', false]),
      it(['Partes móveis do compressor protegidas', true]),
      it(['Caçamba e acionamento', false]),
      it(['Sistema de giro', false]),
      it(['Pino da articulação central', true]),
      it(['Concha/lâmina', false]),
      it(['Sistema hidráulico da báscula', false]),
      it(['Funcionamento do motor', false]),
      it(['Vazamentos', true]),
      it(['Lubrificação', false]),
      it(['Fumaça preta', false]),
      it(['Travamento da cabine', false]),
    ]
    const maqEspecificos = [
      it(['Alarme sonoro de ré', true]),
      it(['Assento do operador', false]),
      it(['Cinto de segurança do operador', true]),
      it(['Dispositivo de bloqueio do equipamento', false]),
      it(['Espelhos retrovisores', false]),
      it(['Escada de acesso e pegadores', false]),
      it(['Estribos e plataformas', false]),
      it(['Hidrômetro/horímetro funcionando', false]),
      it(['Indicador de nível de combustível', false]),
      it(['Limpador de para-brisa', false]),
      it(['Pino trava da caçamba', true]),
      it(['Rotulagem/pintura de identificação', false]),
      it(['Saída de emergência', false]),
      it(['Sistema de arrefecimento do motor', false]),
      it(['Sistema hidráulico geral', false]),
      it(['Vidros e cortinas de proteção', false]),
      it(['Manômetro de pressão', false]),
      it(['Silenciador/escapamento', false]),
      it(['Tanque de combustível sem vazamentos', true]),
      it(['Torque das porcas de roda', false]),
      it(['Balanças e amarração de carga', false]),
      it(['Painel de instrumentos', false]),
      it(['Compartimento de ferramentas', false]),
      it(['Documentação do equipamento a bordo', false]),
      it(['Manual do operador disponível', false]),
    ]
    const maqEletrico = [
      it(['Faróis', false]),
      it(['Lanternas', false]),
      it(['Indicadores', false]),
      it(['Luz de ré/freio/placa', false]),
      it(['Painel elétrico', false]),
      it(['Buzina', false]),
      it(['Alarme sonoro de ré (elétrico)', true]),
      it(['Ar-condicionado', false]),
      it(['Gerador', false]),
      it(['Alternador', false]),
      it(['Motor de arranque', false]),
      it(['Bateria', false]),
      it(['Aterramento (máquinas estacionárias)', true]),
      it(['Iluminação de trabalho', false]),
      it(['Fiação sem emendas improvisadas', true]),
      it(['Chave geral com bloqueio', false]),
      it(['Sirene de movimento', false]),
      it(['Sensor de proximidade', false]),
      it(['Conector de bateria protegido', false]),
      it(['Relés e fusíveis adequados', false]),
    ]
    const maqGrupos = []
      .concat(
        maqMecanica.map(function () {
          return 'Mecânica/geral'
        }),
      )
      .concat(
        maqEspecificos.map(function () {
          return 'Específicos de equipamento'
        }),
      )
      .concat(
        maqEletrico.map(function () {
          return 'Elétrico'
        }),
      )
    upsertModelo(
      app,
      'Máquina/veículo — inspeção',
      'Pré-uso',
      'D',
      maqMecanica.concat(maqEspecificos, maqEletrico),
      maqGrupos,
    )

    // ---------- Parâmetros de configuração (editáveis no app) ----------
    const params = [
      [
        'tolerancia_horimetro_horas',
        0.5,
        'Tolerância entre horímetro inicial e final do último lançamento (horas, 1 casa)',
      ],
      [
        'tolerancia_horas_horimetro',
        0.5,
        'Tolerância entre horas apontadas e diferença de horímetro (horas)',
      ],
      ['antecedencia_os_dias', 7, 'Antecedência padrão para gerar OS preventiva (dias)'],
      ['alerta_documento_dias', 30, 'Alerta de vencimento de documentos (dias antes)'],
    ]
    for (const p of params) upsertParam(app, p[0], p[1], p[2])
    console.log('[0016] seed OK: ' + app.countRecords('equip_modelos_checklist') + ' modelos.')
  },
  (app) => {
    for (const n of [
      'Furadeira — pré-uso',
      'Martelete — pré-uso',
      'Ferramentas manuais (lote) — pré-uso',
      'Equipamento estacionário — NR-12',
      'Máquina/veículo — inspeção',
    ]) {
      try {
        const rec = app.findFirstRecordByFilter(
          'equip_modelos_checklist',
          "nome = '" + n.replace(/'/g, "\\'") + "'",
        )
        if (rec) app.delete(rec)
      } catch (_) {}
    }
    try {
      for (const r of app.findRecordsByFilter('equip_config', 'parametro != ""', '', 0, 0))
        app.delete(r)
    } catch (_) {}
  },
)
