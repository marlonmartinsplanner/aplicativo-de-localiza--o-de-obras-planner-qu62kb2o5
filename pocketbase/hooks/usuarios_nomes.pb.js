/// <reference path="../pb_data/types.d.ts" />
// Hook — GET /api/planner/usuarios: id + nome dos usuários, só autenticados.
//
// Motivo: a regra de lista da coleção `users` é `id = @request.auth.id`, então
// o app não consegue resolver o campo `criado_por` (texto, id do usuário) das
// OS de equipamentos para o nome do responsável. Este hook devolve o mapa
// mínimo ({id, nome}) que os filtros de responsável precisam — sem e-mail,
// sem papel, sem token.

// Runtime goja do PocketBase (JSVM): NADA no escopo do arquivo — cada callback
// carrega seus próprios helpers internos. Sempre record.id (nunca .getId()).
routerAdd('GET', '/api/planner/usuarios', (e) => {
  const auth = e.requestInfo().auth || null
  if (!auth) {
    throw new ForbiddenError('Autentique-se para listar os usuários.')
  }
  const registros = $app.findRecordsByFilter('users', 'id != ""', 'name', 500, 0)
  const usuarios = registros.map(function (r) {
    return { id: String(r.id), nome: String(r.get('name') || '') }
  })
  return e.json(200, { usuarios })
})
