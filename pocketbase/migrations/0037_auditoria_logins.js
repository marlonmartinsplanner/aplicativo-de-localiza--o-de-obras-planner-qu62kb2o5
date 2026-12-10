/// <reference path="../pb_data/types.d.ts" />
// 0037 — Auditoria de login: coleção `auditoria_logins` + índices.
//
// Cada tentativa de autenticação (sucesso ou falha) gera um registro com
// e-mail tentado, resultado, método, IP e user-agent. A escrita é feita
// EXCLUSIVAMENTE pelo hook auditoriaLogin.pb.js (onRecordAuthWithPasswordRequest),
// por isso as regras de API não permitem create/update/delete pela API —
// só leitura para quem já está autenticado.
//
// Regras coerentes com o projeto (0034): exige @request.auth.id != "".
// A restrição de quem vê a listagem na UI é a alçada da aba Auditoria
// (pode('Auditoria','ler') do AlcadasContext); na API, quem está autenticado
// consegue listar — os dados gravados (e-mail, resultado, IP) são os mesmos que
// o próprio servidor já registra no log de activity.
migrate(
  (app) => {
    // Idempotente: no-op em banco vazio e se a coleção já existir.
    let jaExiste = false
    try {
      app.findCollectionByNameOrId('auditoria_logins')
      jaExiste = true
    } catch (_) {}

    if (!jaExiste) {
      const col = new Collection({
        type: 'base',
        name: 'auditoria_logins',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'email', type: 'text', required: true },
          {
            name: 'usuario',
            type: 'relation',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            required: false,
            cascadeDelete: false,
          },
          { name: 'sucesso', type: 'bool', required: true },
          { name: 'metodo', type: 'text', required: false },
          { name: 'ip', type: 'text', required: false },
          { name: 'userAgent', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
      })
      col.addIndex('idx_audlog_email', false, 'email', '')
      col.addIndex('idx_audlog_created', false, 'created', '')
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('auditoria_logins')
      app.delete(col)
    } catch (_) {}
  },
)
