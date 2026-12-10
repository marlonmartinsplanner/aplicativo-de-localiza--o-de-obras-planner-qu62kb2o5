/// <reference path="../pb_data/types.d.ts" />
// 0039 — Campos `afericao` e `criterio` (text, opcionais) em
// sst_cat_inspecoes_itens. São as colunas "Aferição" e "Crit." da tabela de
// itens do formulário FOR-SST-08: os itens avulso criados pela inspeção de
// canteiro trazem esses dados, hoje presentes só na descrição. Idempotente:
// no-op se o campo já existir; nunca mexe em dados nem em regras de coleção.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('sst_cat_inspecoes_itens')
    if (!col.fields.getByName('afericao')) {
      col.fields.add(new TextField({ name: 'afericao', max: 500 }))
      app.save(col)
    }
    if (!col.fields.getByName('criterio')) {
      col.fields.add(new TextField({ name: 'criterio', max: 300 }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('sst_cat_inspecoes_itens')
    if (col.fields.getByName('afericao')) {
      col.fields.removeByName('afericao')
    }
    if (col.fields.getByName('criterio')) {
      col.fields.removeByName('criterio')
    }
    app.save(col)
  },
)
