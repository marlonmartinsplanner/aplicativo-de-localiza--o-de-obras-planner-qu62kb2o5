/// <reference path="../pb_data/types.d.ts" />
// Migração 0053 — NOTIFICAÇÃO DE PLANO DE MANUTENÇÃO ALTERADO.
//
// 1) Novo valor 'plano' no campo select `tipo` da coleção
//    equip_os_notificacoes (migs 0050/0051/0052) — o sino do app usa este
//    valor para o ícone/verb próprios. Idempotente, mesmo padrão da mig 0052:
//    só acrescenta o valor se ele ainda não existir; registros existentes
//    (comentário/conclusão/atribuição) não são tocados.
//
// 2) A notificação de plano não aponta para uma OS: o campo `os` (relation
//    obrigatória a equip_os) passa a ser OPCIONAL. Nada muda para as
//    notificações existentes — elas continuam gravando `os`. O hook
//    planos_notificacao.pb.js grava `os` vazio e leva a identificação do
//    plano nos denormalizados (os_numero = nome do plano, equipamento = ativo).
//    A updateRule (dono + só campo `lida`) NÃO muda; create/delete seguem null.
//
// 3) Índice do sino continua útil (usuario_destino, created) — nada a acrescentar:
//    o filtro do sino é o mesmo (lida, usuario_destino).

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')

    // 1) tipo ganha o valor 'plano'
    const campoTipo = col.fields.getByName('tipo')
    const valores = campoTipo.values || []
    if (valores.indexOf('plano') === -1) {
      campoTipo.values = valores.concat(['plano'])
      console.log('[0053] equip_os_notificacoes.tipo ganhou: plano')
    }

    // 2) `os` deixa de ser obrigatória (notificações de plano não têm OS)
    const campoOs = col.fields.getByName('os')
    if (campoOs && campoOs.required) {
      campoOs.required = false
      console.log('[0053] equip_os_notificacoes.os agora é opcional (plano não tem OS)')
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('equip_os_notificacoes')
    const campoTipo = col.fields.getByName('tipo')
    campoTipo.values = ['comentario', 'conclusao', 'atribuicao']
    // volta a exigir `os` — reversão vale só para registros criados SEM os,
    // que nesta base são exatamente os de plano (o hook só nasceu com a 0053)
    const campoOs = col.fields.getByName('os')
    if (campoOs) campoOs.required = true
    app.save(col)
  },
)
