// Hook do módulo EQUIPAMENTOS (PocketBase / Skip Cloud) — roda no SERVIDOR.
// Histórico de transferências: sempre que um registro de equip_ativos muda de
// posição (obra ou almoxarifado), grava em equip_transferencias:
//   de onde (obra de origem ou "Almoxarifado central"),
//   para onde (obra de destino ou "Almoxarifado central"),
//   data/hora e usuário que executou (e.requestInfo().auth).
// Captura qualquer caminho de escrita (ficha do ativo, importação em massa,
// integrações), não só o botão "Transferir" da UI.
//
// Regras JSVM do projeto: nada fora de callbacks; sempre
// new Record(e.app.findCollectionByNameOrId(...)) — nunca new Record com string.

onRecordAfterUpdateSuccess(
  'equip_ativos',
  (e) => {
    const app = e.app
    const rec = e.record
    const original = rec.original()

    const usuarioId = (() => {
      try {
        return e.requestInfo().auth?.id || ''
      } catch (_) {
        return ''
      }
    })()
    const usuarioNome = (() => {
      try {
        return e.requestInfo().auth?.name || e.requestInfo().auth?.email || '(sistema)'
      } catch (_) {
        return '(sistema)'
      }
    })()

    const origemObra = original.getString('obra') || ''
    const origemAlmox = original.getBool('almoxarifado') || false
    const destinoObra = rec.getString('obra') || ''
    const destinoAlmox = rec.getBool('almoxarifado') || false

    // sem mudança de posição: nada a registrar
    const mesmoDestino = origemObra === destinoObra && origemAlmox === destinoAlmox
    const origemVazia = !origemObra && !origemAlmox
    if (mesmoDestino || origemVazia) {
      e.next()
      return
    }

    const obsRec = (() => {
      try {
        return rec.getString('obs_transferencia') || ''
      } catch (_) {
        return ''
      }
    })()

    const agora = new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z'
    try {
      const t = new Record(app.findCollectionByNameOrId('equip_transferencias'))
      t.set('ativo', rec.id)
      t.set('obra_origem', origemObra)
      t.set('origem_almoxarifado', origemAlmox)
      t.set('obra_destino', destinoObra)
      t.set('destino_almoxarifado', destinoAlmox)
      t.set('observacao', obsRec)
      t.set('usuario', usuarioNome)
      t.set('usuario_id', usuarioId)
      t.set('data', agora)
      app.save(t)
      console.log('[equipamentos] transferência registrada: ' + rec.id)
    } catch (err) {
      console.log('[equipamentos] falha ao registrar transferência: ' + err)
    }
    e.next()
  },
  'equip_ativos',
)
