// Migração 0030 — criado_por (text) em equip_contratos_locacao e
// equip_planos_manutencao (equip_os já tem, confirmado no schema live).
// Padrão declarativo/defensivo do projeto: guarda de campo já existente.
migrate(
  (app) => {
    const alvos = ['equip_contratos_locacao', 'equip_planos_manutencao']
    alvos.forEach((nome) => {
      const col = app.findCollectionByNameOrId(nome)
      if (!col.fields.getByName('criado_por')) {
        col.fields.add(new TextField({ name: 'criado_por' }))
        app.save(col)
      }
    })
  },
  (app) => {
    const alvos = ['equip_contratos_locacao', 'equip_planos_manutencao']
    alvos.forEach((nome) => {
      const col = app.findCollectionByNameOrId(nome)
      if (col.fields.getByName('criado_por')) {
        col.fields.removeByName('criado_por')
        app.save(col)
      }
    })
  },
)
