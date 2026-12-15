/// <reference path="../pb_data/types.d.ts" />
// migração 0047: backfill idempotente da obra em planos de manutenção e OS
// criados ANTES da v0.0.152 (mig 0046 adicionou o campo, mas o backfill da
// 0046 foi parado antes de aplicar — os registros antigos ficaram com obra
// vazia). Regras:
//   - planos de manutenção ativos: obra = obra atual do ativo vinculado;
//   - OS em aberto (Aberta/Em execução): obra = obra atual do ativo;
//   - OS concluídas/canceladas: mantêm a obra que tinham na época (vazia
//     quando nunca foi gravada) — histórico não é reescrito.
// Rodando em cima da 0046 e regravando apenas registros com obra vazia, é
// idempotente (segunda execução não muda nada).
migrate(
  (app) => {
    // garante o campo (0046 pode não ter aplicado a guarda do campo em
    // bancos novos): idempotente.
    const obrasId = app.findCollectionByNameOrId('obras').id
    ;['equip_planos_manutencao', 'equip_os'].forEach((nome) => {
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

    // ---- backfill ----
    const obraDoAtivo = (ativoId) => {
      if (!ativoId) return ''
      try {
        const a = app.findRecordById('equip_ativos', ativoId)
        return a.getString('obra') || ''
      } catch (_) {
        return ''
      }
    }

    // 1) planos de manutenção: a obra acompanha o ativo (o plano é da ficha,
    //    não do estado — ativo_plano true ou false, grava a obra atual).
    app
      .findRecordsByFilter('equip_planos_manutencao', 'obra = ""', '', 2000, 0)
      .forEach(function (p) {
        const obra = obraDoAtivo(p.getString('ativo') || '')
        if (obra && obra !== (p.getString('obra') || '')) {
          p.set('obra', obra)
          app.save(p)
        }
      })

    // 2) OS em aberto: mesma regra do plano (concluídas/canceladas ficam com
    //    a obra da época, como histórico).
    app
      .findRecordsByFilter(
        'equip_os',
        '(status = "Aberta" || status = "Em execução") && obra = ""',
        '',
        2000,
        0,
      )
      .forEach(function (o) {
        const obra = obraDoAtivo(o.getString('ativo') || '')
        if (obra && obra !== (o.getString('obra') || '')) {
          o.set('obra', obra)
          app.save(o)
        }
      })
  },
  (app) => {
    // down: não remove o campo (0046 cuida dele); apenas desfaz o backfill
    // nos registros que ainda apontam para a obra do ativo.
    ;['equip_planos_manutencao', 'equip_os'].forEach((nome) => {
      try {
        app.findRecordsByFilter(nome, 'obra != ""', '', 2000, 0).forEach(function (r) {
          const ativoId = r.getString('ativo') || ''
          if (!ativoId) return
          try {
            const a = app.findRecordById('equip_ativos', ativoId)
            if ((a.getString('obra') || '') === (r.getString('obra') || '')) {
              r.set('obra', '')
              app.save(r)
            }
          } catch (_) {}
        })
      } catch (_) {}
    })
  },
)
