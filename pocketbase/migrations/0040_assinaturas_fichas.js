/// <reference path="../pb_data/types.d.ts" />
// 0040 — Campo de ASSINATURA MANUSCRITA ("risco") nas fichas e relatórios.
// Uma assinatura desenhada no canvas é gravada como PNG em base64 dentro do
// próprio registro da ficha (campo text, o padrão do app — ver
// sst_fase3_ocorrencias.assinaturaDataUrl), uma por ficha.
// Idempotente: no-op se o campo/coleção já existir; não mexe em dados nem em
// regras de API; regras da coleção nova são string literais com @request.auth.

const COLECOES_COM_ASSINATURA = [
  'qual_fvs',
  'qual_rnc',
  'sst_inspecao_canteiro',
  'sst_dds',
  'sst_apr',
  'sst_pt',
  'sst_os_operacional',
  'equip_os',
  'equip_medicoes',
  'equip_contratos_locacao',
  'sst_fase3_turmas',
  'sst_fase3_ocorrencias',
]

migrate(
  (app) => {
    for (const nome of COLECOES_COM_ASSINATURA) {
      const col = app.findCollectionByNameOrId(nome)
      if (!col.fields.getByName('assinatura_risco')) {
        col.fields.add(new TextField({ name: 'assinatura_risco', max: 0 }))
        app.save(col)
      }
    }
  },
  (app) => {
    for (const nome of COLECOES_COM_ASSINATURA) {
      const col = app.findCollectionByNameOrId(nome)
      if (col.fields.getByName('assinatura_risco')) {
        col.fields.removeByName('assinatura_risco')
        app.save(col)
      }
    }
  },
)
