// Migração 0019 — SEED do módulo QUALIDADE (padrão idempotente da 0016/0017):
// 1 obra de exemplo, 4 modelos de serviço com os itens exatos da diretriz,
// 3 FVS (uma Liberada, uma Bloqueada e a reinspeção dela) e 3 RNCs em etapas
// diferentes, com histórico e numeração RNC-2026-000X.
//
// Marcador para reversão limpa: criado_por = 'seed-0019'.
// NOTA: todo o corpo fica DENTRO do migrate — o runtime goja não aceita
// declarações fora dele.
migrate(
  (app) => {
    const MARCA = 'seed-0019'
    const HOJE = new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z'

    function existente(app, nome) {
      try {
        return app.findCollectionByNameOrId(nome)
      } catch (_) {
        return null
      }
    }

    // ---------- obra de exemplo ----------
    let obra = null
    try {
      obra = app.findFirstRecordByFilter('obras', "codigo = 'OBR-SEED'")
    } catch (_) {}
    if (!obra) {
      obra = new Record(app.findCollectionByNameOrId('obras'))
      obra.set('codigo', 'OBR-SEED')
      obra.set('nome', 'Obra Exemplo Qualidade (seed)')
      obra.set('municipio', 'Sete Lagoas')
      obra.set('regiao', 'Leste')
      // regiao aceita apenas: Norte | Sul | Leste | Oeste (select da coleção obras)
      obra.set('situacao', 'Em andamento')
      obra.set('avanco', 40)
      obra.set('custo', 1000000)
      obra.set('latitude', -19.465)
      obra.set('longitude', -44.246)
      obra.set('terceirizado', true)
      obra.set('created', HOJE)
      obra.set('updated', HOJE)
      app.save(obra)
      console.log('[0019] obra seed criada: ' + obra.id)
    }

    // ---------- modelos de serviço (itens exatos da diretriz) ----------
    function it(codigo, descricao, afericao, valorPadrao, tolerancia, critico) {
      return {
        codigo: codigo,
        descricao: descricao,
        afericao: afericao,
        valor_padrao: valorPadrao,
        tolerancia: tolerancia,
        critico: !!critico,
        resultado: '',
        valor_medido: '',
        observacao: '',
      }
    }

    function upsertModelo(nome, itens) {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter(
          'qual_modelos_servico',
          "nome = '" + nome.replace(/'/g, "\\'") + "'",
        )
      } catch (_) {}
      if (!rec) {
        rec = new Record(app.findCollectionByNameOrId('qual_modelos_servico'))
        rec.set('nome', nome)
      }
      rec.set('itens', itens)
      rec.set('ativo', true)
      app.save(rec)
      console.log('[0019] modelo de serviço: ' + nome + ' (' + itens.length + ' itens)')
    }

    upsertModelo('Meio-fio de concreto', [
      it(
        'MF-01',
        'Alinhamento',
        'Linha de nylon + trena em 3 m',
        'Eixo reto',
        '±5 mm em 3 m',
        true,
      ),
      it('MF-02', 'Nivelamento / cota de topo', 'Nível óptico', 'Cota de projeto', '±5 mm', true),
      it('MF-03', 'Rejuntamento', 'Inspeção visual', 'Juntas preenchidas', '—', false),
      it('MF-04', 'Altura de espelho', 'Trena', '15 cm', '±1 cm', false),
      it('MF-05', 'Peças sem trincas', 'Inspeção visual', 'Sem trincas/frestas', '—', false),
    ])

    upsertModelo('Passeio em concreto com corte de junta', [
      it('PJ-01', 'Espessura', 'Trena em furos de verificação', 'Especificado', '−0,5 cm', true),
      it('PJ-02', 'Caimento transversal', 'Nível + trena', '1% a 2%', '—', true),
      it(
        'PJ-03',
        'Juntas cortadas no prazo e alinhadas',
        'Inspeção visual + cronograma',
        'Corte no prazo',
        '—',
        true,
      ),
      it('PJ-04', 'Profundidade do corte', 'Sonda de corte', '1/4 a 1/3 da espessura', '—', false),
      it('PJ-05', 'Acabamento', 'Inspeção visual', 'Superfície uniforme', '—', false),
      it('PJ-06', 'Cura', 'Inspeção visual / registro', 'Cura executada', '—', false),
    ])

    upsertModelo('Pavimento intertravado', [
      it('PI-01', 'Camada de areia', 'Trena', '3 a 5 cm', '—', true),
      it('PI-02', 'Alinhamento das fiadas', 'Linha de nylon', 'Fiadas alinhadas', '—', false),
      it('PI-03', 'Juntas preenchidas', 'Inspeção visual', 'Juntas 100% preenchidas', '—', false),
      it('PI-04', 'Contenção lateral', 'Inspeção visual', 'Contenções íntegras', '—', true),
      it('PI-05', 'Compactação final', 'Placa vibratória + inspeção', 'Compactado', '—', true),
    ])

    upsertModelo('Rede de drenagem', [
      it('DR-01', 'Declividade', 'Nível óptico', 'Projeto', '—', true),
      it(
        'DR-02',
        'Berço / assentamento',
        'Inspeção visual + cota',
        'Berço conforme projeto',
        '—',
        true,
      ),
      it(
        'DR-03',
        'Rejuntamento estanque',
        'Teste de estanqueidade / visual',
        'Sem infiltração',
        '—',
        true,
      ),
      it('DR-04', 'Reaterro em camadas ≤ 20 cm', 'Cota por camada', 'Camadas ≤ 20 cm', '—', false),
      it(
        'DR-05',
        'Caixas e bocas de lobo no nível',
        'Nível óptico',
        'Nível do pavimento',
        '—',
        false,
      ),
    ])

    // ---------- FVS ----------
    const idObra = obra.id

    function criarFvs(dados, itens) {
      const rec = new Record(app.findCollectionByNameOrId('qual_fvs'))
      rec.set('obra', idObra)
      rec.set('contrato', dados.contrato || '')
      rec.set('medicao_num', dados.medicao_num || '')
      rec.set('engenheiro', dados.engenheiro || '')
      rec.set('empreiteiro', dados.empreiteiro || '')
      rec.set('servico', dados.servico)
      rec.set('frente', dados.frente || '')
      rec.set('trecho', dados.trecho || '')
      rec.set('estaca', dados.estaca || '')
      rec.set('data_inspecao', dados.data_inspecao || HOJE)
      rec.set('verificador', dados.verificador || 'Seed')
      rec.set('itens', itens)
      rec.set('status', dados.status)
      rec.set('observacoes', dados.observacoes || '')
      rec.set('acoes', dados.acoes || '')
      rec.set('concluida', !!dados.concluida)
      rec.set('criado_por', MARCA)
      app.save(rec)
      console.log('[0019] FVS seed: ' + dados.servico + ' → ' + rec.id)
      return rec
    }

    const MODELO_MEIO_FIO = app
      .findFirstRecordByFilter('qual_modelos_servico', "nome = 'Meio-fio de concreto'")
      .get('itens')
    const MODELO_PASSEIO = app
      .findFirstRecordByFilter(
        'qual_modelos_servico',
        "nome = 'Passeio em concreto com corte de junta'",
      )
      .get('itens')
    const MODELO_DRENO = app
      .findFirstRecordByFilter('qual_modelos_servico', "nome = 'Rede de drenagem'")
      .get('itens')

    function copiarItens(base, mut) {
      const arr = JSON.parse(JSON.stringify(base))
      if (mut) mut(arr)
      return arr
    }

    // FVS 1 — liberada (todos conformes)
    criarFvs(
      {
        contrato: 'CT-2026-001',
        medicao_num: '12',
        engenheiro: 'Eng. Seed',
        empreiteiro: 'Concreta Empreiteira',
        servico: 'Meio-fio de concreto',
        frente: 'Frente A',
        trecho: 'Rua das Flores',
        estaca: '10+00 a 10+50',
        status: 'Liberada',
        concluida: true,
        observacoes: 'Serviço executado conforme projeto.',
      },
      copiarItens(MODELO_MEIO_FIO, function (arr) {
        arr.forEach(function (i) {
          i.resultado = 'S'
          i.valor_medido = 'conforme'
        })
      }),
    )

    // FVS 2 — bloqueada (item crítico PJ-02 com resultado N)
    const fvsBloq = criarFvs(
      {
        contrato: 'CT-2026-002',
        medicao_num: '12',
        engenheiro: 'Eng. Seed',
        empreiteiro: 'Pavimenta Tudo',
        servico: 'Passeio em concreto com corte de junta',
        frente: 'Frente B',
        trecho: 'Av. Central',
        estaca: '20+00 a 20+80',
        status: 'Bloqueada',
        concluida: true,
        observacoes: 'Caimento insuficiente entre estacas 20+20 e 20+40.',
        acoes: 'Contenção: trecho isolado com sinalização.',
      },
      copiarItens(MODELO_PASSEIO, function (arr) {
        arr.forEach(function (i) {
          i.resultado = 'S'
        })
        arr[1].resultado = 'N'
        arr[1].valor_medido = '0,8%'
        arr[1].observacao = 'Caimento abaixo do mínimo em 20+20 a 20+40.'
      }),
    )

    // FVS 3 — reinspeção da bloqueada (itens copiados, resultados zerados)
    criarFvs(
      {
        contrato: 'CT-2026-002',
        medicao_num: '12',
        engenheiro: 'Eng. Seed',
        empreiteiro: 'Pavimenta Tudo',
        servico: 'Passeio em concreto com corte de junta',
        frente: 'Frente B',
        trecho: 'Av. Central',
        estaca: '20+00 a 20+80',
        status: 'Em preenchimento',
        observacoes: 'Reinspeção após correção do caimento.',
      },
      copiarItens(MODELO_PASSEIO), // resultados zerados
    )
    // liga a reinspeção à original
    const fvsReinsp = app.findFirstRecordByFilter(
      'qual_fvs',
      "status = 'Em preenchimento' && empreiteiro = 'Pavimenta Tudo' && servico = 'Passeio em concreto com corte de junta'",
    )
    fvsReinsp.set('fvs_original', fvsBloq.id)
    app.save(fvsReinsp)
    console.log('[0019] reinspeção ligada à FVS original: ' + fvsReinsp.id)

    // ---------- RNCs ----------
    function criarRnc(dados) {
      const rec = new Record(app.findCollectionByNameOrId('qual_rnc'))
      rec.set('numero', dados.numero)
      rec.set('obra', idObra)
      rec.set('fvs', dados.fvs || '')
      rec.set('item_codigo', dados.item_codigo || '')
      rec.set('requisito', dados.requisito || '')
      rec.set('local', dados.local || '')
      rec.set('empreiteiro', dados.empreiteiro || '')
      rec.set('servico', dados.servico || '')
      rec.set('descricao', dados.descricao)
      rec.set('criticidade', dados.criticidade)
      rec.set('prazo', dados.prazo || '')
      rec.set('prazo_dias', dados.prazo_dias || 0)
      rec.set('reincidente', !!dados.reincidente)
      rec.set('status', dados.status)
      rec.set('objeto', dados.objeto || 'Serviço')
      rec.set('origem', dados.origem || 'Inspeção interna (FVS)')
      rec.set('tipo_acao', dados.tipo_acao || 'Corretiva')
      rec.set('sistema', dados.sistema || 'Outro')
      rec.set('origem_falha', dados.origem_falha || 'Execução')
      rec.set('anomalia', dados.anomalia || 'Endógena')
      rec.set('gut_g', dados.gut_g || 0)
      rec.set('gut_u', dados.gut_u || 0)
      rec.set('gut_t', dados.gut_t || 0)
      rec.set('contencao_acao', dados.contencao_acao || '')
      rec.set('contencao_resp', dados.contencao_resp || '')
      rec.set('contencao_prazo', dados.contencao_prazo || '')
      rec.set('contencao_aprovada', !!dados.contencao_aprovada)
      rec.set('contencao_descricao', dados.contencao_descricao || '')
      rec.set('causas_6m', dados.causas_6m || null)
      rec.set('cinco_porques', dados.cinco_porques || '')
      rec.set('plano', dados.plano || null)
      rec.set('eficacia_metodo', dados.eficacia_metodo || '')
      rec.set('eficacia_resp', dados.eficacia_resp || '')
      rec.set('eficacia_data', dados.eficacia_data || '')
      rec.set('eficacia_resultado', dados.eficacia_resultado || '')
      rec.set('eficacia_evidencias', dados.eficacia_evidencias || '')
      rec.set('ciencia', dados.ciencia || null)
      rec.set('visto_rt', !!dados.visto_rt)
      rec.set('visto_gerente', !!dados.visto_gerente)
      rec.set('visto_diretoria', !!dados.visto_diretoria)
      rec.set('aberta_em', dados.aberta_em || HOJE)
      rec.set('encerrada_em', dados.encerrada_em || '')
      rec.set('criado_por', MARCA)
      app.save(rec)
      console.log('[0019] RNC seed: ' + dados.numero + ' → ' + rec.id)
      return rec
    }

    function diasAtras(n) {
      const d = new Date(Date.now() - n * 86400000)
      return d.toISOString().slice(0, 19) + 'Z'
    }
    function diasFrente(n) {
      const d = new Date(Date.now() + n * 86400000)
      return d.toISOString().slice(0, 19) + 'Z'
    }

    // RNC 1 — Aberta, vencida, gerada a partir da FVS bloqueada (crítica)
    const rnc1 = criarRnc({
      numero: 'RNC-2026-0001',
      fvs: fvsBloq.id,
      item_codigo: 'PJ-02',
      requisito: 'Caimento transversal 1% a 2%',
      local: 'Av. Central, frente B, estacas 20+00 a 20+80',
      empreiteiro: 'Pavimenta Tudo',
      servico: 'Passeio em concreto com corte de junta',
      descricao:
        'Caimento transversal abaixo do mínimo de 1% entre as estacas 20+20 e 20+40 (medido 0,8%), gerando risco de empoçamento.',
      criticidade: 'Crítico',
      prazo: diasAtras(2),
      prazo_dias: 5,
      status: 'Aberta',
      gut_g: 5,
      gut_u: 3,
      gut_t: 4,
      aberta_em: diasAtras(7),
    })

    // RNC 2 — Em tratamento, prazo corrente
    criarRnc({
      numero: 'RNC-2026-0002',
      empreiteiro: 'Concreta Empreiteira',
      servico: 'Meio-fio de concreto',
      local: 'Rua das Flores, frente A',
      descricao:
        'Linha de meio-fio com desvio de alinhamento superior à tolerância em trecho isolado.',
      criticidade: 'Médio',
      prazo: diasFrente(6),
      prazo_dias: 15,
      status: 'Em tratamento',
      gut_g: 3,
      gut_u: 2,
      gut_t: 3,
      contencao_acao: 'Interdição do trecho',
      contencao_resp: 'Encarregado Seed',
      contencao_prazo: diasAtras(1),
      contencao_aprovada: true,
      contencao_descricao:
        'Remoção e reexecução do trecho desviado conforme alinhamento de projeto.',
      aberta_em: diasAtras(4),
    })

    // RNC 3 — Aguardando eficácia, plano concluído
    criarRnc({
      numero: 'RNC-2026-0003',
      empreiteiro: 'Pavimenta Tudo',
      servico: 'Rede de drenagem',
      local: 'Av. Central, galeria GL-03',
      descricao:
        'Rejuntamento de tubo de drenagem com passagem de água na junta durante ensaio visual.',
      criticidade: 'Crítico',
      prazo: diasFrente(3),
      prazo_dias: 5,
      status: 'Aguardando eficácia',
      gut_g: 4,
      gut_u: 4,
      gut_t: 3,
      contencao_acao: 'Isolamento da galeria',
      contencao_resp: 'Encarregado Seed',
      contencao_prazo: diasAtras(3),
      contencao_aprovada: true,
      contencao_descricao:
        'Rejuntamento refeito com argamassa especificada e teste de estanqueidade.',
      causas_6m: [
        {
          m: 'Método',
          resposta: 'Sim',
          desvios: 'Rejuntamento executado sem molhamento prévio da junta.',
        },
        { m: 'Material', resposta: 'Não', desvios: '' },
        {
          m: 'Mão de obra',
          resposta: 'Sim',
          desvios: 'Equipe sem treinamento específico no procedimento.',
        },
        { m: 'Máquina', resposta: 'Não', desvios: '' },
        { m: 'Medição', resposta: 'Não', desvios: '' },
        { m: 'Meio ambiente', resposta: 'Não', desvios: '' },
      ],
      cinco_porques:
        '1. A água passou na junta. 2. Rejuntamento mal executado. 3. Procedimento não seguido. 4. Equipe sem treinamento. 5. Treinamento não previsto no planejamento.',
      plano: [
        {
          oque: 'Refazer rejuntamento conforme especificação',
          porque: 'Eliminar passagem de água',
          quem: 'Encarregado Seed',
          quando: diasAtras(2),
          onde: 'GL-03',
          como: 'Rejunte com argamassa especificada',
          quanto: 800,
          status: 'Concluída',
        },
        {
          oque: 'Treinar equipe em rejuntamento',
          porque: 'Causa raiz — método',
          quem: 'Residente Seed',
          quando: diasFrente(2),
          onde: 'Canteiro',
          como: 'DDS técnico + prática',
          quanto: 0,
          status: 'Em andamento',
        },
      ],
      eficacia_metodo: 'Reinspeção',
      eficacia_resp: 'Eng. Seed',
      eficacia_data: diasFrente(3),
      aberta_em: diasAtras(10),
    })

    // RNC 4 — Encerrada (histórico de tempo de encerramento)
    const rnc4 = criarRnc({
      numero: 'RNC-2026-0004',
      empreiteiro: 'Concreta Empreiteira',
      servico: 'Passeio em concreto com corte de junta',
      local: 'Rua das Flores, frente A',
      descricao: 'Profundidade de corte de junta abaixo do mínimo especificado em trecho piloto.',
      criticidade: 'Mínimo',
      prazo: diasAtras(20),
      prazo_dias: 30,
      status: 'Encerrada',
      gut_g: 2,
      gut_u: 2,
      gut_t: 2,
      contencao_acao: 'Recorte complementar',
      contencao_resp: 'Encarregado Seed',
      contencao_aprovada: true,
      contencao_descricao: 'Recorte complementar nas juntas deficientes.',
      causas_6m: [
        { m: 'Método', resposta: 'Não', desvios: '' },
        { m: 'Material', resposta: 'Não', desvios: '' },
        {
          m: 'Mão de obra',
          resposta: 'Sim',
          desvios: 'Operador da cortadeira sem gabarito de profundidade.',
        },
        {
          m: 'Máquina',
          resposta: 'Sim',
          desvios: 'Cortadeira sem régua de profundidade calibrada.',
        },
        { m: 'Medição', resposta: 'Não', desvios: '' },
        { m: 'Meio ambiente', resposta: 'Não', desvios: '' },
      ],
      plano: [
        {
          oque: 'Recortar juntas deficientes',
          porque: 'Atender profundidade mínima',
          quem: 'Encarregado Seed',
          quando: diasAtras(24),
          onde: 'Rua das Flores',
          como: 'Cortadeira com gabarito',
          quanto: 300,
          status: 'Concluída',
        },
      ],
      eficacia_metodo: 'Documental',
      eficacia_resp: 'Eng. Seed',
      eficacia_data: diasAtras(18),
      eficacia_resultado: 'Eficaz',
      eficacia_evidencias: 'Relatório de medição de profundidade das juntas.',
      visto_rt: true,
      aberta_em: diasAtras(25),
      encerrada_em: diasAtras(18),
    })

    // RNCs geradas pela FVS bloqueada
    fvsBloq.set('rncs', [rnc1.id])
    app.save(fvsBloq)

    // ---------- histórico ----------
    function hist(alvoTipo, alvoId, usuario, detalhe) {
      const rec = new Record(app.findCollectionByNameOrId('qual_historico'))
      rec.set('alvo_tipo', alvoTipo)
      rec.set('alvo_id', alvoId)
      rec.set('usuario', usuario)
      rec.set('detalhe', detalhe)
      rec.set('created', diasAtras(5))
      app.save(rec)
    }

    hist('FVS', fvsBloq.id, 'Eng. Seed', 'FVS criada (seed).')
    hist(
      'FVS',
      fvsBloq.id,
      'Eng. Seed',
      'Item PJ-02 respondido "Não" — FVS BLOQUEADA. RNC-2026-0001 gerada automaticamente.',
    )
    hist('RNC', rnc1.id, 'Eng. Seed', 'RNC gerada automaticamente pela FVS (item crítico PJ-02).')
    hist('RNC', rnc4.id, 'Eng. Seed', 'RNC encerrada com eficácia "Eficaz" (Documental).')

    console.log('[0019] seed qualidade concluído.')
  },
  (app) => {
    // descida — remove registros marcados e coleções
    try {
      const recs = app.findRecordsByFilter('obras', "codigo = 'OBR-SEED'")
      for (const r of recs) app.delete(r)
    } catch (_) {}
    try {
      const recs = app.findRecordsByFilter('qual_fvs', "criado_por = 'seed-0019'")
      for (const r of recs) app.delete(r)
    } catch (_) {}
    try {
      const recs = app.findRecordsByFilter('qual_rnc', "criado_por = 'seed-0019'")
      for (const r of recs) app.delete(r)
    } catch (_) {}
    try {
      const recs = app.findRecordsByFilter('qual_historico', "usuario = 'Eng. Seed'")
      for (const r of recs) app.delete(r)
    } catch (_) {}
    try {
      const recs = app.findRecordsByFilter('qual_modelos_servico', '')
      for (const r of recs) app.delete(r)
    } catch (_) {}
    try {
      const recs = app.findRecordsByFilter('qual_rtnc_emissoes', '')
      for (const r of recs) app.delete(r)
    } catch (_) {}
  },
)
