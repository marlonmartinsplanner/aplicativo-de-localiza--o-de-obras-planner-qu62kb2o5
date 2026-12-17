// Migração 0057 — Exclusão de colaborador SST com histórico (relação opcional).
//
// Problema: sst_colaborador era referenciado com required:true e SEM
// cascadeDelete por cinco coleções (sst_epi_entrega, sst_epi_termo,
// sst_pt_executante, sst_fase3_aso, sst_fase3_atestados). O PocketBase recusa
// o DELETE do colaborador com erro 400 ("relation cannot be resolved"/integridade
// referencial) enquanto existir qualquer vínculo — ou seja, exatamente o caso
// comum: colaborador com histórico.
//
// Solução escolhida: tornar a relação `colaborador` OPCIONAL (required:false)
// nas cinco coleções — NÃO cascadeDelete. Todos os cinco registros são
// documentos legais/históricos de SST (registro de entrega de EPI — NR-6,
// termo de ciência e responsabilidade assinado, PT executada, ASO emitido,
// atestado/afastamento): apagá-los junto com o colaborador destruiria
// histórico que precisa sobreviver a ele. Com a relação opcional, o DELETE do
// colaborador zera o vínculo (NULL) e o registro histórico permanece, exibido
// como "—" na tela (a UI já tolera relação vazia: nomeColab em AbaSaude e o
// fallback `col?.nome || '?'` em AbaEpi).
//
// Idempotente: se a coleção não existir (banco vazio replays) ou o campo já
// estiver opcional, nada é feito. `down` restaura required:true (só funciona
// se nenhum vínculo ficou órfão, pois o campo voltaria a exigir valor).

migrate(
  (app) => {
    const colecoes = [
      'sst_epi_entrega',
      'sst_epi_termo',
      'sst_pt_executante',
      'sst_fase3_aso',
      'sst_fase3_atestados',
    ]

    for (const nome of colecoes) {
      let col
      try {
        col = app.findCollectionByNameOrId(nome)
      } catch (_) {
        console.log('[0057] coleção ' + nome + ' não existe — nada a fazer.')
        continue
      }
      const f = col.fields.getByName('colaborador')
      if (!f) {
        console.log('[0057] ' + nome + ' sem campo colaborador — nada a fazer.')
        continue
      }
      if (!f.required) {
        console.log('[0057] ' + nome + '.colaborador já é opcional — nada a fazer.')
        continue
      }
      f.required = false
      app.save(col)
      console.log('[0057] ' + nome + '.colaborador agora é opcional (required:false).')
    }
  },
  (app) => {
    const colecoes = [
      'sst_epi_entrega',
      'sst_epi_termo',
      'sst_pt_executante',
      'sst_fase3_aso',
      'sst_fase3_atestados',
    ]

    for (const nome of colecoes) {
      let col
      try {
        col = app.findCollectionByNameOrId(nome)
      } catch (_) {
        continue
      }
      const f = col.fields.getByName('colaborador')
      if (f && !f.required) {
        // Volta a exigir valor — só tem efeito se nenhum vínculo ficou órfão
        // (NULL) no banco; caso contrário o save falha e o down termina aqui.
        try {
          f.required = true
          app.save(col)
          console.log('[0057 down] ' + nome + '.colaborador voltou a required:true.')
        } catch (e) {
          console.log('[0057 down] ' + nome + ': ' + e)
        }
      }
    }
  },
)
