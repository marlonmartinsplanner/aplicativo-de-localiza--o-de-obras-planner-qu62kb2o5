// Migração 0029 — campos que faltam na live para a UI dos itens C e 3
// (idempotente: adiciona somente o campo ausente; seeds só se não existirem).
//
// - equip_os: ativo_parado, orcamento_*, fotos (se ausentes)
// - equip_modelos_checklist: valores de "tipo" usados pelos seeds (se ausentes)
// - seeds NR-12/NR-35/NR-10/NR-11/NR-18/NR-33 e modelo "Devolução de locação"
// - equip_contratos_locacao: recebimento_*/devolucao_* (se ausentes)
//
// Padrão do projeto: tudo DENTRO de migrate(), construtores tipados, seed idempotente.
// Obs.: "new Field(...)" não existe no JSVM — usar os construtores tipados
// (TextField, NumberField, BoolField, SelectField, FileField, JSONField, DateField).

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"

    function existente(nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    function addField(col, field) {
      const nomes = col.fields.map(function (f) {
        return f.name
      })
      if (nomes.indexOf(field.name) === -1) {
        col.fields.add(field)
        return true
      }
      return false
    }

    function ensureField(nomeCol, field, rotulo) {
      const col = existente(nomeCol)
      if (!col) return
      if (addField(col, field)) {
        app.save(col)
        console.log('[0029] ' + nomeCol + ' ganhou ' + rotulo + '.')
      }
    }

    // ------------------- equip_os: corretiva completa -------------------
    ensureField('equip_os', new BoolField({ name: 'ativo_parado' }), 'ativo_parado')
    ensureField(
      'equip_os',
      new NumberField({ name: 'orcamento_valor', onlyInt: false, min: 0 }),
      'orcamento_valor',
    )
    ensureField(
      'equip_os',
      new TextField({ name: 'orcamento_descricao', max: 1000 }),
      'orcamento_descricao',
    )
    ensureField(
      'equip_os',
      new SelectField({
        name: 'orcamento_status',
        values: ['Pendente', 'Aprovado', 'Reprovado'],
        maxSelect: 1,
      }),
      'orcamento_status',
    )
    ensureField(
      'equip_os',
      new TextField({ name: 'orcamento_aprovado_por', max: 200 }),
      'orcamento_aprovado_por',
    )
    ensureField(
      'equip_os',
      new FileField({
        name: 'fotos',
        maxSelect: 6,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      }),
      'fotos',
    )

    // ------------------- equip_contratos_locacao: recebimento/devolução -------------------
    ensureField(
      'equip_contratos_locacao',
      new FileField({
        name: 'recebimento_foto_horimetro',
        maxSelect: 4,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      }),
      'recebimento_foto_horimetro',
    )
    ensureField(
      'equip_contratos_locacao',
      new FileField({
        name: 'recebimento_documento',
        maxSelect: 4,
        maxSize: 10485760,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      }),
      'recebimento_documento',
    )
    ensureField(
      'equip_contratos_locacao',
      new JSONField({ name: 'recebimento_checklist' }),
      'recebimento_checklist',
    )
    ensureField(
      'equip_contratos_locacao',
      new TextField({ name: 'recebimento_observacoes', max: 1000 }),
      'recebimento_observacoes',
    )
    ensureField(
      'equip_contratos_locacao',
      new TextField({ name: 'recebimento_por', max: 200 }),
      'recebimento_por',
    )
    ensureField(
      'equip_contratos_locacao',
      new FileField({
        name: 'devolucao_foto_horimetro',
        maxSelect: 4,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      }),
      'devolucao_foto_horimetro',
    )
    ensureField(
      'equip_contratos_locacao',
      new JSONField({ name: 'devolucao_checklist' }),
      'devolucao_checklist',
    )
    ensureField(
      'equip_contratos_locacao',
      new TextField({ name: 'devolucao_observacoes', max: 1000 }),
      'devolucao_observacoes',
    )
    ensureField(
      'equip_contratos_locacao',
      new TextField({ name: 'devolucao_por', max: 200 }),
      'devolucao_por',
    )
    ensureField(
      'equip_contratos_locacao',
      new DateField({ name: 'devolucao_data' }),
      'devolucao_data',
    )

    // ------------------- equip_modelos_checklist: valores de tipo usados pelos seeds -------------------
    const TIPOS_SEEDS = [
      'Pré-uso NR-10',
      'Pré-uso NR-11',
      'Pré-uso NR-12',
      'Pré-uso NR-18',
      'Pré-uso NR-33',
      'Pré-uso NR-35',
      'Devolução',
    ]
    const colMod = existente('equip_modelos_checklist')
    if (colMod) {
      const fTipo = colMod.fields.filter(function (f) {
        return f.name === 'tipo'
      })[0]
      if (fTipo) {
        const atuais = fTipo.values || []
        const faltantes = []
        for (const t of TIPOS_SEEDS) {
          if (atuais.indexOf(t) === -1) faltantes.push(t)
        }
        if (faltantes.length > 0) {
          // select: maxSelect deve continuar <= values.length
          const novoMax = Math.max(fTipo.maxSelect || 1, 1)
          fTipo.values = atuais.concat(faltantes)
          if (novoMax > fTipo.values.length) fTipo.maxSelect = fTipo.values.length
          app.save(colMod)
          console.log('[0029] equip_modelos_checklist.tipo ganhou: ' + faltantes.join(', '))
        }
      }
    }

    function seedModelo(nome, tipo, itens) {
      const col = existente('equip_modelos_checklist')
      if (!col) return
      try {
        app.findFirstRecordByFilter('equip_modelos_checklist', "nome = '" + nome + "'")
        return // já existe
      } catch (_) {}
      const rec = new Record(col)
      rec.set('nome', nome)
      rec.set('tipo', tipo)
      rec.set('itens', JSON.stringify(itens))
      rec.set('ativo', true)
      app.save(rec)
      console.log('[0029] modelo semeado: ' + nome)
    }

    const nr18 = [
      {
        texto: 'Proteção contra quedas e queda de materiais (plataformas, guarda-corpo)',
        critico: true,
      },
      { texto: 'Escadas e rampas em bom estado, fixadas e com ângulo adequado', critico: true },
      { texto: 'Passarelas e acessos sinalizados e sem obstáculos', critico: false },
      { texto: 'Ordem e limpeza no canteiro (área do equipamento)', critico: false },
      { texto: 'Dispositivos de parada de emergência funcionando', critico: true },
      { texto: 'Proteção de partes móveis (correias, engrenagens, polias)', critico: true },
      { texto: 'Aterramento e instalação elétrica em conformidade (NR-10)', critico: true },
      { texto: 'Sinalização de segurança das áreas de circulação', critico: false },
      { texto: 'Sistema de comunicação / alerta sonoro funcionando', critico: false },
      { texto: 'EPIs disponíveis para operação do equipamento', critico: true },
    ]
    const nr33 = [
      {
        texto: 'Sinalização e identificação dos espaços confinados (placa de advertência)',
        critico: true,
      },
      { texto: 'Equipamento de medição de gases (medidor multigás) calibrado', critico: true },
      { texto: 'Ventilação forçada disponível e funcionando', critico: true },
      {
        texto: 'Sistema de resgate / içamento (trípode, talha, mosquetões) disponível',
        critico: true,
      },
      { texto: 'Dispositivo de bloqueio e etiquetagem (LOTO) aplicado', critico: true },
      { texto: 'Iluminação de baixa tensão (12/24V) em bom estado', critico: false },
      { texto: 'EPIs específicos (ar, macacão, luvas) disponíveis e válidos', critico: true },
      { texto: 'Comunicação com o vigia / supervisor de entrada funcionando', critico: true },
      { texto: 'Acessos e rotas de fuga desobstruídos', critico: true },
      { texto: 'Sistema de resgate acionável em caso de emergência', critico: true },
    ]
    const devolucao = [
      { texto: 'Limpeza interna e externa realizada', critico: false },
      { texto: 'Sem danos além do desgaste natural (avaliar fotos)', critico: true },
      { texto: 'Horímetro/odômetro conferido e fotografado', critico: true },
      { texto: 'Acessórios e chaves entregues (lista conferida)', critico: false },
      { texto: 'Documentação do equipamento devolvida', critico: false },
      { texto: 'Documento de devolução assinado (upload anexado)', critico: true },
      { texto: 'Combustível conforme contrato', critico: false },
      { texto: 'Sem pendências de peças/reposição apontadas', critico: false },
    ]

    seedModelo('Pré-uso canteiro — NR-18', 'Pré-uso NR-18', nr18)
    seedModelo('Espaços confinados — NR-33', 'Pré-uso NR-33', nr33)
    seedModelo('Devolução de locação', 'Devolução', devolucao)

    // ------------------- regras das coleções existentes (idempotente) -------------------
    for (const nome of ['equip_os', 'equip_contratos_locacao', 'equip_planos_manutencao']) {
      const col = existente(nome)
      if (col && !col.listRule) {
        col.listRule = AUTH
        col.viewRule = AUTH
        col.createRule = AUTH
        col.updateRule = AUTH
        col.deleteRule = AUTH
        app.save(col)
        console.log('[0029] regras AUTH aplicadas em ' + nome + '.')
      }
    }
  },
  (app) => {},
)
