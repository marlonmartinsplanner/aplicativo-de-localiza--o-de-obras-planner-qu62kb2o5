/// <reference path="../pb_data/types.d.ts" />
// migração 0044: destino "Almoxarifado central" para transferência de equipamentos.
// Campo bool almoxarifado em equip_ativos e equip_cautelas; existentes ficam false.
migrate(
  (app) => {
    const ativos = app.findCollectionByNameOrId('equip_ativos')
    if (!ativos.fields.getByName('almoxarifado')) {
      ativos.fields.add(
        new Field({
          type: 'bool',
          name: 'almoxarifado',
          required: false,
        }),
      )
      app.save(ativos)
    }
    const cautelas = app.findCollectionByNameOrId('equip_cautelas')
    if (!cautelas.fields.getByName('almoxarifado')) {
      cautelas.fields.add(
        new Field({
          type: 'bool',
          name: 'almoxarifado',
          required: false,
        }),
      )
      app.save(cautelas)
    }
  },
  (app) => {
    // rollback: remove os campos se existirem
    try {
      const ativos = app.findCollectionByNameOrId('equip_ativos')
      if (ativos.fields.getByName('almoxarifado')) {
        ativos.fields.removeByName('almoxarifado')
        app.save(ativos)
      }
    } catch (_) {}
    try {
      const cautelas = app.findCollectionByNameOrId('equip_cautelas')
      if (cautelas.fields.getByName('almoxarifado')) {
        cautelas.fields.removeByName('almoxarifado')
        app.save(cautelas)
      }
    } catch (_) {}
  },
)
