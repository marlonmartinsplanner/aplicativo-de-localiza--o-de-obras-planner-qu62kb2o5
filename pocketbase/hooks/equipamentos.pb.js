// Hook do módulo EQUIPAMENTOS (PocketBase / Skip Cloud) — roda no SERVIDOR.
// 1) Histórico de transferências: sempre que um registro de equip_ativos muda
//    de posição (obra ou almoxarifado), grava em equip_transferencias:
//      de onde (obra de origem ou "Almoxarifado central"),
//      para onde (obra de destino ou "Almoxarifado central"),
//      data/hora e usuário que executou (e.requestInfo().auth).
//    Captura qualquer caminho de escrita (ficha do ativo, importação em massa,
//    integrações), não só o botão "Transferir" da UI.
// 2) ACOMPANHAMENTO (opção "Acompanhar o ativo"): na mesma mudança de posição,
//    o plano de manutenção do ativo e as OS em aberto (Aberta/Em execução)
//    passam a apontar para o mesmo lugar do equipamento — obra de destino ou
//    Almoxarifado central (obra vazia). Enviado de volta a uma obra, o vínculo
//    se restaura. OS concluídas/canceladas e planos não são apagados nem
//    concluídos por causa da transferência.
//
// Regras JSVM do projeto: nada fora de callbacks; sempre
// new Record(e.app.findCollectionByNameOrId(...)) — nunca new Record com string;
// sempre record.id (nunca .getId()).

// ---------------------------------------------------------------
// 0) CRIAÇÃO: plano de manutenção e OS nascem com a obra ATUAL do ativo
//    (cobertura por hook, valendo para qualquer caminho de escrita: UI,
//    importação em massa, integração). A obra acompanha o ativo (opção
//    "Acompanhar o ativo") desde o nascimento do registro.
//    (JSVM: nada no escopo do arquivo — lógica inteira dentro do callback.)
// ---------------------------------------------------------------
onRecordAfterCreateSuccess('equip_planos_manutencao', (e) => {
  const app = e.app
  const rec = e.record
  try {
    const ativoId = rec.getString('ativo') || ''
    let obra = rec.getString('obra') || ''
    if (!obra && ativoId) {
      try {
        obra = app.findRecordById('equip_ativos', ativoId).getString('obra') || ''
      } catch (_) {}
    }
    if (obra && obra !== (rec.getString('obra') || '')) {
      rec.set('obra', obra)
      app.save(rec)
      console.log('[equipamentos] plano ' + rec.id + ' nasceu com obra ' + obra)
    }
  } catch (err) {
    console.log('[equipamentos] falha ao carimbar obra do plano no create: ' + err)
  }
  e.next()
})

onRecordAfterCreateSuccess('equip_os', (e) => {
  const app = e.app
  const rec = e.record
  try {
    const ativoId = rec.getString('ativo') || ''
    let obra = rec.getString('obra') || ''
    if (!obra && ativoId) {
      try {
        obra = app.findRecordById('equip_ativos', ativoId).getString('obra') || ''
      } catch (_) {}
    }
    if (obra && obra !== (rec.getString('obra') || '')) {
      rec.set('obra', obra)
      app.save(rec)
      console.log('[equipamentos] OS ' + rec.id + ' nasceu com obra ' + obra)
    }
  } catch (err) {
    console.log('[equipamentos] falha ao carimbar obra da OS no create: ' + err)
  }
  e.next()
})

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

    // sem mudança de posição: nada a registrar nem a propagar
    const mesmoDestino = origemObra === destinoObra && origemAlmox === destinoAlmox
    const origemVazia = !origemObra && !origemAlmox
    if (mesmoDestino || origemVazia) {
      e.next()
      return
    }

    // ---------------------------------------------------------------
    // 1) Plano de manutenção + OS em aberto ACOMPANHAM o equipamento.
    //    Roda ANTES de gravar a transferência (e só se ela ainda não
    //    existir), para que o estado do plano/OS no registro do histórico
    //    já reflita a obra de destino. Nunca apaga nem conclui OS.
    // ---------------------------------------------------------------
    const destinoIgualOrigem = origemObra === destinoObra // mero toggle de almoxarifado
    try {
      // a) planos de manutenção do ativo: apontam para o destino (obra ou vazio=almox)
      const planos = app.findRecordsByFilter(
        'equip_planos_manutencao',
        'ativo = {:id} && obra != {:obra}',
        '',
        200,
        0,
        { id: rec.id, obra: destinoObra },
      )
      planos.forEach(function (p) {
        p.set('obra', destinoObra)
        app.save(p)
      })

      // b) OS em aberto do ativo: mesma coisa (concluídas/canceladas ficam
      //    com a obra da época, como histórico)
      const osAbertas = app.findRecordsByFilter(
        'equip_os',
        'ativo = {:id} && (status = "Aberta" || status = "Em execução") && obra != {:obra}',
        '',
        200,
        0,
        { id: rec.id, obra: destinoObra },
      )
      osAbertas.forEach(function (o) {
        o.set('obra', destinoObra)
        app.save(o)
      })
    } catch (err) {
      console.log(
        '[equipamentos] falha ao propagar plano/OS na transferência (' +
          (destinoIgualOrigem ? 'toggle almoxarifado' : 'obra ' + destinoObra) +
          '): ' +
          err,
      )
    }

    // ---------------------------------------------------------------
    // 2) Histórico: grava a transferência (comportamento mantido igual).
    // ---------------------------------------------------------------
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
