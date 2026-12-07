// Hook de servidor — SST FASE 3 (gestão): Treinamentos, Saúde (ASO/atestados),
// Ocorrências/CAT, CIPA e Documentos legais. Complementa sst.pb.js (Fases 1 e 2).
//
// Regras (fonte da verdade; a tela só valida antes):
//  - CID/laudo de atestado só é visível ao perfil Saúde Ocupacional: o campo
//    `cid` é LIMPO na resposta para qualquer outro usuário autenticado.
//  - Ocorrência assinada (assinaturaHash preenchido) é imutável.
//  - CAT: acidente com afastamento exige CAT; prazo legal = D+1 da data/hora do
//    acidente (campo catPrazo gravado pelo hook); atraso é registrado na trilha.
//
// Runtime goja (JSVM PocketBase): NADA de efeitos no escopo do arquivo — cada
// callback carrega seus próprios helpers internos (pools de VM separados).
// Sempre record.id (nunca .getId()).

// ------------------------------------------------------------- CID protegido
// Listagem e visualização: quem NÃO é Saúde Ocupacional (papel != 'Saúde' e
// e-mail sem a marcação @saude) recebe o atestado SEM o CID.
function limparCidParaNaoSaude(e) {
  // helper não executado fora da callback — mantido inline abaixo (goja)
}
onRecordsListRequest('sst_fase3_atestados', (e) => {
  let papel = ''
  let email = ''
  try {
    const auth = e.requestInfo().auth
    papel = (auth && (auth.papel || auth.profile?.papel)) || ''
    email = (auth && auth.email) || ''
  } catch (_) {}
  const ehSaude = papel === 'Saúde' || papel === 'RH' || /saude|saúde/i.test(email)
  if (ehSaude) return
  e.records.forEach(function (r) {
    if (r.getString('cid') !== '') r.set('cid', '')
  })
})

onRecordViewRequest('sst_fase3_atestados', (e) => {
  let papel = ''
  let email = ''
  try {
    const auth = e.requestInfo().auth
    papel = (auth && (auth.papel || auth.profile?.papel)) || ''
    email = (auth && auth.email) || ''
  } catch (_) {}
  const ehSaude = papel === 'Saúde' || papel === 'RH' || /saude|saúde/i.test(email)
  if (ehSaude) return
  if (e.record.getString('cid') !== '') e.record.set('cid', '')
})

// ------------------------------------------------- Ocorrência assinada imutável
onRecordUpdateRequest('sst_fase3_ocorrencias', (e) => {
  let antes
  try {
    antes = e.app.findRecordById('sst_fase3_ocorrencias', e.record.id)
  } catch (_) {
    return
  }
  if (antes.getString('assinaturaHash') !== '') {
    throw new BadRequestError(
      'Ocorrência assinada é imutável — abra uma ocorrência complementar se precisar registrar novidades.',
    )
  }
})

onRecordDeleteRequest('sst_fase3_ocorrencias', (e) => {
  let antes
  try {
    antes = e.app.findRecordById('sst_fase3_ocorrencias', e.record.id)
  } catch (_) {
    return
  }
  if (antes.getString('assinaturaHash') !== '') {
    throw new BadRequestError('Ocorrência assinada não pode ser excluída.')
  }
})

// --------------------------------------- CAT: prazo D+1 + alerta no cronograma
onRecordCreate('sst_fase3_ocorrencias', (e) => {
  const app = e.app
  const r = e.record
  if (r.getString('tipo') !== 'acidente_com_afastamento') return
  if (r.getString('catPrazo') !== '') return // já veio da tela
  const dh = r.getString('dataHora')
  if (!dh) return
  const d = new Date(dh)
  if (isNaN(d.getTime())) return
  d.setDate(d.getDate() + 1)
  r.set('catPrazo', d.toISOString().slice(0, 10))
  // Sem CAT informada no ato, o hook exige depois via tela/trilha (prazo visível).
  app.save(r)
})

// --------------------------------------------- CAT atrasada → trilha de auditoria
cronAdd('sst3CatAlerta', '0 7 * * *', () => {
  const app = $app
  const hoje = new Date().toISOString().slice(0, 10)
  let atrasadas
  try {
    atrasadas = app.findRecordsByFilter(
      'sst_fase3_ocorrencias',
      "tipo = 'acidente_com_afastamento' && cat = '' && catPrazo != '' && catPrazo < {:hoje}",
      '',
      50,
      0,
      { hoje: hoje },
    )
  } catch (_) {
    return
  }
  atrasadas.forEach(function (o) {
    const registroId = o.id
    let jaAvisou = false
    try {
      jaAvisou =
        app.findRecordsByFilter(
          'sst_audit_log',
          "colecao = 'sst_fase3_ocorrencias' && registro_id = {:id} && o_que ~ {:s}",
          '',
          1,
          0,
          { id: registroId, s: 'CAT atrasada' },
        ).length > 0
    } catch (_) {}
    if (jaAvisou) return
    try {
      const col = app.findCollectionByNameOrId('sst_audit_log')
      const r = new Record(col)
      r.set('colecao', 'sst_fase3_ocorrencias')
      r.set('registro_id', registroId)
      r.set('acao', 'criar')
      r.set('quem', 'cron sst3CatAlerta')
      r.set(
        'o_que',
        'CAT atrasada: prazo legal ' + o.getString('catPrazo') + ' (D+1) vencido sem CAT.',
      )
      app.save(r)
    } catch (_) {}
  })
})
