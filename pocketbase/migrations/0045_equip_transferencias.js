/// <reference path="../pb_data/types.d.ts" />
// migração 0045: histórico de transferências de equipamentos.
// Coleção equip_transferencias: gravada SOMENTE pelo hook equipamentos.pb.js
// (nenhum usuário grava direto pela API — create/update/delete nulos);
// leitura autenticada, mesma alçada de leitura de Equipamentos (gerente,
// administrativo ou engenheiro).
migrate(
  (app) => {
    // idempotente: se a coleção já existe (reexecução), sai sem refazer
    try {
      app.findCollectionByNameOrId('equip_transferencias')
      return
    } catch (_) {}

    const ativosId = app.findCollectionByNameOrId('equip_ativos').id
    const obrasId = app.findCollectionByNameOrId('obras').id

    const regraLeitura =
      '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'

    const collection = new Collection({
      name: 'equip_transferencias',
      type: 'base',
      listRule: regraLeitura,
      viewRule: regraLeitura,
      // escrita apenas pelo hook (superuser): regras nulas
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'ativo', type: 'relation', required: true, collectionId: ativosId, maxSelect: 1 },
        {
          name: 'obra_origem',
          type: 'relation',
          required: false,
          collectionId: obrasId,
          maxSelect: 1,
        },
        { name: 'origem_almoxarifado', type: 'bool', required: false },
        {
          name: 'obra_destino',
          type: 'relation',
          required: false,
          collectionId: obrasId,
          maxSelect: 1,
        },
        { name: 'destino_almoxarifado', type: 'bool', required: false },
        { name: 'observacao', type: 'text', required: false },
        { name: 'usuario', type: 'text', required: false },
        {
          name: 'usuario_id',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'data', type: 'date', required: true },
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
      indexes: ['CREATE INDEX idx_equip_transfer_ativo ON equip_transferencias (ativo, data)'],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('equip_transferencias')
      app.delete(col)
    } catch (_) {}
  },
)
