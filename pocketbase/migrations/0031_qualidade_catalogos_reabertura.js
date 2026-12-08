// Migração 0031 — Qualidade: numeração de FVS, reabertura de RNC e catálogos digitáveis.
//
// 1) qual_fvs.numero_fvs — número sequencial no formato FVS.00010, FVS.00020…
//    (incremento de 10), preenchido retroativamente para as fichas existentes
//    (ordenadas por created) e índice único parcial.
// 2) qual_rnc.reaberturas (json), reaberta_em (date) e reaberta_por (text) —
//    histórico de reabertura visível na ficha (reabertura_justificativa já existia).
// 3) Coleções qual_cat_anomalias (AN-001..AN-166) e qual_cat_origens_falha
//    (OF-001..OF-026) com seed idempotente: só insere o código se ele ainda
//    não existir — nunca falha, nunca duplica.
const AUTH = "@request.auth.id != ''"

function addCampo(app, col, field) {
  // getByName devolve null (não lança) quando o campo não existe.
  if (col.fields.getByName(field.name)) return
  col.fields.add(field)
  app.save(col)
}

migrate(
  (app) => {
    // ---------------------------------------------------------- 1. FVS numerada
    const fvs = app.findCollectionByNameOrId('qual_fvs')
    addCampo(app, fvs, new TextField({ name: 'numero_fvs', max: 20 }))

    // Retro-numeração em lotes de 10, pela ordem de criação.
    let seq = 0
    try {
      const maior = app.findRecordsByFilter('qual_fvs', 'numero_fvs != ""', '-numero_fvs', 1, 0)
      if (maior.length > 0) {
        seq = parseInt(maior[0].getString('numero_fvs').replace(/\D/g, ''), 10) || 0
      }
    } catch (_) {}
    const semNumero = app.findRecordsByFilter('qual_fvs', 'numero_fvs = ""', 'created', 1000000, 0)
    for (const rec of semNumero) {
      seq += 10
      rec.set('numero_fvs', 'FVS.' + String(seq).padStart(5, '0'))
      app.save(rec)
    }
    console.log('[0031] qual_fvs: ' + semNumero.length + ' fichas retro-numeradas.')

    if (fvs.indexes.indexOf('idx_qual_fvs_numero') === -1) {
      fvs.indexes.push(
        "CREATE UNIQUE INDEX idx_qual_fvs_numero ON qual_fvs (numero_fvs) WHERE numero_fvs != ''",
      )
      app.save(fvs)
    }

    // ---------------------------------------------------------- 2. RNC reabertura
    const rnc = app.findCollectionByNameOrId('qual_rnc')
    addCampo(app, rnc, new JSONField({ name: 'reaberturas' }))
    addCampo(app, rnc, new DateField({ name: 'reaberta_em' }))
    addCampo(app, rnc, new TextField({ name: 'reaberta_por', max: 200 }))

    // ---------------------------------------------------------- 3. Catálogos
    function criarColecaoCatalogo(nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {}
      const col = new Collection({
        name: nome,
        type: 'base',
        listRule: AUTH,
        viewRule: AUTH,
        createRule: AUTH,
        updateRule: AUTH,
        deleteRule: AUTH,
        fields: [
          { name: 'codigo', type: 'text', required: true, max: 20 },
          { name: 'descricao', type: 'text', max: 500 },
          { name: 'ativo', type: 'bool' },
          { name: 'criado_por', type: 'text', max: 200 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [],
      })
      col.indexes.push('CREATE UNIQUE INDEX idx_' + nome + '_codigo ON ' + nome + ' (codigo)')
      app.save(col)
      console.log('[0031] coleção ' + nome + ' criada.')
      return col
    }

    function seedCatalogo(nome, prefixo, total) {
      let inseridos = 0
      for (let i = 1; i <= total; i++) {
        const codigo = prefixo + '-' + String(i).padStart(3, '0')
        try {
          app.findFirstRecordByFilter(nome, 'codigo = "' + codigo + '"')
          continue
        } catch (_) {}
        const rec = new Record(app.findCollectionByNameOrId(nome))
        rec.set('codigo', codigo)
        rec.set('descricao', '')
        rec.set('ativo', true)
        app.save(rec)
        inseridos++
      }
      console.log('[0031] ' + nome + ': ' + inseridos + ' códigos inseridos.')
    }

    criarColecaoCatalogo('qual_cat_anomalias')
    criarColecaoCatalogo('qual_cat_origens_falha')
    seedCatalogo('qual_cat_anomalias', 'AN', 166)
    seedCatalogo('qual_cat_origens_falha', 'OF', 26)
  },
  (app) => {
    for (const nome of ['qual_cat_anomalias', 'qual_cat_origens_falha']) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch (_) {}
    }
    try {
      const f = app.findCollectionByNameOrId('qual_fvs')
      f.fields.removeByName('numero_fvs')
      app.save(f)
    } catch (_) {}
    try {
      const r = app.findCollectionByNameOrId('qual_rnc')
      r.fields.removeByName('reaberturas')
      r.fields.removeByName('reaberta_em')
      r.fields.removeByName('reaberta_por')
      app.save(r)
    } catch (_) {}
  },
)
