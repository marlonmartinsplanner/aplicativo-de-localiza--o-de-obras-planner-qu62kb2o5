/**
 * 0033 — SST Treinamentos: adiciona a modalidade "Palestra".
 * Coleção sst_fase3_treinamentos, campo select "modalidade" (era presencial/ead/distancia).
 * Idempotente: só grava se o valor ainda não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('sst_fase3_treinamentos')
    const campo = col.fields.getByName('modalidade')
    const valores = campo.values || []
    if (valores.indexOf('palestra') === -1) {
      campo.values = valores.concat(['palestra'])
      app.save(col)
      console.log('[0033] sst_fase3_treinamentos.modalidade ganhou: palestra')
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('sst_fase3_treinamentos')
    const campo = col.fields.getByName('modalidade')
    campo.values = ['presencial', 'ead', 'distancia']
    app.save(col)
  },
)
