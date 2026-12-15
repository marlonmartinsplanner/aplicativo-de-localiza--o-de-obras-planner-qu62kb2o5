/**
 * 0043 — Almoxarifado: novas categorias de materiais (select alm_material.categoria).
 * Mantém as categorias existentes (Aço, Cimento, Drenagem, Pintura, EPI, Outro)
 * e acrescenta as 12 pedidas pelo usuário. Idempotente: só grava o que falta.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('alm_material')
    const campo = col.fields.getByName('categoria')
    const valores = campo.values || []
    const novas = [
      'Materiais elétricos',
      'Materiais hidráulicos',
      'Impermeabilização',
      'Revestimentos e pisos',
      'Esquadrias',
      'Louças e metais sanitários',
      'Ferramentas manuais',
      'Ferramentas elétricas',
      'Equipamentos',
      'Consumíveis operacionais',
      'Combustíveis e lubrificantes',
      'Sinalização',
    ]
    const faltantes = novas.filter((v) => valores.indexOf(v) === -1)
    if (faltantes.length > 0) {
      campo.values = valores.concat(faltantes)
      app.save(col)
      console.log('[0043] alm_material.categoria ganhou: ' + faltantes.join(', '))
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('alm_material')
    const campo = col.fields.getByName('categoria')
    campo.values = ['Aço', 'Cimento', 'Drenagem', 'Pintura', 'EPI', 'Outro']
    app.save(col)
  },
)
