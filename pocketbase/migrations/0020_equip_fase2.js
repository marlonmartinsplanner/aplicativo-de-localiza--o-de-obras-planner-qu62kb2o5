// Migração 0020 — EQUIPAMENTOS Fase 2 (Gestão): parâmetros de custo horário,
// extensão da medição (valor faturado) e config de tolerância + seed idempotente.
//
// Coleção nova: equip_param_custo (1:1 com equip_ativos, relação única).
// Campos novos em equip_medicoes: valor_faturado (number), justificativa_divergencia (text).
// Config: equip_config ganha registros parametro='tolerancia_fatura_pct' (=1) e
// parametro='dias_ocioso_alerta' (=5), se ainda não existirem.
//
// NOTAS (padrão das migrações anteriores):
//  - todo o corpo fica DENTRO do migrate (o runtime goja não aceita declarações fora);
//  - nome da coleção em LITERAL para o validador de deploy enxergar;
//  - seed idempotente (procura por ativo antes de criar).

migrate(
  (app) => {
    const AUTH = "@request.auth.id != ''"

    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]

    function existente(app, nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    // ---------------------------- 1) equip_param_custo ----------------------------
    let colParam = existente(app, 'equip_param_custo')
    if (!colParam) {
      colParam = new Collection({
        name: 'equip_param_custo',
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          {
            name: 'ativo',
            type: 'relation',
            collectionId: app.findCollectionByNameOrId('equip_ativos').id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'valor_aquisicao', type: 'number', onlyInt: false, min: 0 },
          { name: 'valor_residual_pct', type: 'number', onlyInt: false, min: 0, max: 100 },
          { name: 'vida_util_anos', type: 'number', onlyInt: false, min: 0, max: 100 },
          { name: 'horas_ano', type: 'number', onlyInt: false, min: 0, max: 8784 },
          { name: 'taxa_juros_anual_pct', type: 'number', onlyInt: false, min: 0, max: 200 },
          { name: 'coef_manutencao', type: 'number', onlyInt: false, min: 0, max: 10 },
          { name: 'consumo_h', type: 'number', onlyInt: false, min: 0 },
          { name: 'preco_combustivel', type: 'number', onlyInt: false, min: 0 },
          { name: 'custo_operador_h', type: 'number', onlyInt: false, min: 0 },
          { name: 'operador_fixo', type: 'bool', required: false },
          ...AUTODATE,
        ],
        indexes: ['CREATE UNIQUE INDEX idx_equip_param_ativo ON equip_param_custo (ativo)'],
      })
      app.save(colParam)
      console.log('[0020] coleção equip_param_custo criada.')
    }

    // ---------------------------- 2) equip_medicoes: campos de fatura ----------------------------
    const colMed = existente(app, 'equip_medicoes')
    if (colMed) {
      let mudou = false
      const nomes = colMed.fields.map(function (f) {
        return f.name
      })
      if (nomes.indexOf('valor_faturado') === -1) {
        colMed.fields.add(
          new Field({
            name: 'valor_faturado',
            type: 'number',
            onlyInt: false,
          }),
        )
        mudou = true
      }
      if (nomes.indexOf('justificativa_divergencia') === -1) {
        colMed.fields.add(
          new Field({
            name: 'justificativa_divergencia',
            type: 'text',
            max: 500,
          }),
        )
        mudou = true
      }
      if (mudou) {
        app.save(colMed)
        console.log('[0020] equip_medicoes ganhou valor_faturado e justificativa_divergencia.')
      }
    }

    // ---------------------------- 3) config de tolerância/ociosidade ----------------------------
    const colCfg = existente(app, 'equip_config')
    if (colCfg) {
      const seeds = [
        { parametro: 'tolerancia_fatura_pct', valor: '1' },
        { parametro: 'dias_ocioso_alerta', valor: '5' },
      ]
      for (const s of seeds) {
        let existe = false
        try {
          app.findFirstRecordByFilter('equip_config', 'parametro = {:p}', { p: s.parametro })
          existe = true
        } catch (_) {
          existe = false
        }
        if (!existe) {
          const rec = new Record(colCfg)
          rec.set('parametro', s.parametro)
          rec.set('valor', s.valor)
          app.save(rec)
          console.log('[0020] config seed: ' + s.parametro + ' = ' + s.valor)
        }
      }
    }

    // ---------------------------- 4) seed de parâmetros de custo (classe C/D próprios) ----------------------------
    const colAtivos = existente(app, 'equip_ativos')
    if (colAtivos) {
      const proprios = app.findRecordsByFilter(
        'equip_ativos',
        "deletado != true && origem = 'Próprio' && (classe = 'C' || classe = 'D')",
        'codigo_caf',
        8,
        0,
      )
      let criados = 0
      for (const a of proprios) {
        // já tem parâmetro?
        let jaTem = null
        try {
          jaTem = app.findFirstRecordByFilter('equip_param_custo', 'ativo = {:id}', { id: a.id })
        } catch (_) {
          jaTem = null
        }
        if (jaTem) continue

        const Va = Number(a.get('valor_aquisicao')) || 0
        const base = Va > 0 ? Va : 180000
        const rec = new Record(colParam)
        rec.set('ativo', a.id)
        rec.set('valor_aquisicao', base)
        rec.set('valor_residual_pct', 10)
        rec.set('vida_util_anos', 5)
        rec.set('horas_ano', 1760)
        rec.set('taxa_juros_anual_pct', 12)
        rec.set('coef_manutencao', 0.6)
        rec.set('consumo_h', 12)
        rec.set('preco_combustivel', 6.2)
        rec.set('custo_operador_h', 35)
        rec.set('operador_fixo', false)
        app.save(rec)
        criados++
      }
      console.log('[0020] seed equip_param_custo: ' + criados + ' parâmetros criados.')
    }
  },
  (app) => {
    // rollback: só remove a coleção nova; campos de medição e config ficam (são aditivos)
    try {
      const col = app.findCollectionByNameOrId('equip_param_custo')
      app.delete(col)
      console.log('[0020] rollback: equip_param_custo removida.')
    } catch (_) {
      /* nada a fazer */
    }
  },
)
