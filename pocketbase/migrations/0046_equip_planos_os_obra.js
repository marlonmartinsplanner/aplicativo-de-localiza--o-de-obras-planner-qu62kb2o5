/// <reference path="../pb_data/types.d.ts" />
// migração 0046: acompanhamento do plano de manutenção e das OS na
// transferência de equipamentos.
// Adiciona o campo relation `obra` em equip_planos_manutencao e em equip_os
// (ambos apontando para `obras`), para que o hook equipamentos.pb.js possa
// "acompanhar o ativo": quando o equipamento muda de obra (ou vai para o
// Almoxarifado central), o plano ativo e as OS em aberto passam a apontar
// para o mesmo lugar. Idempotente.
//
// Backfill de vínculos existentes: planos e OS em aberto passam a apontar
// para a obra ATUAL do ativo vinculado (planos concluídos/históricos e OS
// concluídas/canceladas mantêm a obra que tinham na época — vazia, se nunca
// foi gravada). Sem campo `obra` na época não havia obra gravada, então o
// backfill é a restauração "de onde deveria estar hoje".
migrate(
  (app) => {
    const obrasId = app.findCollectionByNameOrId('obras').id

    const colecoes = ['equip_planos_manutencao', 'equip_os']
    colecoes.forEach((nome) => {
      const col = app.findCollectionByNameOrId(nome)
      if (!col.fields.getByName('obra')) {
        col.fields.add(
          new Field({
            type: 'relation',
            name: 'obra',
            required: false,
            collectionId: obrasId,
            maxSelect: 1,
          }),
        )
        app.save(col)
      }
    })

    // ---- backfill (fora da guarda do campo: roda sempre, custo baixo) ----
    // Planos ativos (e também planos inativos não afetam a UI, mas o campo
    // de obra é da ficha do plano, não do estado — segue a obra do ativo).
    const planos = app.findRecordsByFilter('equip_planos_manutencao', 'obra = ""', '', 2000, 0)
    planos.forEach(function (p) {
      const ativoId = p.getString('ativo') || ''
      if (!ativoId) return
      const ativo = (() => {
        try {
          return app.findRecordById('equip_ativos', ativoId)
        } catch (_) {
          return null
        }
      })()
      const obraAtivo = ativo ? ativo.getString('obra') || '' : ''
      if (obraAtivo && obraAtivo !== (p.getString('obra') || '')) {
        p.set('obra', obraAtivo)
        app.save(p)
      }
    })

    // OS em aberto: obra = obra atual do ativo (não toca concluídas/canceladas)
    const os = app.findRecordsByFilter(
      'equip_os',
      '(status = "Aberta" || status = "Em execução") && obra = ""',
      '',
      2000,
      0,
    )
    os.forEach(function (o) {
      const ativoId = o.getString('ativo') || ''
      if (!ativoId) return
      const ativo = (() => {
        try {
          return app.findRecordById('equip_ativos', ativoId)
        } catch (_) {
          return null
        }
      })()
      const obraAtivo = ativo ? ativo.getString('obra') || '' : ''
      if (obraAtivo && obraAtivo !== (o.getString('obra') || '')) {
        o.set('obra', obraAtivo)
        app.save(o)
      }
    })
  },
  (app) => {
    ;['equip_planos_manutencao', 'equip_os'].forEach((nome) => {
      try {
        const col = app.findCollectionByNameOrId(nome)
        if (col.fields.getByName('obra')) {
          col.fields.removeByName('obra')
          app.save(col)
        }
      } catch (_) {}
    })
  },
)
