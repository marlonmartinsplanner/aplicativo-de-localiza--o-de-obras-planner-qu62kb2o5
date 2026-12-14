/**
 * 0041 — Metas de SST para o Dashboard de indicadores.
 *
 * Coleção `sst_metas`: um registro por ano/obra (obra vazia = meta geral do ano).
 * Campos de meta por KPI, todos opcionais — só o que o gerente preencher vale:
 * meta_tf, meta_tg, meta_ocorrencias, meta_dias_perdidos, meta_inspecoes,
 * meta_dds, meta_treinamentos.
 *
 * Regras: leitura exige autenticação; escrita (create/update/delete) somente
 * papel "gerente" (mesmo padrão de campo papel da migração 0034).
 */
migrate(
  (app) => {
    const idObras = app.findCollectionByNameOrId('obras').id

    const collection = new Collection({
      name: 'sst_metas',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != "" && @request.auth.papel = "gerente"',
      updateRule: '@request.auth.id != "" && @request.auth.papel = "gerente"',
      deleteRule: '@request.auth.id != "" && @request.auth.papel = "gerente"',
      fields: [
        { name: 'ano', type: 'number', required: true, onlyInt: true },
        {
          name: 'obra',
          type: 'relation',
          collectionId: idObras,
          maxSelect: 1,
        },
        { name: 'meta_tf', type: 'number' },
        { name: 'meta_tg', type: 'number' },
        { name: 'meta_ocorrencias', type: 'number', onlyInt: true },
        { name: 'meta_dias_perdidos', type: 'number', onlyInt: true },
        { name: 'meta_inspecoes', type: 'number', onlyInt: true },
        { name: 'meta_dds', type: 'number', onlyInt: true },
        { name: 'meta_treinamentos', type: 'number', onlyInt: true },
        { name: 'criado_por', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_sst_metas_ano ON sst_metas (ano)',
        'CREATE INDEX idx_sst_metas_obra ON sst_metas (obra)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('sst_metas')
      app.delete(collection)
    } catch (_) {
      // já não existe — nada a desfazer
    }
  },
)
