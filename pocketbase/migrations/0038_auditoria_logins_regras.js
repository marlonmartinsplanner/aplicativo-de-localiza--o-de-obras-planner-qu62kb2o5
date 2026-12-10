/// <reference path="../pb_data/types.d.ts" />
// 0038 — Auditoria de login: aperta as regras de API da coleção `auditoria_logins`.
//
// Leitura (list/view) exige estar autenticado E papel "gerente" — os masters
// (Marlon e Carla Martins) são os únicos com papel "gerente" (migração 0034),
// mesma proteção aplicada às coleções sensíveis pela 0034. Sem create/update/
// delete pela API: a escrita é feita só pelo hook auditoriaLogin.pb.js, que
// salva o registro como superuser (regras de API não se aplicam ao hook).
//
// Assim, um usuário comum não lê os registros nem pela API direta — a consulta
// é pela aba Auditoria, que respeita a alçada `pode('Auditoria','ler')`.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('auditoria_logins')
    } catch (_) {
      console.log('[0038] coleção auditoria_logins ausente — nada a fazer')
      return
    }
    if (!col) return

    col.listRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
    col.viewRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
    col.createRule = null
    col.updateRule = null
    col.deleteRule = null
    app.save(col)
  },
  (app) => {
    // Reverso: volta ao estado da 0037.
    let col = null
    try {
      col = app.findCollectionByNameOrId('auditoria_logins')
    } catch (_) {
      return
    }
    if (!col) return
    col.listRule = '@request.auth.id != ""'
    col.viewRule = '@request.auth.id != ""'
    col.createRule = null
    col.updateRule = null
    col.deleteRule = null
    app.save(col)
  },
)
