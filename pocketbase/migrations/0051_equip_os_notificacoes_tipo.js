/// <reference path="../pb_data/types.d.ts" />
// Migração 0051 — campo `tipo` na coleção equip_os_notificacoes (mig 0050).
//
// Diferencia as notificações do sino: 'comentario' (padrão antigo, hook
// equip_os_comentarios.pb.js) e 'conclusao' (nova, hook de conclusão de OS).
// Idempotente: só acrescenta o campo se ele ainda não existir. O backfill de
// registros antigos usa COALESCE no UPDATE (SQLite), então registros com o
// campo vazio passam a valer 'comentario' — sem update por registro.
//
// Regras da coleção (list/view por dono, update só campo `lida`) NÃO mudam —
// o campo novo nem entra na updateRule, que lista campo a campo.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')

    if (!col.fields.getByName('tipo')) {
      col.fields.add(
        new SelectField({
          name: 'tipo',
          values: ['comentario', 'conclusao'],
          maxSelect: 1,
          required: false, // vazio = 'comentario' (notificações antigas)
        }),
      )
    }

    // indexa junto com o destino — o sino lista por usuário, filtrar por tipo
    // acontece na mesma consulta (comentários vs conclusões).
    col.addIndex('idx_osnotif_tipo', false, 'usuario_destino, tipo', '')

    app.save(col)

    // Backfill idempotente: registros antigos (sem tipo) passam a valer
    // 'comentario'. NULL/'' → 'comentario'; quem já tem valor fica como está.
    app
      .db()
      .newQuery(
        "UPDATE equip_os_notificacoes SET tipo = 'comentario' " + "WHERE tipo IS NULL OR tipo = ''",
      )
      .execute()
  },
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')
    col.removeIndex('idx_osnotif_tipo')
    if (col.fields.getByName('tipo')) {
      col.fields.removeByName('tipo')
    }
    app.save(col)
  },
)
