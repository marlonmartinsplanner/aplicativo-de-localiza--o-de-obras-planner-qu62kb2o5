/// <reference path="../pb_data/types.d.ts" />
// Mig 0054 — PREFERÊNCIAS DE NOTIFICAÇÃO POR USUÁRIO (coleção notificacao_preferencias).
//
// Uma linha por usuário (campo `usuario` = id do user, índice único). Cada um
// dos 4 eventos (comentário na OS, OS concluída, OS atribuída, plano de
// manutenção alterado) tem um canal in-app (sino) e um canal e-mail.
// Sem linha = TUDO ligado (os hooks tratam ausência como permitido).
//
// Regras: usuário só lê, cria e altera a PRÓPRIA linha. Exclusão só pelo dono.

migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('notificacao_preferencias')
      return
    } catch (_) {}

    const boolCampo = (name) => ({ name: name, type: 'bool' })

    const col = new Collection({
      type: 'base',
      name: 'notificacao_preferencias',
      fields: [
        { name: 'usuario', type: 'text', required: true, max: 64 },
        boolCampo('os_comentario_sino'),
        boolCampo('os_comentario_email'),
        boolCampo('os_concluida_sino'),
        boolCampo('os_concluida_email'),
        boolCampo('os_atribuida_sino'),
        boolCampo('os_atribuida_email'),
        boolCampo('plano_sino'),
        boolCampo('plano_email'),
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_notificacao_preferencias_usuario ON notificacao_preferencias (usuario)',
      ],
      listRule: 'usuario = @request.auth.id',
      viewRule: 'usuario = @request.auth.id',
      createRule: '@request.auth.id != "" && @request.body.usuario = @request.auth.id',
      updateRule: 'usuario = @request.auth.id && @request.body.usuario = @request.auth.id',
      deleteRule: 'usuario = @request.auth.id',
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('notificacao_preferencias'))
    } catch (_) {}
  },
)
