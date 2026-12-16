/// <reference path="../pb_data/types.d.ts" />
// Migração 0050 — coleção `equip_os_notificacoes`: notificação in-app para o
// RESPONSÁVEL da OS (equip_os.criado_por) quando alguém comenta nela (v0.0.179).
//
// Regras de API:
//   list/view — qualquer usuário AUTENTICADO vê somente as PRÓPRIAS notificações
//     (usuario_destino = @request.auth.id). Leitura nunca depende de alçada:
//     quem só tem LER em Equipamentos continua lendo as notificações.
//   update — SÓ o dono, SÓ o campo `lida` (todos os outros campos travados com
//     :changed = false) — é o "marcar como lida" feito pelo próprio app.
//   create/delete — null: escrita SOMENTE pelo hook equip_os_comentarios.pb.js
//     (mesmo padrão imutável de equip_os_comentarios, mig 0049).
//
// Campos denormalizados (os_numero, equipamento, autor_nome, comentario) são
// preenchidos pelo hook no ato da gravação — o sino do app lista sem consultas
// extras e funciona para qualquer papel do usuário.
migrate(
  (app) => {
    // idempotente: coleção já criada — nada a fazer
    try {
      app.findCollectionByNameOrId('equip_os_notificacoes')
      return
    } catch (_) {}

    const collection = new Collection({
      name: 'equip_os_notificacoes',
      type: 'base',
      listRule: '@request.auth.id != "" && usuario_destino = @request.auth.id',
      viewRule: '@request.auth.id != "" && usuario_destino = @request.auth.id',
      createRule: null,
      updateRule:
        '@request.auth.id != "" && usuario_destino = @request.auth.id && @request.body.lida:changed = true && @request.body.usuario_destino:changed = false && @request.body.os:changed = false && @request.body.comentario_id:changed = false && @request.body.comentario:changed = false && @request.body.os_numero:changed = false && @request.body.equipamento:changed = false && @request.body.autor_comentario:changed = false && @request.body.autor_nome:changed = false',
      deleteRule: null,
      fields: [
        {
          name: 'usuario_destino',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'os',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('equip_os').id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'comentario_id',
          type: 'relation',
          required: false,
          collectionId: app.findCollectionByNameOrId('equip_os_comentarios').id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'comentario',
          type: 'text',
          required: true,
        },
        {
          name: 'os_numero',
          type: 'text',
          required: false,
        },
        {
          name: 'equipamento',
          type: 'text',
          required: false,
        },
        {
          name: 'autor_comentario',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'autor_nome',
          type: 'text',
          required: false,
        },
        {
          name: 'lida',
          type: 'bool',
          required: false,
        },
        {
          name: 'created',
          type: 'autodate',
          onCreate: true,
          onUpdate: false,
        },
        {
          name: 'updated',
          type: 'autodate',
          onCreate: true,
          onUpdate: true,
        },
      ],
      indexes: [
        'CREATE INDEX idx_osnotif_destino_created ON equip_os_notificacoes (usuario_destino, created)',
        'CREATE INDEX idx_osnotif_lida ON equip_os_notificacoes (usuario_destino, lida)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    // down: remove a coleção (esta migração é a criadora dela)
    try {
      const collection = app.findCollectionByNameOrId('equip_os_notificacoes')
      app.delete(collection)
    } catch (_) {}
  },
)
