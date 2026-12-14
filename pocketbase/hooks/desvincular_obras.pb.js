/// <reference path="../pb_data/types.d.ts" />
// Hook — DESVINCULAR OBRAS DE UM ENGENHEIRO, em lote.
// POST /backend/v1/obras/desvincular-engenheiro  body: { engenheiro: "<id>" }
// Zera o engenheiro e os campos de atribuição de todas as obras vinculadas,
// numa única transação. Lê só a coleção `obras`, em lotes com filtro e limite
// (nunca getFullList sem filtro). Exige login (requireAuth) — só toca obras.
//
// Runtime goja (JSVM PocketBase): NADA de efeitos no escopo do arquivo — cada
// callback carrega seus próprios helpers. Sempre record.id (nunca .getId()).

routerAdd(
  'POST',
  '/backend/v1/obras/desvincular-engenheiro',
  (e) => {
    let engenheiroId = ''
    try {
      const corpo = e.requestInfo().body || {}
      engenheiroId = String(corpo.engenheiro || '')
    } catch (_) {}
    if (!engenheiroId) {
      throw new BadRequestError('Informe o id do engenheiro.')
    }

    let total = 0
    e.app.runInTransaction((tx) => {
      // Cada lote sai do filtro ao ser salvo (engenheiro vira ''), então o
      // offset 0 sempre traz o próximo lote. Limite de segurança: 500 lotes.
      for (let i = 0; i < 500; i++) {
        const lote = tx.findRecordsByFilter('obras', 'engenheiro = {:id}', '', 200, 0, {
          id: engenheiroId,
        })
        if (!lote || lote.length === 0) break
        lote.forEach(function (o) {
          o.set('engenheiro', '')
          o.set('atribuido_em', '')
          o.set('atribuido_por_nome', '')
          o.set('atribuido_por', '')
          tx.save(o)
          total++
        })
      }
    })

    return e.json(200, { desvinculadas: total })
  },
  $apis.requireAuth(),
)
