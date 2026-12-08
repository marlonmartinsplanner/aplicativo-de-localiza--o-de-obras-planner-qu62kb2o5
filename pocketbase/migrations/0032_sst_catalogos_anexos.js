// Migração 0032 — Segurança (SST): catálogos de inspeção de canteiro e anexos.
//
// 1) Coleções sst_cat_inspecoes_itens (SST-001..SST-288, com area) e
//    sst_cat_inspecao_origens (OFS-01..OFS-20) com seed idempotente:
//    só insere o código se ainda não existir — nunca falha, nunca duplica.
// 2) Campos de anexo: sst_dds.anexo e sst_fase3_atestados.anexo (PDF/imagem),
//    cada um protegido por try/catch (coleção pode não existir em bases antigas).
const AUTH = "@request.auth.id != ''"

function addCampo(app, col, field) {
  // getByName devolve null (não lança) quando o campo não existe.
  if (col.fields.getByName(field.name)) return
  col.fields.add(field)
  app.save(col)
}

function criarColecaoCatalogo(app, nome, comArea) {
  try {
    return app.findCollectionByNameOrId(nome)
  } catch (_) {}
  const campos = [
    { name: 'codigo', type: 'text', required: true, max: 20 },
    { name: 'descricao', type: 'text', max: 500 },
  ]
  if (comArea) campos.push({ name: 'area', type: 'text', max: 10 })
  campos.push(
    { name: 'ativo', type: 'bool' },
    { name: 'criado_por', type: 'text', max: 200 },
    { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
  )
  const col = new Collection({
    name: nome,
    type: 'base',
    listRule: AUTH,
    viewRule: AUTH,
    createRule: AUTH,
    updateRule: AUTH,
    deleteRule: AUTH,
    fields: campos,
    indexes: [],
  })
  col.indexes.push('CREATE UNIQUE INDEX idx_' + nome + '_codigo ON ' + nome + ' (codigo)')
  app.save(col)
  console.log('[0032] coleção ' + nome + ' criada.')
  return col
}

function seedCatalogo(app, nome, prefixo, total, areas) {
  let inseridos = 0
  for (let i = 1; i <= total; i++) {
    const codigo = prefixo + '-' + String(i).padStart(prefixo === 'OFS' ? 2 : 3, '0')
    try {
      app.findFirstRecordByFilter(nome, 'codigo = "' + codigo + '"')
      continue
    } catch (_) {}
    const rec = new Record(app.findCollectionByNameOrId(nome))
    rec.set('codigo', codigo)
    rec.set('descricao', '')
    if (areas) rec.set('area', String(areas[(i - 1) % areas.length]))
    rec.set('ativo', true)
    app.save(rec)
    inseridos++
  }
  console.log('[0032] ' + nome + ': ' + inseridos + ' códigos inseridos.')
}

function areasCanteiro() {
  return [
    '01',
    '02',
    '03',
    '04',
    '05',
    '06',
    '07',
    '08',
    '09',
    '10',
    '11',
    '12',
    '13',
    '14',
    '15',
    '16',
    '17',
    '18',
    '19',
    '20',
    '21',
    '22',
    '23',
    '24',
  ]
}

migrate(
  (app) => {
    // ------------------------------------------------ 1. Catálogos da inspeção
    criarColecaoCatalogo(app, 'sst_cat_inspecoes_itens', true)
    criarColecaoCatalogo(app, 'sst_cat_inspecao_origens', false)
    seedCatalogo(app, 'sst_cat_inspecoes_itens', 'SST', 288, areasCanteiro())
    seedCatalogo(app, 'sst_cat_inspecao_origens', 'OFS', 20, null)

    // ------------------------------------------------ 2. Anexos (DDS / Saúde)
    try {
      const dds = app.findCollectionByNameOrId('sst_dds')
      addCampo(app, dds, new FileField({ name: 'anexo', maxSelect: 1, maxSize: 5242880 }))
    } catch (e) {
      console.log('[0032] sst_dds: ' + e)
    }
    try {
      const aso = app.findCollectionByNameOrId('sst_fase3_atestados')
      addCampo(app, aso, new FileField({ name: 'anexo', maxSelect: 1, maxSize: 5242880 }))
    } catch (e) {
      console.log('[0032] sst_fase3_atestados: ' + e)
    }
    try {
      const oc = app.findCollectionByNameOrId('sst_fase3_ocorrencias')
      addCampo(app, oc, new FileField({ name: 'anexo', maxSelect: 1, maxSize: 5242880 }))
    } catch (e) {
      console.log('[0032] sst_fase3_ocorrencias: ' + e)
    }
  },
  (app) => {
    for (const nome of ['sst_cat_inspecoes_itens', 'sst_cat_inspecao_origens']) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch (_) {}
    }
    for (const nome of ['sst_dds', 'sst_fase3_atestados', 'sst_fase3_ocorrencias']) {
      try {
        const col = app.findCollectionByNameOrId(nome)
        col.fields.removeByName('anexo')
        app.save(col)
      } catch (_) {}
    }
  },
)
