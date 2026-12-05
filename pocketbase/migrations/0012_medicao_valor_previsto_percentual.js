// 0012 — Medição: valor previsto e percentual
// Adiciona à coleção "medicoes":
//   - valor_previsto (number): valor previsto (orçado) desta medição
//   - percentual (number): percentual informado (%) quando o valor realizado foi
//     calculado a partir do custo da obra — vazio quando a medição foi lançada
//     direto em reais
// Campos opcionais: medições antigas continuam válidas sem backfill.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('medicoes')

    if (!col.fields.getByName('valor_previsto')) {
      col.fields.add(new NumberField({ name: 'valor_previsto' }))
    }
    if (!col.fields.getByName('percentual')) {
      col.fields.add(new NumberField({ name: 'percentual' }))
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('medicoes')

    if (col.fields.getByName('percentual')) {
      col.fields.removeByName('percentual')
    }
    if (col.fields.getByName('valor_previsto')) {
      col.fields.removeByName('valor_previsto')
    }

    app.save(col)
  },
)
