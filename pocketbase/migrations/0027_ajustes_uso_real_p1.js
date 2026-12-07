/// <reference path="../pb_data/types.d.ts" />
// 0027 — Ajustes do uso real, Parte 1:
//  A2: coleção alcadas_abas (alçadas por usuário por aba, JSON).
//  C1: baixa de ativo (status já existe; novos campos de baixa) + checklist
//      individual por equipamento (equip_checklists_ativo) + novos modelos
//      base (NR-10, NR-11, NR-12, NR-35...) em equip_modelos_checklist.
//  C2: plano de manutenção completo (motivo do "Failed to create record":
//      `referencia_manual` é required no banco e o form antigo não enviava) +
//      OS com histórico/recorrência + orçamento para aprovação da diretoria.
//  C3: locação — locador/equipamento já existem como texto/relation; novos
//      campos de recebimento/devolução (foto horímetro, checklist, doc).
migrate(
  (app) => {
    // ---------- A2: alcadas_abas ----------
    let temAlcadas = false
    try {
      app.findCollectionByNameOrId('alcadas_abas')
      temAlcadas = true
    } catch (_) {}

    if (!temAlcadas) {
      const c = new Collection({
        type: 'base',
        name: 'alcadas_abas',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != ""',
        updateRule: '@request.auth.id != ""',
        deleteRule: '@request.auth.id != ""',
        fields: [
          { name: 'usuario', type: 'text', required: true },
          { name: 'alcadas', type: 'json', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      c.addIndex('idx_alcadas_usuario', true, 'usuario', '')
      app.save(c)
    }

    // ---------- C1: baixa de ativos ----------
    const ativos = app.findCollectionByNameOrId('equip_ativos')
    const temCampo = (col, n) => col.fields.getByName(n) !== undefined
    if (!temCampo(ativos, 'baixa_motivo')) {
      ativos.fields.add(new TextField({ name: 'baixa_motivo', required: false }))
    }
    if (!temCampo(ativos, 'baixa_data')) {
      ativos.fields.add(new DateField({ name: 'baixa_data', required: false }))
    }
    if (!temCampo(ativos, 'baixa_por')) {
      ativos.fields.add(new TextField({ name: 'baixa_por', required: false }))
    }
    app.save(ativos)

    // ---------- C1: checklist individual por ativo ----------
    let temChkAtivo = false
    try {
      app.findCollectionByNameOrId('equip_checklists_ativo')
      temChkAtivo = true
    } catch (_) {}

    if (!temChkAtivo) {
      const c = new Collection({
        type: 'base',
        name: 'equip_checklists_ativo',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != ""',
        updateRule: '@request.auth.id != ""',
        deleteRule: '@request.auth.id != ""',
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            required: true,
            collectionId: ativos.id,
            maxSelect: 1,
          },
          { name: 'nome', type: 'text', required: true },
          { name: 'norma', type: 'text', required: false },
          { name: 'itens', type: 'json', required: false },
          { name: 'ativo_flag', type: 'bool', required: false },
          { name: 'criado_por', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
      })
      c.addIndex('idx_equip_chk_ativo', false, 'ativo', '')
      app.save(c)
    }

    // ---------- C1: modelos base por norma/tipo ----------
    const modelos = app.findCollectionByNameOrId('equip_modelos_checklist')
    const vals = modelos.fields.getByName('tipo').values
    for (const v of [
      'Pré-uso NR-11',
      'Pré-uso NR-10',
      'Pré-uso NR-12',
      'Pré-uso NR-35',
      'Devolução locação',
    ]) {
      if (!vals.includes(v)) vals.push(v)
    }
    app.save(modelos)

    const jaTemModelo = (nome) => {
      try {
        return app.findFirstRecordByFilter('equip_modelos_checklist', `nome = "${nome}"`) !== null
      } catch (_) {
        return false
      }
    }

    const itens = (arr) => JSON.stringify(arr)
    const novoModelo = (nome, tipo, itensArr) => {
      if (jaTemModelo(nome)) return
      const r = new Record(app.findCollectionByNameOrId('equip_modelos_checklist'))
      r.set('nome', nome)
      r.set('tipo', tipo)
      r.set('aplicavel_classe', '')
      r.set('itens', itens(itensArr))
      r.set('ativo', true)
      app.save(r)
    }

    novoModelo('Pré-uso elevador — NR-11/NR-12', 'Pré-uso NR-11', [
      { texto: 'Cabine limpa, sem objetos soltos', critico: true },
      { texto: 'Portões de acesso íntegros e trava de segurança funcionando', critico: true },
      { texto: 'Cabos de aço sem fios rompidos/oxidados', critico: true },
      { texto: 'Fins de curso superior e inferior funcionando', critico: true },
      { texto: 'Freio de emergência testado', critico: true },
      { texto: 'Comando em bom estado, botoeira completa', critico: false },
      { texto: 'Sinalização de capacidade (placa) legível', critico: false },
      { texto: 'Aterramento da estrutura', critico: true },
    ])
    novoModelo('Pré-uso transporte de pessoas/carga — NR-11', 'Pré-uso NR-11', [
      { texto: 'Cinto de segurança do operador íntegro', critico: true },
      { texto: 'Buzina e sirene de ré funcionando', critico: true },
      { texto: 'Cinto abdominal/cadeira do passageiro íntegro', critico: true },
      { texto: 'Piso/carteira sem rasgos ou óleo', critico: true },
      { texto: 'Freio de serviço e estacionamento testados', critico: true },
      { texto: 'Vazamentos hidráulicos visíveis', critico: true },
      { texto: 'Rotação de motor e temperatura normais', critico: false },
      { texto: 'Extintor carregado e no prazo', critico: true },
    ])
    novoModelo('Pré-uso máquinas — NR-12', 'Pré-uso NR-12', [
      { texto: 'Proteções fixas e móveis das partes móveis instaladas', critico: true },
      { texto: 'Botão de emergência acessível e funcional', critico: true },
      { texto: 'Chave geral bloqueável presente', critico: true },
      { texto: 'Aterramento contínuo da carcaça', critico: true },
      { texto: 'Dispositivo de partida por duas mãos (quando aplicável)', critico: false },
      { texto: 'Iluminação da área de trabalho adequada', critico: false },
      { texto: 'Ferramentas/cortantes fixados corretamente', critico: true },
      { texto: 'Placa de identificação e manual legíveis', critico: false },
    ])
    novoModelo('Ferramentas elétricas — NR-10/NR-12', 'Pré-uso NR-10', [
      { texto: 'Cabo de alimentação sem emendas/reparas', critico: true },
      { texto: 'Plugue sem lascados e com pino terra', critico: true },
      { texto: 'Carcaça sem trincas ou exposição de partes vivas', critico: true },
      { texto: 'Chave liga/desliga firme e trava de partida', critico: true },
      { texto: 'Proteção da parte rotativa ( disco, broca ) bem fixada', critico: true },
      { texto: 'Inspeção elétrica periódica vigente (etiqueta)', critico: true },
      { texto: 'Duplo isolamento presente quando exigido', critico: false },
    ])
    novoModelo('Trabalho em altura — NR-35 (equipamentos de acesso)', 'Pré-uso NR-35', [
      { texto: 'Plataforma/cesto com guarda-corpo íntegro', critico: true },
      { texto: 'Cintas e correntes sem cortes ou deformação', critico: true },
      { texto: 'Estabilizadores apoiados e travados', critico: true },
      { texto: 'Comandos identificados e funcionais', critico: true },
      { texto: 'Talha/limpa-vidros com trava de carga', critico: false },
      { texto: 'Talabarte e talha dupla de segurança presentes', critico: true },
    ])
    novoModelo('Devolução de locação', 'Devolução locação', [
      { texto: 'Limpeza interna e externa realizada', critico: false },
      { texto: 'Sem danos além do desgaste natural (avaliar fotos)', critico: true },
      { texto: 'Horímetro/odômetro conferido e fotografado', critico: true },
      { texto: 'Documentação do ativo devolvida com o bem', critico: true },
      { texto: 'Tanque no nível contratado', critico: false },
      { texto: 'Acessórios e chaves completos', critico: false },
    ])

    // ---------- C2: plano completo + OS com histórico/orçamento ----------
    const planos = app.findCollectionByNameOrId('equip_planos_manutencao')
    for (const f of [
      { name: 'responsavel', type: 'text' },
      { name: 'observacoes', type: 'text' },
      { name: 'itens_plano', type: 'json' },
      { name: 'criado_por', type: 'text' },
      { name: 'alterado_por', type: 'text' },
    ]) {
      if (!temCampo(planos, f.name)) {
        if (f.type === 'json') {
          planos.fields.add(new JSONField({ name: f.name, required: false }))
        } else {
          planos.fields.add(new TextField({ name: f.name, required: false }))
        }
      }
    }
    app.save(planos)

    const os = app.findCollectionByNameOrId('equip_os')
    if (!temCampo(os, 'orcamento_valor')) {
      os.fields.add(new NumberField({ name: 'orcamento_valor', required: false }))
    }
    if (!temCampo(os, 'orcamento_descricao')) {
      os.fields.add(new TextField({ name: 'orcamento_descricao', required: false }))
    }
    if (!temCampo(os, 'orcamento_status')) {
      os.fields.add(
        new SelectField({
          name: 'orcamento_status',
          required: false,
          values: ['Pendente', 'Aprovado', 'Reprovado'],
        }),
      )
    }
    if (!temCampo(os, 'orcamento_aprovado_por')) {
      os.fields.add(new TextField({ name: 'orcamento_aprovado_por', required: false }))
    }
    if (!temCampo(os, 'ativo_parado')) {
      os.fields.add(new BoolField({ name: 'ativo_parado', required: false }))
    }
    if (!temCampo(os, 'fotos')) {
      os.fields.add(
        new FileField({
          name: 'fotos',
          required: false,
          maxSelect: 5,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        }),
      )
    }
    app.save(os)

    // ---------- C3: contratos de locação — recebimento/devolução ----------
    const contratos = app.findCollectionByNameOrId('equip_contratos_locacao')
    for (const f of [
      { name: 'recebimento_foto_horimetro', type: 'file' },
      { name: 'recebimento_documento', type: 'file' },
    ]) {
      if (!temCampo(contratos, f.name)) {
        contratos.fields.add(
          new FileField({
            name: f.name,
            required: false,
            maxSelect: 1,
            maxSize: 10485760,
            mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
          }),
        )
      }
    }
    if (!temCampo(contratos, 'recebimento_checklist')) {
      contratos.fields.add(new JSONField({ name: 'recebimento_checklist', required: false }))
    }
    if (!temCampo(contratos, 'recebimento_observacoes')) {
      contratos.fields.add(new TextField({ name: 'recebimento_observacoes', required: false }))
    }
    if (!temCampo(contratos, 'recebimento_por')) {
      contratos.fields.add(new TextField({ name: 'recebimento_por', required: false }))
    }
    if (!temCampo(contratos, 'devolucao_foto_horimetro')) {
      contratos.fields.add(
        new FileField({
          name: 'devolucao_foto_horimetro',
          required: false,
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        }),
      )
    }
    if (!temCampo(contratos, 'devolucao_checklist')) {
      contratos.fields.add(new JSONField({ name: 'devolucao_checklist', required: false }))
    }
    if (!temCampo(contratos, 'devolucao_observacoes')) {
      contratos.fields.add(new TextField({ name: 'devolucao_observacoes', required: false }))
    }
    if (!temCampo(contratos, 'devolucao_por')) {
      contratos.fields.add(new TextField({ name: 'devolucao_por', required: false }))
    }
    if (!temCampo(contratos, 'devolucao_data')) {
      contratos.fields.add(new DateField({ name: 'devolucao_data', required: false }))
    }
    app.save(contratos)
  },
  (app) => {
    // rollback: remove só o que esta migração criou
    for (const nome of ['equip_checklists_ativo', 'alcadas_abas']) {
      try {
        const c = app.findCollectionByNameOrId(nome)
        if (c) app.delete(c)
      } catch (_) {}
    }
  },
)
