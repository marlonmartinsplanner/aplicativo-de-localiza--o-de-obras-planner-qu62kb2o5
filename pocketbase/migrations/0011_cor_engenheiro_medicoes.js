// Migração 0011 — 1) Campo "cor" na coleção `engenheiros` (cor escolhida no cadastro);
//                  2) Nova coleção `medicoes` para a Medição de Obra em valor (R$).
//
// - "cor" é um select de uma posição com a paleta de pins já usada no mapa.
//   Vazio = sem cor definida → o app cai no comportamento antigo (hash do id / neutro).
// - `medicoes` guarda: obra (relation), valor (number), data (date), registrado_por
//   (relation→users), registrado_por_nome (text) e obs (text opcional).
// Idempotente: se o campo/coleção já existir, nada é feito.
// Nunca edita migrações anteriores.

const PALETA_COR = [
  '#e11d48', // rose-600
  '#2563eb', // blue-600
  '#16a34a', // green-600
  '#ea580c', // orange-600
  '#7c3aed', // violet-600
  '#0891b2', // cyan-600
  '#db2777', // pink-600
  '#4f46e5', // indigo-600
  '#4d7c0f', // lime-700
  '#0d9488', // teal-600
  '#b45309', // amber-700
]

migrate(
  (app) => {
    // 1) Campo cor em engenheiros
    const eng = app.findCollectionByNameOrId('engenheiros')
    if (!eng.fields.getByName('cor')) {
      eng.fields.add(
        new Field({
          name: 'cor',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: PALETA_COR,
        }),
      )
      app.save(eng)
      console.log('[0011] campo cor adicionado à coleção engenheiros.')
    } else {
      console.log('[0011] campo cor já existe em engenheiros — nada a fazer.')
    }

    // 2) Coleção medicoes
    try {
      app.findCollectionByNameOrId('medicoes')
      console.log('[0011] coleção medicoes já existe — nada a fazer.')
    } catch (_) {
      const obrasCol = app.findCollectionByNameOrId('obras')
      const regra = "@request.auth.id != ''"
      const medicoes = new Collection({
        name: 'medicoes',
        type: 'base',
        listRule: regra,
        viewRule: regra,
        createRule: regra,
        updateRule: regra,
        deleteRule: regra,
        fields: [
          {
            name: 'obra',
            type: 'relation',
            collectionId: obrasCol.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'valor', type: 'number', required: false, min: 0 },
          { name: 'data', type: 'date' },
          { name: 'obs', type: 'text' },
          { name: 'registrado_por_nome', type: 'text' },
          {
            name: 'registrado_por',
            type: 'relation',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_medicoes_obra ON medicoes (obra)',
          'CREATE INDEX idx_medicoes_created ON medicoes (created)',
        ],
      })
      app.save(medicoes)
      console.log('[0011] coleção medicoes criada.')
    }
  },
  (app) => {
    try {
      const med = app.findCollectionByNameOrId('medicoes')
      app.delete(med)
      console.log('[0011] down: coleção medicoes removida.')
    } catch (_) {}
    try {
      const eng = app.findCollectionByNameOrId('engenheiros')
      if (eng.fields.getByName('cor')) {
        eng.fields.removeByName('cor')
        app.save(eng)
        console.log('[0011] down: campo cor removido de engenheiros.')
      }
    } catch (_) {}
  },
)
