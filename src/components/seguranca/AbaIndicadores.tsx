/** AbaIndicadores — SST: indicadores reativos e proativos de acidentes/
 *  incidentes. Somente LEITURA (sem migração): ocorrências (sst_fase3_
 *  ocorrencias), efetivo diário (sst_efetivo_diario), atestados (dias
 *  perdidos), DDS, inspeções de canteiro e semáforo de aptidão.
 *  PRIVACIDADE: nenhuma informação clínica — só contagens e taxas.
 *  Sem CID, laudo ou nome de envolvido em acidente. */
import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import {
  listarColaboradoresSst,
  listarEntregas,
  listarDdsSst,
  listarEfetivo,
  statusAptidao,
  itensDe,
  dataBR,
} from '@/services/seguranca'
import { listarInspecoesCanteiro, itensInspecaoDe } from '@/services/seguranca2'
import { listarOcorrencias, listarAtestados, hojeISO, nomeObraDe } from '@/services/seguranca3'
import type { ColaboradorSst, EntregaEpi, DdsSst, EfetivoDiario } from '@/types/seguranca'
import type { InspecaoCanteiro } from '@/types/seguranca2'
import type { Ocorrencia, Atestado } from '@/types/seguranca3'
import {
  CartaoEquip,
  Carregando,
  Vazio,
  baixarCsv,
  numeroBR,
  AZUL_SST,
  VERMELHO_SST,
  VERDE_SST,
  AMBAR_SST,
} from './uiSst'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { ImpressaoIndicadores } from './ImpressaoIndicadores'

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const HH_FATOR = 1_000_000

/** id da obra de um registro (relação pode vir expandida ou como id cru). */
function idObra(r: { obra: unknown }): string {
  if (r.obra && typeof r.obra === 'object') return (r.obra as { id?: string }).id || ''
  return (r.obra as string) || ''
}

interface IndicadorProps {
  titulo: string
  valor: string
  formula: string
  destaque?: 'azul' | 'vermelho' | 'verde' | 'ambar' | 'neutro'
  validar?: boolean
}

function Indicador({ titulo, valor, formula, destaque = 'neutro', validar }: IndicadorProps) {
  const cor = {
    azul: { backgroundColor: AZUL_SST, color: '#fff' },
    vermelho: { backgroundColor: VERMELHO_SST, color: '#fff' },
    verde: { backgroundColor: VERDE_SST, color: '#fff' },
    ambar: { backgroundColor: AMBAR_SST, color: '#fff' },
    neutro: { backgroundColor: '#fff', color: '#0f172a' },
  }[destaque]
  return (
    <div className="rounded-xl border border-slate-200 p-3 shadow-sm" style={cor}>
      <p className="text-xs font-medium uppercase tracking-wide opacity-80">{titulo}</p>
      <p className="mt-1 text-2xl font-bold leading-tight">{valor}</p>
      <p className="mt-1 text-[11px] leading-snug opacity-80">{formula}</p>
      {validar && (
        <p className="mt-1 inline-block rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
          validar com responsável técnico
        </p>
      )}
    </div>
  )
}

/** Gráfico mensal simples (barras com div) — acidentes c/ e s/ afastamento. */
function BarrasMensais({
  dados,
}: {
  dados: { mes: string; comAfast: number; semAfast: number }[]
}) {
  const max = Math.max(1, ...dados.flatMap((d) => [d.comAfast, d.semAfast]))
  return (
    <div
      role="img"
      aria-label="Gráfico de barras: acidentes com e sem afastamento por mês"
      className="space-y-1.5"
    >
      <p className="text-[11px] text-slate-600">
        Legenda: barra vermelha = com afastamento · barra azul = sem afastamento · números no
        formato (c/ afast / s/ afast).
      </p>
      {dados.map((d) => (
        <div key={d.mes} className="flex items-center gap-2">
          <span className="w-8 shrink-0 text-xs text-slate-600">{d.mes}</span>
          <div className="flex-1 space-y-0.5">
            <div className="h-3 rounded bg-slate-100">
              <div
                className="h-3 rounded"
                style={{
                  width: `${(d.comAfast / max) * 100}%`,
                  backgroundColor: VERMELHO_SST,
                  minWidth: d.comAfast > 0 ? '6px' : 0,
                }}
              />
            </div>
            <div className="h-3 rounded bg-slate-100">
              <div
                className="h-3 rounded"
                style={{
                  width: `${(d.semAfast / max) * 100}%`,
                  backgroundColor: AZUL_SST,
                  minWidth: d.semAfast > 0 ? '6px' : 0,
                }}
              />
            </div>
          </div>
          <span className="w-14 shrink-0 text-right text-xs font-semibold text-slate-700">
            ({d.comAfast}/{d.semAfast})
          </span>
        </div>
      ))}
    </div>
  )
}

export default function AbaIndicadores() {
  const { nivel } = useAlcadas()
  const podeAssinarImpressao = podeGravar(nivel('Segurança'))
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [mes, setMes] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'))
  const [ano, setAno] = useState<string>(String(new Date().getFullYear()))
  const [obraId, setObraId] = useState<string>('todas')
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([])
  const [atestados, setAtestados] = useState<Atestado[]>([])
  const [efetivo, setEfetivo] = useState<EfetivoDiario[]>([])
  const [dds, setDds] = useState<DdsSst[]>([])
  const [inspecoes, setInspecoes] = useState<InspecaoCanteiro[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [entregas, setEntregas] = useState<EntregaEpi[]>([])

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [ob, oc, at, ef, dd, ins, cs, en] = await Promise.all([
          listarObras(),
          listarOcorrencias(),
          listarAtestados(),
          listarEfetivo(),
          listarDdsSst(),
          listarInspecoesCanteiro(),
          listarColaboradoresSst(),
          listarEntregas(),
        ])
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
        setOcorrencias(oc)
        setAtestados(at)
        setEfetivo(ef)
        setDds(dd)
        setInspecoes(ins)
        setColabs(cs)
        setEntregas(en)
      } catch (e) {
        toast({
          title: 'Erro ao carregar indicadores',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const anos = useMemo(() => {
    const atual = new Date().getFullYear()
    return Array.from({ length: 6 }, (_, i) => String(atual - i))
  }, [])

  /** Data ISO (AAAA-MM-DD…) cai no período filtrado? */
  const noPeriodo = useMemo(() => {
    const prefixo = mes === 'todos' ? ano : `${ano}-${mes}`
    return (iso?: string | null) => !!iso && iso.slice(0, prefixo.length) === prefixo
  }, [mes, ano])

  const naObra = useMemo(
    () => (r: { obra: unknown }) => obraId === 'todas' || idObra(r) === obraId,
    [obraId],
  )

  // ---------- REATIVOS ----------
  const contagens = useMemo(() => {
    const filtro = (o: Ocorrencia) => noPeriodo(o.dataHora) && naObra(o)
    const noMes = ocorrencias.filter(filtro)
    const porTipo = (t: string) => noMes.filter((o) => o.tipo === t).length
    // Dias perdidos — fonte primária: campo diasPerdidos da própria ocorrência
    // (investigação). Fallback: se NENHUMA ocorrência do período tiver o campo
    // preenchido, soma os atestados de afastamento iniciados no período (como
    // antes de o campo existir).
    const diasDasOcorrencias = noMes.reduce(
      (s, o) => s + (o.diasPerdidos == null ? 0 : o.diasPerdidos),
      0,
    )
    const algumaOcorrenciaTemDias = noMes.some((o) => o.diasPerdidos != null)
    const diasPerdidosAtestados = atestados
      .filter((a) => a.tipo === 'afastamento' && noPeriodo(a.inicio) && naObra(a))
      .reduce((s, a) => s + (a.diasPerdidos || 0), 0)
    const fonteDiasPerdidos: 'ocorrencias' | 'atestados' | 'nenhuma' = algumaOcorrenciaTemDias
      ? 'ocorrencias'
      : diasPerdidosAtestados > 0
        ? 'atestados'
        : 'nenhuma'
    const diasPerdidos = algumaOcorrenciaTemDias ? diasDasOcorrencias : diasPerdidosAtestados
    return {
      acidentesAfast: porTipo('acidente_com_afastamento'),
      acidentesSemAfast: porTipo('acidente_sem_afastamento'),
      incidentes: porTipo('incidente'),
      quaseAcidentes: porTipo('quase_acidente'),
      doencas: porTipo('doenca_ocupacional'),
      envolvidos: noMes.reduce(
        (s, o) =>
          s +
          (o.envolvidos || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean).length,
        0,
      ),
      diasPerdidos,
      fonteDiasPerdidos,
      total: noMes.length,
    }
  }, [ocorrencias, atestados, noPeriodo, naObra])

  // Homem-hora: efetivo diário — soma (próprio + terceiro) × horas por função
  const homemHora = useMemo(() => {
    return efetivo
      .filter((r) => noPeriodo(r.data) && naObra(r))
      .reduce((s, r) => {
        const hhDia = itensDe(r).reduce(
          (acc, i) => acc + ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8),
          0,
        )
        return s + hhDia
      }, 0)
  }, [efetivo, noPeriodo, naObra])

  const tf = homemHora > 0 ? (contagens.acidentesAfast * HH_FATOR) / homemHora : null
  const tg = homemHora > 0 ? (contagens.diasPerdidos * HH_FATOR) / homemHora : null

  // Dias sem acidente com afastamento — desde o ÚLTIMO acidente c/ afastamento
  // (ignora o filtro de mês/ano; respeita o filtro de obra).
  const diasSemAcidente = useMemo(() => {
    const ultimo = ocorrencias
      .filter((o) => o.tipo === 'acidente_com_afastamento' && naObra(o))
      .map((o) => o.dataHora.slice(0, 10))
      .sort()
      .pop()
    if (!ultimo) return null
    return Math.floor(
      (new Date(hojeISO() + 'T00:00:00').getTime() - new Date(ultimo + 'T00:00:00').getTime()) /
        86_400_000,
    )
  }, [ocorrencias, naObra])

  // ---------- PROATIVOS ----------
  const proativos = useMemo(() => {
    // % aptos (semáforo Fase 1)
    const ativos = colabs.filter((c) => c.situacao === 'Ativo')
    const entregasAtivas = entregas.filter((e) => e.status === 'Ativa')
    const aptos = ativos.filter((c) => statusAptidao(c, { entregasAtivas }).nivel === 'apto').length

    // % dias com DDS = dias distintos com DDS ÷ dias com efetivo apontado
    const diasDds = new Set(
      dds
        .filter((d) => !d.cancelado && noPeriodo(d.data) && naObra(d))
        .map((d) => d.data.slice(0, 10)),
    )
    const diasEfetivo = new Set(
      efetivo.filter((r) => noPeriodo(r.data) && naObra(r)).map((r) => r.data.slice(0, 10)),
    )
    const pctDds = diasEfetivo.size > 0 ? Math.round((diasDds.size / diasEfetivo.size) * 100) : 0

    // Inspeções de canteiro no período + não conformidades
    const inspPeriodo = inspecoes.filter((i) => noPeriodo(i.data) && naObra(i))
    const hoje = hojeISO()
    let ncAbertas = 0
    let ncVencidas = 0
    for (const i of inspPeriodo) {
      for (const it of itensInspecaoDe(i)) {
        if (it.conforme) continue
        if (!it.verificado_em) ncAbertas += 1
        if (it.prazo && it.prazo < hoje && !it.verificado_em) ncVencidas += 1
      }
    }
    return {
      pctAptos: ativos.length > 0 ? Math.round((aptos / ativos.length) * 100) : 0,
      totalAtivos: ativos.length,
      pctDds,
      diasDds: diasDds.size,
      diasEfetivo: diasEfetivo.size,
      inspecoes: inspPeriodo.length,
      ncAbertas,
      ncVencidas,
    }
  }, [colabs, entregas, dds, efetivo, inspecoes, noPeriodo, naObra])

  // Evolução mensal do ano (contexto do ano inteiro, respeitando a obra)
  const evolucao = useMemo(() => {
    return MESES.map((nome, i) => {
      const prefixo = `${ano}-${String(i + 1).padStart(2, '0')}`
      const doMes = ocorrencias.filter((o) => o.dataHora.slice(0, 7) === prefixo && naObra(o))
      return {
        mes: nome.slice(0, 3),
        comAfast: doMes.filter((o) => o.tipo === 'acidente_com_afastamento').length,
        semAfast: doMes.filter((o) => o.tipo === 'acidente_sem_afastamento').length,
      }
    })
  }, [ocorrencias, ano, naObra])

  // Tabela-resumo por obra — dias perdidos com a mesma regra de fonte
  // (prioriza ocorrências; só cai para atestados quando nenhuma ocorrência
  // daquele período/obra tem o campo preenchido).
  const porObra = useMemo(() => {
    const linhas = new Map<
      string,
      {
        nome: string
        cA: number
        sA: number
        inc: number
        qa: number
        doenca: number
        dias: number
        hh: number
        fonteDias: 'ocorrencias' | 'atestados' | 'nenhuma'
      }
    >()
    const linhaDe = (id: string): typeof linhas extends Map<string, infer V> ? V : never => {
      if (!linhas.has(id)) {
        const nome =
          obras.find((o) => o.id === id)?.nome ||
          nomeObraDe({ obra: ocorrencias.find((o) => idObra(o) === id)?.obra ?? null })
        linhas.set(id, {
          nome,
          cA: 0,
          sA: 0,
          inc: 0,
          qa: 0,
          doenca: 0,
          dias: 0,
          hh: 0,
          fonteDias: 'nenhuma',
        })
      }
      return linhas.get(id)!
    }
    for (const o of ocorrencias) {
      if (!noPeriodo(o.dataHora)) continue
      const l = linhaDe(idObra(o))
      if (o.tipo === 'acidente_com_afastamento') l.cA += 1
      else if (o.tipo === 'acidente_sem_afastamento') l.sA += 1
      else if (o.tipo === 'incidente') l.inc += 1
      else if (o.tipo === 'quase_acidente') l.qa += 1
      else if (o.tipo === 'doenca_ocupacional') l.doenca += 1
      if (o.diasPerdidos != null) l.dias += o.diasPerdidos
      if (o.diasPerdidos != null) l.fonteDias = 'ocorrencias'
    }
    for (const a of atestados) {
      if (a.tipo !== 'afastamento' || !noPeriodo(a.inicio)) continue
      const l = linhaDe(idObra(a))
      if (l.fonteDias === 'ocorrencias') continue // fonte primária já cobre esta obra
      l.dias += a.diasPerdidos || 0
      l.fonteDias = 'atestados'
    }
    for (const r of efetivo) {
      if (!noPeriodo(r.data)) continue
      linhaDe(idObra(r)).hh += itensDe(r).reduce(
        (acc, i) => acc + ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8),
        0,
      )
    }
    return Array.from(linhas.values())
      .filter((l) => l.cA || l.sA || l.inc || l.qa || l.doenca || l.dias || l.hh)
      .sort((a, b) => a.nome.localeCompare(b.nome))
  }, [ocorrencias, atestados, efetivo, obras, noPeriodo])

  function exportarCsv() {
    const cab = [
      'Obra',
      'Acidentes c/ afastamento',
      'Acidentes s/ afastamento',
      'Incidentes',
      'Quase-acidentes',
      'Doença ocupacional',
      'Dias perdidos',
      'Fonte dias perdidos',
      'Homem-hora',
      'TF',
      'TG',
    ]
    const fonteTxt = (f: string) =>
      f === 'ocorrencias' ? 'ocorrências' : f === 'atestados' ? 'atestados de afastamento' : ''
    const linhas = porObra.map((l) => {
      const tfL = l.hh > 0 ? ((l.cA * HH_FATOR) / l.hh).toFixed(2) : ''
      const tgL = l.hh > 0 ? ((l.dias * HH_FATOR) / l.hh).toFixed(2) : ''
      return [
        l.nome,
        l.cA,
        l.sA,
        l.inc,
        l.qa,
        l.doenca,
        l.dias,
        fonteTxt(l.fonteDias),
        l.hh.toFixed(1).replace('.', ','),
        tfL.replace('.', ','),
        tgL.replace('.', ','),
      ].join(';')
    })
    const total = porObra.reduce(
      (t, l) => ({
        cA: t.cA + l.cA,
        sA: t.sA + l.sA,
        inc: t.inc + l.inc,
        qa: t.qa + l.qa,
        doenca: t.doenca + l.doenca,
        dias: t.dias + l.dias,
        hh: t.hh + l.hh,
      }),
      { cA: 0, sA: 0, inc: 0, qa: 0, doenca: 0, dias: 0, hh: 0 },
    )
    const rodape = [
      'TOTAL',
      total.cA,
      total.sA,
      total.inc,
      total.qa,
      total.doenca,
      total.dias,
      fonteTxt(
        porObra.some((l) => l.fonteDias === 'ocorrencias')
          ? 'ocorrencias'
          : porObra.some((l) => l.fonteDias === 'atestados')
            ? 'atestados'
            : 'nenhuma',
      ),
      total.hh.toFixed(1).replace('.', ','),
      '',
      '',
    ].join(';')
    const titulo = `Indicadores SST — ${mes === 'todos' ? 'Ano ' + ano : MESES[Number(mes) - 1] + '/' + ano}`
    baixarCsv(
      `indicadores-sst-${ano}-${mes}.csv`,
      [titulo, cab.join(';'), ...linhas, rodape].join('\r\n') + '\r\n',
    )
  }

  if (carregando) return <Carregando />

  const rotuloPeriodo = mes === 'todos' ? `Ano ${ano}` : `${MESES[Number(mes) - 1]}/${ano}`

  // Dados da folha impressa (ImpressaoIndicadores) — mesmos números da tela.
  const reativosFolha = [
    { titulo: 'Acidentes c/ afastamento', valor: String(contagens.acidentesAfast) },
    { titulo: 'Acidentes s/ afastamento', valor: String(contagens.acidentesSemAfast) },
    { titulo: 'Incidentes', valor: String(contagens.incidentes) },
    { titulo: 'Quase-acidentes', valor: String(contagens.quaseAcidentes) },
    { titulo: 'Doença ocupacional', valor: String(contagens.doencas) },
    { titulo: 'Dias perdidos', valor: String(contagens.diasPerdidos) },
    { titulo: 'Homem-hora (h.h)', valor: numeroBR(homemHora, 0) },
    { titulo: 'Taxa de Frequência (TF)', valor: tf === null ? '—' : numeroBR(tf, 2) },
    { titulo: 'Taxa de Gravidade (TG)', valor: tg === null ? '—' : numeroBR(tg, 2) },
    {
      titulo: 'Dias sem acidente c/ afastamento',
      valor: diasSemAcidente === null ? 'sem registro' : `${diasSemAcidente} dias`,
    },
  ]
  const proativosFolha = [
    { titulo: 'Colaboradores aptos', valor: `${proativos.pctAptos}%` },
    { titulo: 'Dias com DDS realizado', valor: `${proativos.pctDds}%` },
    { titulo: 'Inspeções de canteiro realizadas', valor: String(proativos.inspecoes) },
    {
      titulo: 'Não conformidades de inspeção',
      valor: `${proativos.ncAbertas} abertas · ${proativos.ncVencidas} vencidas`,
    },
  ]
  const porObraFolha = porObra.map(({ nome, cA, sA, inc, qa, doenca, dias, hh }) => ({
    nome,
    cA,
    sA,
    inc,
    qa,
    doenca,
    dias,
    hh,
  }))

  return (
    <div className="space-y-4">
      {/* ---------------- Filtros ---------------- */}
      <CartaoEquip titulo="Filtros" className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="ind-mes" className="mb-1 block text-sm font-medium text-slate-700">
              Mês
            </label>
            <select
              id="ind-mes"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              <option value="todos">Ano completo</option>
              {MESES.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ind-ano" className="mb-1 block text-sm font-medium text-slate-700">
              Ano
            </label>
            <select
              id="ind-ano"
              value={ano}
              onChange={(e) => setAno(e.target.value)}
              className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              {anos.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ind-obra" className="mb-1 block text-sm font-medium text-slate-700">
              Obra
            </label>
            <select
              id="ind-obra"
              value={obraId}
              onChange={(e) => setObraId(e.target.value)}
              className="min-h-11 max-w-64 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              <option value="todas">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">Período analisado: {rotuloPeriodo}</p>
        </div>
      </CartaoEquip>

      {/* ---------------- Reativos ---------------- */}
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
        Indicadores reativos — acidentes e incidentes ({rotuloPeriodo})
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          titulo="Acidentes c/ afastamento"
          valor={String(contagens.acidentesAfast)}
          formula="Ocorrências do tipo 'acidente com afastamento' no período"
          destaque={contagens.acidentesAfast > 0 ? 'vermelho' : 'verde'}
        />
        <Indicador
          titulo="Acidentes s/ afastamento"
          valor={String(contagens.acidentesSemAfast)}
          formula="Ocorrências do tipo 'acidente sem afastamento' no período"
          destaque={contagens.acidentesSemAfast > 0 ? 'ambar' : 'verde'}
        />
        <Indicador
          titulo="Incidentes"
          valor={String(contagens.incidentes)}
          formula="Ocorrências do tipo 'incidente' no período"
        />
        <Indicador
          titulo="Quase-acidentes"
          valor={String(contagens.quaseAcidentes)}
          formula="Ocorrências do tipo 'quase-acidente' no período"
          destaque="azul"
        />
        <Indicador
          titulo="Doença ocupacional"
          valor={String(contagens.doencas)}
          formula="Ocorrências do tipo 'doença ocupacional' no período"
          validar
        />
        <Indicador
          titulo="Dias perdidos"
          valor={String(contagens.diasPerdidos)}
          formula={
            contagens.fonteDiasPerdidos === 'ocorrencias'
              ? 'Soma do campo diasPerdidos das ocorrências do período — fonte: ocorrências (investigação)'
              : contagens.fonteDiasPerdidos === 'atestados'
                ? 'Nenhuma ocorrência do período tem diasPerdidos — soma dos atestados de afastamento (sst_fase3_atestados) iniciados no período'
                : 'Sem dias perdidos apurados no período (nem em ocorrências, nem em atestados de afastamento)'
          }
          validar={contagens.fonteDiasPerdidos === 'atestados'}
        />
        {contagens.fonteDiasPerdidos === 'ocorrencias' && (
          <span className="sr-only">Fonte dos dias perdidos: ocorrências</span>
        )}
        <Indicador
          titulo="Homem-hora (h.h)"
          valor={numeroBR(homemHora, 0)}
          formula="Σ (próprio + terceiro) × horas/função do efetivo diário apontado no período"
        />
        <Indicador
          titulo="Envolvidos em ocorrências"
          valor={String(contagens.envolvidos)}
          formula="Contagem de envolvidos declarados — nomes NÃO exibidos (privacidade)"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          titulo="Taxa de Frequência (TF)"
          valor={tf === null ? '—' : numeroBR(tf, 2)}
          formula="TF = acidentes c/ afastamento × 1.000.000 ÷ homem-hora"
          destaque={
            contagens.acidentesAfast === 0 ? 'verde' : tf !== null && tf > 10 ? 'vermelho' : 'ambar'
          }
          validar={tf === null || homemHora === 0}
        />
        <Indicador
          titulo="Taxa de Gravidade (TG)"
          valor={tg === null ? '—' : numeroBR(tg, 2)}
          formula={
            contagens.fonteDiasPerdidos === 'ocorrencias'
              ? 'TG = dias perdidos (fonte: ocorrências) × 1.000.000 ÷ homem-hora'
              : 'TG = dias perdidos (atestados de afastamento) × 1.000.000 ÷ homem-hora'
          }
          destaque={
            contagens.diasPerdidos === 0 ? 'verde' : tg !== null && tg > 100 ? 'vermelho' : 'ambar'
          }
          validar={contagens.fonteDiasPerdidos !== 'ocorrencias'}
        />
        <Indicador
          titulo="Dias sem acidente c/ afastamento"
          valor={diasSemAcidente === null ? 'sem registro' : `${diasSemAcidente} dias`}
          formula={`Dias corridos desde o último acidente com afastamento${
            obraId === 'todas' ? ' (todas as obras)' : ' (obra selecionada)'
          } — ignora o filtro de mês; data do último: ${
            ocorrencias
              .filter((o) => o.tipo === 'acidente_com_afastamento' && naObra(o))
              .map((o) => dataBR(o.dataHora.slice(0, 10)))
              .sort()
              .pop() || '—'
          }`}
          destaque={diasSemAcidente === null ? 'neutro' : diasSemAcidente >= 30 ? 'verde' : 'ambar'}
        />
        <Indicador
          titulo="Ocorrências no período"
          valor={String(contagens.total)}
          formula="Total de registros da aba Ocorrências no período/obra filtrados"
        />
      </div>

      {/* ---------------- Evolução mensal ---------------- */}
      <CartaoEquip
        titulo={`Evolução mensal — acidentes em ${ano} (contexto do ano, filtro de obra aplicado)`}
      >
        <p className="mb-2 text-xs text-slate-600">
          Resumo: {contagens.acidentesAfast} acidente(s) com afastamento e{' '}
          {contagens.acidentesSemAfast} sem afastamento no período {rotuloPeriodo}.
        </p>
        <BarrasMensais dados={evolucao} />
      </CartaoEquip>

      {/* ---------------- Proativos ---------------- */}
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
        Indicadores proativos — prevenção
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          titulo="Colaboradores aptos"
          valor={`${proativos.pctAptos}%`}
          formula="Semáforo da Fase 1 (ASO + treinamento + OS + EPI) sobre colaboradores ativos"
          destaque={
            proativos.pctAptos >= 90 ? 'verde' : proativos.pctAptos >= 70 ? 'ambar' : 'vermelho'
          }
        />
        <Indicador
          titulo="Dias com DDS realizado"
          valor={`${proativos.pctDds}%`}
          formula={`Dias distintos com DDS ÷ dias com efetivo apontado no período (${proativos.diasDds}/${proativos.diasEfetivo})`}
          destaque={proativos.pctDds >= 80 ? 'verde' : 'ambar'}
        />
        <Indicador
          titulo="Inspeções de canteiro realizadas"
          valor={String(proativos.inspecoes)}
          formula="Inspeções registradas no período — não há programação/agenda no schema atual"
          validar
        />
        <Indicador
          titulo="Não conformidades de inspeção"
          valor={`${proativos.ncAbertas} abertas · ${proativos.ncVencidas} vencidas`}
          formula="Itens não conformes sem verificação de eficácia; vencidas = prazo ultrapassado"
          destaque={
            proativos.ncVencidas > 0 ? 'vermelho' : proativos.ncAbertas > 0 ? 'ambar' : 'verde'
          }
        />
      </div>

      {/* ---------------- Tabela por obra ---------------- */}
      <CartaoEquip
        titulo={`Resumo por obra — ${rotuloPeriodo}`}
        acao={
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportarCsv}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            >
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-md border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            >
              Imprimir indicadores
            </button>
          </span>
        }
      >
        {porObra.length === 0 ? (
          <Vazio>
            Nenhuma ocorrência, atestamento ou efetivo apontado no período/obra filtrados.
          </Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">
                Resumo de indicadores SST por obra no período filtrado
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Obra
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Acid. c/ afast
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Acid. s/ afast
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Incidentes
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Quase-acid.
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Dias perdidos
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold text-right">
                    Homem-hora
                  </th>
                </tr>
              </thead>
              <tbody>
                {porObra.map((l) => (
                  <tr key={l.nome} className="border-b border-slate-100">
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-800">
                      {l.nome}
                    </th>
                    <td
                      className={
                        'py-2 pr-3 text-right ' +
                        (l.cA > 0 ? 'font-bold text-red-700' : 'text-slate-700')
                      }
                    >
                      {l.cA}
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-700">{l.sA}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{l.inc}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{l.qa}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{l.dias}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{numeroBR(l.hh, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-500">
              TF e TG por obra constam no CSV exportado (colunas TF e TG).
            </p>
          </div>
        )}
      </CartaoEquip>

      <p className="text-[11px] text-slate-500">
        Privacidade: esta aba exibe apenas contagens e taxas — nenhum CID, laudo ou nome de
        envolvido em acidente é mostrado. Fórmulas marcadas como "validar com responsável técnico"
        dependem de parâmetros não confirmados (horas/dia do efetivo e fonte dos dias perdidos).
      </p>

      {/* Assinatura no ato da impressão (EFÊMERA — nada vai para o banco).
          Na tela: canvas para desenhar; na folha: imagem no rodapé, acima da
          linha de data/responsável. Fechar/reabrir a aba descarta o desenho. */}
      <section aria-label="Assinatura do relatório" className="print:hidden">
        <CartaoEquip titulo="Assinatura da impressão">
          <AssinaturaRascunho
            papel="Responsável pelos indicadores"
            podeAssinar={podeAssinarImpressao}
            avisoSemAlcada="Sem alçada de gravação em Segurança: você pode imprimir o relatório, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinaturaRascunho}
          />
        </CartaoEquip>
      </section>

      {/* Folha de impressão dos indicadores (id #impressao-indicadores-sst),
          com logo Planner e a assinatura desenhada no rodapé. */}
      <ImpressaoIndicadores
        periodo={rotuloPeriodo}
        obra={
          obraId === 'todas' ? 'Todas as obras' : obras.find((o) => o.id === obraId)?.nome || '—'
        }
        reativos={reativosFolha}
        proativos={proativosFolha}
        porObra={porObraFolha}
        assinatura={assinaturaRascunho}
        hoje={dataBR(hojeISO())}
      />
    </div>
  )
}
