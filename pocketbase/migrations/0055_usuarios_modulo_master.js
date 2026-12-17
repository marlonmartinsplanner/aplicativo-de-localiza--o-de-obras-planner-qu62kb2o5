/// <reference path="../pb_data/types.d.ts" />
// 0055 — Módulo "Usuários e alçadas de acesso" fica exclusivo dos MASTER
// (Marlon e Carla Martins, identificados por e-mail).
//
//  - `users`: lista/visão de OUTROS usuários passa a exigir papel "gerente"
//    (papel dos masters); o próprio usuário continua vendo/editando a si
//    mesmo. Sem isso o módulo inteiro ficaria aberto no servidor.
//  - `alcadas_abas`: leitura restrita ao DONO do registro ou a um master —
//    antes qualquer autenticado lia as alçadas de todo mundo. Gravação já era
//    só "gerente" (0035 + hook usuariosAlcadas.pb.js) e permanece igual.
//
// Idempotente: roda como no-op em banco vazio (coleções ausentes → skip) e
// regravar as mesmas regras não muda o resultado.

function pegarColecao(app, nome) {
  try {
    return app.findCollectionByNameOrId(nome)
  } catch (e) {
    return null
  }
}

migrate(
  (app) => {
    // 1) users: listar/ver só a si mesmo, ou qualquer usuário se for gerente
    const users = pegarColecao(app, 'users')
    if (users) {
      users.listRule = 'id = @request.auth.id || @request.auth.papel = "gerente"'
      users.viewRule = 'id = @request.auth.id || @request.auth.papel = "gerente"'
      app.save(users)
    }

    // 2) alcadas_abas: dono lê o próprio registro; master lê/define tudo.
    //    Gravação segue só master (papel "gerente").
    const alc = pegarColecao(app, 'alcadas_abas')
    if (alc) {
      alc.listRule = 'usuario = @request.auth.id || @request.auth.papel = "gerente"'
      alc.viewRule = 'usuario = @request.auth.id || @request.auth.papel = "gerente"'
      alc.createRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      alc.updateRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      alc.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(alc)
    }
  },
  (app) => {
    // volta ao estado anterior (0035): qualquer autenticado lê
    const users = pegarColecao(app, 'users')
    if (users) {
      users.listRule = 'id = @request.auth.id'
      users.viewRule = 'id = @request.auth.id'
      app.save(users)
    }
    const alc = pegarColecao(app, 'alcadas_abas')
    if (alc) {
      alc.listRule = '@request.auth.id != ""'
      alc.viewRule = '@request.auth.id != ""'
      app.save(alc)
    }
  },
)
