/// <reference path="../pb_data/types.d.ts" />
// Mig 0056 — CONTROLE DE PRESENÇA DO EFETIVO (aba Efetivo, SST).
//
// Lançamento diário por obra + data, no formato da mensagem de WhatsApp que a
// Segurança/RH envia hoje ("Efetivo dd/mm/aaaa" com seções Faltas, Atestado,
// Saída, Atraso, Obs): um registro por obra+data (índice único) e, para cada
// colaborador da obra, o ESTADO DO DIA:
//   presente (default) · falta · atestado · saida · atraso
// mais uma observação livre por colaborador ("Obs" do dia).
//
// A lista nominal vive no campo JSON `presencas` (padrão sst_dds.presencas —
// um array de objetos pequenos, lido pelo cliente), com nome/função/empresa
// denormalizados para o histórico e o PDF continuarem válidos mesmo que o
// colaborador mude de obra ou seja desligado depois.
//
// Regras: leitura autenticada (mesmo critério das demais coleções SST);
// gravação exige papel gerente/seguranca/engenheiro/rh — quem tem alçada de
// só leitura na aba Segurança não grava (a tela também bloqueia via podeGravar).

migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('sst_efetivo_presencas')
      return // já aplicada
    } catch (_) {}

    const AUTODATE = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]
    const idObras = app.findCollectionByNameOrId('obras').id

    const col = new Collection({
      type: 'base',
      name: 'sst_efetivo_presencas',
      fields: [
        { name: 'obra', type: 'relation', collectionId: idObras, required: true, maxSelect: 1 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'presencas',
          type: 'json',
          maxSize: 2000000,
        },
        { name: 'criado_por', type: 'text', max: 200 },
        ...AUTODATE,
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_sst_efetivo_pres_un ON sst_efetivo_presencas (obra, data)',
      ],
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule:
        "@request.auth.id != '' && (@request.auth.papel = 'gerente' || @request.auth.papel = 'seguranca' || @request.auth.papel = 'engenheiro' || @request.auth.papel = 'rh')",
      updateRule:
        "@request.auth.id != '' && (@request.auth.papel = 'gerente' || @request.auth.papel = 'seguranca' || @request.auth.papel = 'engenheiro' || @request.auth.papel = 'rh')",
      deleteRule:
        "@request.auth.id != '' && (@request.auth.papel = 'gerente' || @request.auth.papel = 'seguranca')",
    })
    app.save(col)
    console.log('[0056] coleção sst_efetivo_presencas criada.')
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('sst_efetivo_presencas'))
    } catch (_) {}
  },
)
