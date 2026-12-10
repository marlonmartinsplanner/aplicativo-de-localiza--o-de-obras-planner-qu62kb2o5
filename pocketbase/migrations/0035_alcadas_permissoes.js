/// <reference path="../pb_data/types.d.ts" />
// 0035 — Alçadas granulares por aba (ler/editar/criar/excluir).
//  - Adiciona o campo JSON `permissoes` à coleção `alcadas_abas` (da 0027),
//    preenchendo a partir do nível antigo para quem já tinha alçada gravada.
//  - users: impede autoelevação de papel — só gerente pode trocar o próprio
//    papel; quem não é não pode enviar o campo.
//  - alcadas_abas: só gerente grava (create/update/delete); os demais só leem.

function regraLeitura() {
  return '@request.auth.id != ""'
}

function regraGravacao() {
  return '@request.auth.id != "" && @request.auth.papel = "gerente"'
}

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('alcadas_abas')
    if (!col.fields.getByName('permissoes')) {
      col.fields.add(new JSONField({ name: 'permissoes', required: false }))
    }
    app.save(col)

    // Retroalimenta `permissoes` a partir do nível antigo (idempotente:
    // só preenche registros sem o campo).
    const equivalentes = {
      MODIFICAR: { ler: true, editar: true, criar: true, excluir: true },
      EDITAR: { ler: true, editar: true, criar: true, excluir: false },
      LER: { ler: true, editar: false, criar: false, excluir: false },
      NAO_ACESSAR: { ler: false, editar: false, criar: false, excluir: false },
      BLOQUEAR: { ler: false, editar: false, criar: false, excluir: false },
    }
    const registros = app.findRecordsByFilter('alcadas_abas', '', '', 0, 0)
    registros.forEach((rec) => {
      const permissoes = rec.get('permissoes')
      if (permissoes && typeof permissoes === 'object' && Object.keys(permissoes).length > 0) return
      const alcadas = rec.get('alcadas') || {}
      const traduzido = {}
      Object.keys(alcadas).forEach((aba) => {
        const nivel = alcadas[aba]
        if (equivalentes[nivel]) traduzido[aba] = equivalentes[nivel]
      })
      rec.set('permissoes', traduzido)
      app.save(rec)
    })

    // Alcadas: regras de gravação restritas ao gerente.
    col.listRule = regraLeitura()
    col.viewRule = regraLeitura()
    col.createRule = regraGravacao()
    col.updateRule = regraGravacao()
    col.deleteRule = regraGravacao()
    app.save(col)

    // users: sem autoelevação de papel — só gerente pode trocar o próprio.
    const users = app.findCollectionByNameOrId('users')
    users.updateRule =
      '@request.auth.id != "" && id = @request.auth.id && (@request.auth.papel = "gerente" || (@request.data.papel:isset = false || @request.data.papel = @request.auth.papel))'
    app.save(users)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('alcadas_abas')
    if (col.fields.getByName('permissoes')) {
      col.fields.removeByName('permissoes')
    }
    col.listRule = '@request.auth.id != ""'
    col.viewRule = '@request.auth.id != ""'
    col.createRule = '@request.auth.id != ""'
    col.updateRule = '@request.auth.id != ""'
    col.deleteRule = '@request.auth.id != ""'
    app.save(col)
    const users = app.findCollectionByNameOrId('users')
    users.updateRule = 'id = @request.auth.id'
    app.save(users)
  },
)
