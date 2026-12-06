import { useEffect, useMemo, useState } from 'react'
import { CartaoEquip, Vazio, dataBR, Rotulo } from '@/components/equipamentos/uiEquip'
import { FaixaQual, AZUL_QUAL, VERMELHO_NC } from '@/components/qualidade/uiQual'
import {
  listarFvs,
  listarRnc,
  pctLiberadasPrimeira,
  tempoMedioEncerramento,
  pareto6M,
  dataBR as dataBRQual,
} from '@/services/qualidade'
import { rncVencida, rncCriticaPainel, gutTotal } from '@/utils/regrasQualidade'
import type { Fvs, Rnc } from '@/types/qualidade'

interface IndicadorProps {
  titulo: string
  valor: string
  destaque?: 'azul' | 'vermelho' | 'verde' | 'neutro'
  ajuda?: string
}

function Indicador({ titulo, valor, destaque = 'neutro', ajuda }: IndicadorProps) {
  const cor = {
    azul: { backgroundColor: AZUL_QUAL, color: '#fff' },
    vermelho: { backgroundColor: VERMELHO_NC, color: '#fff' },
    verde: { backgroundColor: '#15803d', color: '#fff' },
    neutro: { backgroundColor: '#fff', color: '#0f172a' },
  }[destaque]
  return (
    <div className="rounded-xl border border-slate-200 p-4 shadow-sm" style={cor}>
      <p className="text-xs font-medium uppercase tracking-wide opacity-80">{titulo}</p>
      <p
        className="mt-1 text-2xl font-bold leading-tight"
        style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
      >
        {valor}
      </p>
      {ajuda && <p className="mt-0.5 text-[11px] opacity-75">{ajuda}</p>}
    </div>
  )
}

/** Gráfico de barras simples em CSS (sem dependência externa). */
function Barras({
  dados,
  cor = AZUL_QUAL,
}: {
  dados: { m: string; total: number }[]
  cor?: string
}) {
  const max = Math.max(1, ...dados.map((d) => d.total))
  return (
    <div className="space-y-1.5" role="img" aria-label="Gráfico de barras">
      {dados.map((d) => (
        <div key={d.m} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-xs text-slate-600">{d.m}</span>
          <div className="h-5 flex-1 rounded bg-slate-100">
            <div
              className="h-5 rounded transition-all"
              style={{
                width: `${(d.total / max) * 100}%`,
                backgroundColor: cor,
                minWidth: d.total > 0 ? '6px' : 0,
              }}
            />
          </div>
          <span className="w-6 text-right text-xs font-semibold text-slate-700">{d.total}</span>
        </div>
      ))}
    </div>
  )
}

export default function AbaPainelQual({ aoAbrirRnc }: { aoAbrirRnc: (id: string) => void }) {
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [obraFiltro, setObraFiltro] = useState('')
  const [fichas, setFichas] = useState<Fvs[]>([])
  const [rncs, setRncs] = useState<Rnc[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let vivo = true
    Promise.all([listarFvs(), listarRnc()])
      .then(([fs, rs]) => {
        if (!vivo) return
        setFichas(fs)
        setRncs(rs)
        const ids = new Map<string, string>()
        for (const f of fs) if (f.obra) ids.set(f.obra, (f as any).obra_expanded?.nome || f.obra)
        for (const r of rs)
          if (r.obra) ids.set(r.obra, (r as any).obra_expanded?.nome || ids.get(r.obra) || r.obra)
        setObras(Array.from(ids, ([id, nome]) => ({ id, nome })))
      })
      .finally(() => vivo && setCarregando(false))
    return () => {
      vivo = false
    }
  }, [])

  const fichasF = useMemo(
    () => (obraFiltro ? fichas.filter((f) => f.obra === obraFiltro) : fichas),
    [fichas, obraFiltro],
  )
  const rncsF = useMemo(
    () => (obraFiltro ? rncs.filter((r) => r.obra === obraFiltro) : rncs),
    [rncs, obraFiltro],
  )

  const pct1 = pctLiberadasPrimeira(fichasF)
  const abertas = rncsF.filter((r) => r.status !== 'Encerrada')
  const vencidas = abertas.filter(rncVencida)
  const tme = tempoMedioEncerramento(rncsF)
  const eficazes = rncsF.filter((r) => r.eficacia_resultado === 'Eficaz')
  const pctEfic =
    rncsF.length > 0 && eficazes.length > 0
      ? Math.round((eficazes.length / rncsF.filter((r) => r.eficacia_resultado).length) * 100)
      : 0
  const reincidentes = rncsF.filter((r) => r.reincidente)
  const porCriticidade = ['Crítico', 'Médio', 'Mínimo'].map((c) => ({
    m: c,
    total: abertas.filter((r) => r.criticidade === c).length,
  }))
  const pareto = pareto6M(rncsF)
  const proximas = abertas
    .filter(rncCriticaPainel)
    .sort((a, b) => gutTotal(b.gut_g, b.gut_u, b.gut_t) - gutTotal(a.gut_g, a.gut_u, a.gut_t))

  if (carregando)
    return (
      <CartaoEquip>
        <p className="py-6 text-center text-sm text-slate-500">Carregando painel…</p>
      </CartaoEquip>
    )

  return (
    <div className="space-y-4">
      <CartaoEquip>
        <Rotulo htmlFor="filtro-obra-painel">Filtrar por obra</Rotulo>
        <select
          id="filtro-obra-painel"
          className="min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
          value={obraFiltro}
          onChange={(e) => setObraFiltro(e.target.value)}
        >
          <option value="">Todas as obras</option>
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
        </select>
      </CartaoEquip>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Indicador
          titulo="FVS liberadas na 1ª inspeção"
          valor={`${pct1.pct}%`}
          destaque="azul"
          ajuda={`${pct1.liberadas} de ${pct1.originais} fichas originais`}
        />
        <Indicador titulo="RNCs abertas" valor={String(abertas.length)} destaque="neutro" />
        <Indicador
          titulo="RNCs com prazo vencido"
          valor={String(vencidas.length)}
          destaque={vencidas.length > 0 ? 'vermelho' : 'neutro'}
        />
        <Indicador titulo="Tempo médio de encerramento" valor={`${tme} dias`} destaque="neutro" />
        <Indicador
          titulo="Ações eficazes"
          valor={rncsF.some((r) => r.eficacia_resultado) ? `${pctEfic}%` : '—'}
          destaque="verde"
        />
        <Indicador
          titulo="RNCs reincidentes"
          valor={String(reincidentes.length)}
          destaque={reincidentes.length > 0 ? 'vermelho' : 'neutro'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CartaoEquip>
          <FaixaQual>
            <h3 className="text-sm font-bold uppercase tracking-wide">
              RNCs abertas por criticidade
            </h3>
          </FaixaQual>
          <div className="pt-3">
            <Barras dados={porCriticidade} />
          </div>
        </CartaoEquip>
        <CartaoEquip>
          <FaixaQual>
            <h3 className="text-sm font-bold uppercase tracking-wide">
              Pareto das causas raiz (6M)
            </h3>
          </FaixaQual>
          <div className="pt-3">
            <Barras dados={pareto} cor={VERMELHO_NC} />
          </div>
        </CartaoEquip>
      </div>

      <CartaoEquip>
        <FaixaQual>
          <h3 className="text-sm font-bold uppercase tracking-wide">
            Vencidas ou vencendo nos próximos 3 dias
          </h3>
        </FaixaQual>
        {proximas.length === 0 ? (
          <Vazio>Nenhuma RNC vencida ou próxima do prazo.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100">
            {proximas.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {r.numero} — {r.servico || r.descricao.slice(0, 50)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Prazo: {dataBR(r.prazo)} · GUT {gutTotal(r.gut_g, r.gut_u, r.gut_t)} ·{' '}
                    {r.criticidade}
                    {rncVencida(r) && (
                      <span className="ml-2 font-bold" style={{ color: VERMELHO_NC }}>
                        VENCIDA
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => aoAbrirRnc(r.id)}
                  className="rounded-md border px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  style={{ backgroundColor: AZUL_QUAL }}
                >
                  Abrir RNC
                </button>
              </li>
            ))}
          </ul>
        )}
      </CartaoEquip>

      <p className="text-center text-xs text-slate-400">
        Datas em formato brasileiro — gerado em {dataBRQual(new Date().toISOString())}
      </p>
    </div>
  )
}
