// Migração 0048 — campo de custo real do plano de manutenção de equipamentos.
// Usuário registra quanto o plano gastou (peças/serviço) sem virar OS.
// Número opcional (moeda BRL); vazio = sem custo — a UI nunca grava 0 fabricado.
// Idempotente: guarda de campo já existente antes de adicionar.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('equip_planos_manutencao')
    if (!col.fields.getByName('custo')) {
      col.fields.add(new NumberField({ name: 'custo', onlyInt: false }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('equip_planos_manutencao')
    const f = col.fields.getByName('custo')
    if (f) col.fields.removeByName('custo')
    app.save(col)
  },
)
