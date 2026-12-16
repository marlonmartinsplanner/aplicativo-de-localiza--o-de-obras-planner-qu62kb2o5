/// <reference path="../pb_data/types.d.ts" />
// Migração 0052 — novo valor 'atribuicao' no campo select `tipo` da coleção
// equip_os_notificacoes (migs 0050/0051).
//
// Notifica o RESPONSÁVEL quando uma OS de equipamento é atribuída a ele —
// criada já com responsável, ou editada e o campo `criado_por` (o responsável
// da OS, mesma fonte do filtro de responsável da Manutenção) muda de valor.
// Hook: equip_os_atribuicao.pb.js.
//
// Idempotente: só acrescenta o valor se ele ainda não existir; registros
// existentes (comentário/conclusão) não são tocados — backfill preservando.
//
// Regras da coleção (list/view por dono, update só campo `lida`) NÃO mudam.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')
    const campo = col.fields.getByName('tipo')
    const valores = campo.values || []
    if (valores.indexOf('atribuicao') === -1) {
      campo.values = valores.concat(['atribuicao'])
      app.save(col)
      console.log('[0052] equip_os_notificacoes.tipo ganhou: atribuicao')
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')
    const campo = col.fields.getByName('tipo')
    campo.values = ['comentario', 'conclusao']
    app.save(col)
  },
)
