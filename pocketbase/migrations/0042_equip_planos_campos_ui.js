// Migração 0042 — campos que a UI do Plano de Manutenção grava mas que não
// existiam na coleção equip_planos_manutencao (POSTs com 400 "unknown field").
// Idempotente: guarda de campo já existente antes de adicionar.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('equip_planos_manutencao')
    const nomes = ['responsavel', 'observacoes', 'itens_plano', 'alterado_por']
    nomes.forEach((nome) => {
      if (col.fields.getByName(nome)) return
      if (nome === 'itens_plano') {
        col.fields.add(new JSONField({ name: 'itens_plano', maxSize: 200000 }))
      } else {
        col.fields.add(new TextField({ name: nome, max: 200 }))
      }
    })
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('equip_planos_manutencao')
    ;['responsavel', 'observacoes', 'itens_plano', 'alterado_por'].forEach((nome) => {
      const f = col.fields.getByName(nome)
      if (f) col.fields.removeByName(nome)
    })
    app.save(col)
  },
)
