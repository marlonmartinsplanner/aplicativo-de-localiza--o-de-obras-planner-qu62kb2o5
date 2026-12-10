/// <reference path="../pb_data/types.d.ts" />
// 0036 — Campo `referencia` (text, opcional) em sst_cat_inspecoes_itens.
// A planilha mestra FVS traz a coluna "Referência" (ex. NR-01/18) para os
// itens de inspeção SST; o importador do catálogo grava nela. Idempotente:
// no-op se o campo já existir; nunca mexe em dados nem em regras de coleção.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('sst_cat_inspecoes_itens')
    if (!col.fields.getByName('referencia')) {
      col.fields.add(new TextField({ name: 'referencia', max: 200 }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('sst_cat_inspecoes_itens')
    if (col.fields.getByName('referencia')) {
      col.fields.removeByName('referencia')
      app.save(col)
    }
  },
)
