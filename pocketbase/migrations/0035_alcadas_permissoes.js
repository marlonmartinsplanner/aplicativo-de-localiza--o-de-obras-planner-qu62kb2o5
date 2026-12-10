/// <reference path="../pb_data/types.d.ts" />
// 0035 — Alçadas granulares por aba (ler/editar/criar/excluir).
//  - Adiciona o campo JSON `permissoes` à coleção `alcadas_abas` (da 0027),
//    retroalimentando a partir do nível antigo (`alcadas`) para quem já tinha
//    registro. Idempotente: no-op em banco vazio e para registros já preenchidos.
//  - Regras de coleção: qualquer autenticado lê; só "gerente" grava.
//    (Regras não usam @request.data.* — não suportado neste backend.)
//  - A trava de autoelevação de papel em `users` vive no hook
//    pocketbase/hooks/usuariosAlcadas.pb.js (onRecordUpdateRequest), não em regra.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('alcadas_abas')

    // 1) campo JSON `permissoes`
    if (!col.fields.getByName('permissoes')) {
      col.fields.add(new JSONField({ name: 'permissoes', required: false }))
    }
    // 2) regras: leitura para autenticados, gravação só para gerente
    col.listRule = '@request.auth.id != ""'
    col.viewRule = '@request.auth.id != ""'
    col.createRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
    col.updateRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
    col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
    app.save(col)

    // 3) retroalimenta `permissoes` a partir do nível antigo (idempotente)
    const equivalentes = {
      MODIFICAR: { ler: true, editar: true, criar: true, excluir: true },
      EDITAR: { ler: true, editar: true, criar: true, excluir: false },
      LER: { ler: true, editar: false, criar: false, excluir: false },
      NAO_ACESSAR: { ler: false, editar: false, criar: false, excluir: false },
      BLOQUEAR: { ler: false, editar: false, criar: false, excluir: false },
    }
    let registros = []
    try {
      registros = app.findRecordsByFilter('alcadas_abas', '', '-created', 0, 0)
    } catch (_) {
      registros = []
    }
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

    // 4) users: regra de update não menciona @request.data (a trava de papel
    //    é feita pelo hook usuariosAlcadas.pb.js). Mantém "só o próprio edita".
    const users = app.findCollectionByNameOrId('users')
    users.updateRule = 'id = @request.auth.id'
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
