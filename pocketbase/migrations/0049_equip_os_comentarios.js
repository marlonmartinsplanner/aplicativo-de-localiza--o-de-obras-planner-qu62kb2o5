/// <reference path="../pb_data/types.d.ts" />
// 0049 — Comentários das ordens de serviço de equipamentos: coleção
// `equip_os_comentarios` (histórico IMUTÁVEL — rastro de andamento da OS).
//
// Cada registro: OS (relação para equip_os), autor (relation users), texto e
// created. A escrita é feita EXCLUSIVAMENTE pelo hook
// equip_os_comentarios.pb.js (rota POST /backend/v1/planner/os-comentarios),
// que valida a MESMA alçada de edição em Equipamentos do hook
// equip_os_permissoes.pb.js — por isso as regras de API não permitem
// create/update/delete pela API (mesmo padrão de auditoria_logins, mig 0037);
// só leitura para quem já está autenticado.
migrate(
  (app) => {
    // Idempotente: no-op em banco vazio e se a coleção já existir.
    let jaExiste = false
    try {
      app.findCollectionByNameOrId('equip_os_comentarios')
      jaExiste = true
    } catch (_) {}

    if (!jaExiste) {
      const col = new Collection({
        type: 'base',
        name: 'equip_os_comentarios',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        // Histórico imutável: nenhuma escrita direta pela API — só o hook.
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'os',
            type: 'relation',
            required: true,
            collectionId: app.findCollectionByNameOrId('equip_os').id,
            maxSelect: 1,
            cascadeDelete: true, // OS excluída leva os comentários junto
          },
          {
            name: 'autor',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: false, // usuário sair não apaga o histórico da OS
          },
          { name: 'texto', type: 'text', required: true, min: 1, max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
      })
      col.addIndex('idx_oscom_os_created', false, 'os, created')
      col.addIndex('idx_oscom_autor', false, 'autor', '')
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('equip_os_comentarios')
      app.delete(col)
    } catch (_) {}
  },
)
