// Migração 0029 — campos que faltam na live para a UI dos itens C e 3
// (idempotente: adiciona somente o campo ausente; seeds só se não existirem).
//
// - equip_ativos: baixa_* e deletado (se ausentes)
// - equip_os: ativo_parado, orcamento_*, fotos (se ausentes)
// - equip_contratos_locacao: locador, descricao_equipamento, recebimento_*/devolucao_* (se ausentes)
// - equip_modelos_checklist: tipo "Devolução" no select + seeds NR-18/NR-33
// - seed do modelo "Devolução de locação" (se ausente)
//
// Padrão do projeto: tudo DENTRO de migrate(), coleção em literal, seed idempotente.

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
        col.fields.add(new Field(field))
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

    // ------------------- equip_ativos: baixa -------------------
    ensureField('equip_ativos', { name: 'baixa_motivo', type: 'text', max: 500 }, 'baixa_motivo')
    ensureField('equip_ativos', { name: 'baixa_data', type: 'date' }, 'baixa_data')
    ensureField('equip_ativos', { name: 'baixa_por', type: 'text', max: 200 }, 'baixa_por')
    ensureField('equip_ativos', { name: 'deletado', type: 'bool' }, 'deletado')

    // ------------------- equip_os: corretiva completa -------------------
    ensureField('equip_os', { name: 'ativo_parado', type: 'bool' }, 'ativo_parado')
    ensureField(
      'equip_os',
      { name: 'orcamento_valor', type: 'number', onlyInt: false, min: 0 },
      'orcamento_valor',
    )
    ensureField(
      'equip_os',
      { name: 'orcamento_descricao', type: 'text', max: 1000 },
      'orcamento_descricao',
    )
    ensureField(
      'equip_os',
      {
        name: 'orcamento_status',
        type: 'select',
        values: ['Pendente', 'Aprovado', 'Reprovado'],
        maxSelect: 1,
      },
      'orcamento_status',
    )
    ensureField(
      'equip_os',
      { name: 'orcamento_aprovado_por', type: 'text', max: 200 },
      'orcamento_aprovado_por',
    )
    ensureField(
      'equip_os',
      {
        name: 'fotos',
        type: 'file',
        maxSelect: 6,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      },
      'fotos',
    )

    // ------------------- equip_contratos_locacao -------------------
    ensureField('equip_contratos_locacao', { name: 'locador', type: 'text', max: 200 }, 'locador')
    ensureField(
      'equip_contratos_locacao',
      { name: 'descricao_equipamento', type: 'text', max: 500 },
      'descricao_equipamento',
    )
    ensureField(
      'equip_contratos_locacao',
      {
        name: 'recebimento_foto_horimetro',
        type: 'file',
        maxSelect: 4,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      },
      'recebimento_foto_horimetro',
    )
    ensureField(
      'equip_contratos_locacao',
      {
        name: 'recebimento_documento',
        type: 'file',
        maxSelect: 4,
        maxSize: 10485760,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      },
      'recebimento_documento',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'recebimento_checklist', type: 'json' },
      'recebimento_checklist',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'recebimento_observacoes', type: 'text', max: 1000 },
      'recebimento_observacoes',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'recebimento_por', type: 'text', max: 200 },
      'recebimento_por',
    )
    ensureField(
      'equip_contratos_locacao',
      {
        name: 'devolucao_foto_horimetro',
        type: 'file',
        maxSelect: 4,
        maxSize: 5242880,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      },
      'devolucao_foto_horimetro',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'devolucao_checklist', type: 'json' },
      'devolucao_checklist',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'devolucao_observacoes', type: 'text', max: 1000 },
      'devolucao_observacoes',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'devolucao_por', type: 'text', max: 200 },
      'devolucao_por',
    )
    ensureField(
      'equip_contratos_locacao',
      { name: 'devolucao_data', type: 'date' },
      'devolucao_data',
    )

    // ------------------- equip_modelos_checklist: tipos e seeds NR -------------------
    const colMod = existente('equip_modelos_checklist')
    if (colMod) {
      const fTipo = colMod.fields.filter(function (f) {
        return f.name === 'tipo'
      })[0]
      if (fTipo && fTipo.values) {
        const temDevol = fTipo.values.indexOf('Devolução') !== -1
        if (!temDevol) {
          fTipo.values.push('Devolução')
          app.save(colMod)
          console.log('[0029] equip_modelos_checklist.tipo ganhou "Devolução".')
        }
      }
    }

    function seedModelo(existe, nome, tipo, itens) {
      if (existe) return
      const col = existente('equip_modelos_checklist')
      if (!col) return
      const rec = new Record(col)
      rec.set('nome', nome)
      rec.set('tipo', tipo)
      rec.set('aplicavel_classe', '')
      rec.set('itens', JSON.stringify(itens))
      rec.set('ativo', true)
      app.save(rec)
      console.log('[0029] modelo semeado: ' + nome)
    }

    const modelosExistentes = []
    try {
      const recs = app.findRecordsByFilter('equip_modelos_checklist', '', '-created', 0, 500)
      for (const r of recs) modelosExistentes.push(r.getString('nome'))
    } catch (_) {}

    const nr18 = [
      {
        texto: 'Proteção contra quedas e queda de materiais ( plataformas, guarda-corpo )',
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
      { texto: 'PET / Sistema de resgate acionável em caso de emergência', critico: true },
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

    seedModelo(
      modelosExistentes.indexOf('Pré-uso canteiro — NR-18') !== -1,
      'Pré-uso canteiro — NR-18',
      'Pré-uso NR-18',
      nr18,
    )
    seedModelo(
      modelosExistentes.indexOf('Espaços confinados — NR-33') !== -1,
      'Espaços confinados — NR-33',
      'Pré-uso NR-33',
      nr33,
    )
    seedModelo(
      modelosExistentes.indexOf('Devolução de locação') !== -1,
      'Devolução de locação',
      'Devolução',
      devolucao,
    )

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
