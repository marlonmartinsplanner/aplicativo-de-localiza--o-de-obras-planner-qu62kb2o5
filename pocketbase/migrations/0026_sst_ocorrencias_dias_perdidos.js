// 0026 — Campo diasPerdidos (number, opcional) em sst_fase3_ocorrencias.
// Fonte primária dos dias perdidos da Taxa de Gravidade (Indicadores SST):
// sai da investigação do acidente, em vez de somar só os atestados de
// afastamento. Idempotente: no-op se o campo já existir.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('sst_fase3_ocorrencias')
    if (col.fields.getByName('diasPerdidos')) return // já aplicado
    col.fields.add(new NumberField({ name: 'diasPerdidos', onlyInt: true, min: 0 }))
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('sst_fase3_ocorrencias')
    const f = col.fields.getByName('diasPerdidos')
    if (!f) return
    col.fields.removeByName('diasPerdidos')
    app.save(col)
  },
)
