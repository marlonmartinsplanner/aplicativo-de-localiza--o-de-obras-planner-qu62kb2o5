// Migração 0010 — Corrige as coordenadas de 15 obras que estavam plotadas no
// município errado.
//
// Diagnóstico: ao cruzar cada coordenada com o município declarado (geocodificação
// reversa + conferência na lista "Obras Planner" do Google Maps do usuário),
// 15 das 41 obras caíam em município diferente do declarado. A causa foi a
// importação original: várias obras receberam a coordenada de OUTRO ponto da
// lista (ex.: as 5 obras de Morada Nova de Minas receberam o ponto de
// Cordisburgo; OBR-018 recebeu a Mineração Paraopeba, em Sete Lagoas).
//
// Fontes da coordenada nova, por grau de confiança:
//   [A] endereço/estabelecimento confirmado no Google Geocoding (ROOFTOP)
//   [B] ponto da lista "Obras Planner" do usuário que corresponde à obra
//   [C] centroide do município do Google — usado só em registro de preço /
//       serviço sem endereço fixo; é aproximação, não endereço da obra
//
// `regiao` é recalculada pela MESMA regra da migração 0008 (quadrante dominante
// em torno do centro de Sete Lagoas -19.4658,-44.2467) para as obras alteradas,
// senão a obra mudaria de lugar no mapa mas continuaria na região antiga.
//
// Idempotente: só grava quando a coordenada gravada difere da nova.
// Reversível: o down devolve as coordenadas anteriores.

migrate(
  (app) => {
    const CENTRO_LAT = -19.4658
    const CENTRO_LNG = -44.2467

    function regiaoPorQuadrante(lat, lng) {
      const dLat = lat - CENTRO_LAT
      const dLng = lng - CENTRO_LNG
      if (Math.abs(dLat) >= Math.abs(dLng)) return dLat >= 0 ? 'Norte' : 'Sul'
      return dLng >= 0 ? 'Leste' : 'Oeste'
    }

    // codigo | lat nova | lng nova | grau | anterior lat | anterior lng
    const CORRECOES = [
      // [A] PSF Maria Filomena da Costa — R. Brasília, 849, São José da Lapa
      ['OBR-011', -19.709617, -43.976807, 'A', -19.44234, -43.70347],
      // [A] UBS Champs Elysees — R. das Mangabeiras, Paraopeba
      ['OBR-016', -19.270417, -44.392212, 'A', -19.52211, -43.74864],
      // [A] E.M. Prof. Antônio Ribeiro — Morada Nova de Minas (quadra/vestiário)
      ['OBR-028', -18.856782, -45.314958, 'A', -18.95108, -44.12587],
      // [A] E.M. Dona Maria do Carmo — R. Inácia Maria do Rosário, 456
      ['OBR-029', -18.603717, -45.356669, 'A', -18.95232, -44.12576],
      // [A] LOTE 2 Vau das Flores — R. Vau das Flôres, Morada Nova de Minas
      ['OBR-030', -18.603364, -45.348855, 'A', -18.95108, -44.12587],
      // [A] Ampliação na E.M. Prof. Antônio Ribeiro (mesma escola do OBR-028)
      ['OBR-032', -18.856782, -45.314958, 'A', -18.95108, -44.12587],
      // [A] Av. Dom Orione - Capão Grosso, Jaboticatubas
      ['OBR-039', -19.441801, -43.701904, 'A', -19.35085, -43.82469],
      // [B] Batalhão de Polícia Militar de Paraopeba (ponto da lista do usuário)
      ['OBR-018', -19.277366, -44.395673, 'B', -19.48819, -44.24968],
      // [B] Ponte sobre o Córrego do Cedro — Caetanópolis (ponto da lista)
      ['OBR-019', -19.291532, -44.415772, 'B', -19.27654, -44.41189],
      // [C] Registro de preço — centroide de Capim Branco
      ['OBR-010', -19.547969, -44.128515, 'C', -19.48495, -44.39562],
      // [C] Registro de preço de sinalização — centroide de Papagaios
      ['OBR-022', -19.449435, -44.748177, 'C', -19.23278, -44.02988],
      // [C] CEMEI Tia Otília — centroide da sede de Morada Nova de Minas
      ['OBR-031', -18.606021, -45.35729, 'C', -18.95232, -44.12576],
      // [C] Campo Helvécio Machado — centroide de Jaboticatubas
      ['OBR-038', -19.522096, -43.745428, 'C', -19.25087, -43.88303],
      // [C] Serviço de pavimentação — centroide de Santana do Riacho
      ['OBR-040', -19.169066, -43.715227, 'C', -19.24727, -44.03044],
      // [C] Registro de preço de serralheria — centroide de Brumadinho
      ['OBR-041', -20.144404, -44.201578, 'C', -19.66416, -43.97511],
    ]

    let alteradas = 0
    const naoEncontradas = []

    for (const [codigo, lat, lng, grau, latAnt, lngAnt] of CORRECOES) {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter('obras', "codigo = '" + codigo + "'")
      } catch (_) {}

      if (!rec) {
        naoEncontradas.push(codigo)
        continue
      }

      const latAtual = rec.getFloat('latitude')
      const lngAtual = rec.getFloat('longitude')

      // Idempotência: já corrigido (ou já está na coordenada nova) → não mexe.
      if (Math.abs(latAtual - lat) < 1e-6 && Math.abs(lngAtual - lng) < 1e-6) {
        continue
      }

      rec.set('latitude', lat)
      rec.set('longitude', lng)
      rec.set('regiao', regiaoPorQuadrante(lat, lng))
      app.save(rec)
      alteradas++
      console.log(
        '[0010] ' +
          codigo +
          ' [' +
          grau +
          '] ' +
          latAtual.toFixed(5) +
          ',' +
          lngAtual.toFixed(5) +
          ' -> ' +
          lat.toFixed(5) +
          ',' +
          lng.toFixed(5),
      )
    }

    console.log(
      '[0010_corrige_coordenadas] corrigidas: ' +
        alteradas +
        ' de ' +
        CORRECOES.length +
        ' | não encontradas: ' +
        (naoEncontradas.length ? naoEncontradas.join(',') : 'nenhuma'),
    )
  },
  (app) => {
    const CENTRO_LAT = -19.4658
    const CENTRO_LNG = -44.2467

    function regiaoPorQuadrante(lat, lng) {
      const dLat = lat - CENTRO_LAT
      const dLng = lng - CENTRO_LNG
      if (Math.abs(dLat) >= Math.abs(dLng)) return dLat >= 0 ? 'Norte' : 'Sul'
      return dLng >= 0 ? 'Leste' : 'Oeste'
    }

    const ANTERIORES = [
      ['OBR-011', -19.44234, -43.70347],
      ['OBR-016', -19.52211, -43.74864],
      ['OBR-028', -18.95108, -44.12587],
      ['OBR-029', -18.95232, -44.12576],
      ['OBR-030', -18.95108, -44.12587],
      ['OBR-032', -18.95108, -44.12587],
      ['OBR-039', -19.35085, -43.82469],
      ['OBR-018', -19.48819, -44.24968],
      ['OBR-019', -19.27654, -44.41189],
      ['OBR-010', -19.48495, -44.39562],
      ['OBR-022', -19.23278, -44.02988],
      ['OBR-031', -18.95232, -44.12576],
      ['OBR-038', -19.25087, -43.88303],
      ['OBR-040', -19.24727, -44.03044],
      ['OBR-041', -19.66416, -43.97511],
    ]

    for (const [codigo, lat, lng] of ANTERIORES) {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter('obras', "codigo = '" + codigo + "'")
      } catch (_) {}
      if (!rec) continue
      rec.set('latitude', lat)
      rec.set('longitude', lng)
      rec.set('regiao', regiaoPorQuadrante(lat, lng))
      app.save(rec)
    }
    console.log('[0010_corrige_coordenadas] down: coordenadas anteriores restauradas.')
  },
)
