// Gráfico de custos por obra — sub-aba "Resumo de custos" do módulo
// Equipamentos. Somente leitura: recebe as MESMAS linhas já filtradas da
// tabela (LinhaCustoAtivo) e agrega o custo total (OS + planos, a métrica
// da coluna "Custo total (R$)") por obra. Não recalcula nada do banco e não
// altera a tabela, as exportações nem o TOTAL — é uma visão dos mesmos dados.
// Padrão visual: CartaoEquip + recharts como no Dashboard SST e no gráfico da
// aba Manutenção (GraficoOSPorObra); azul Planner na cor da logo.
import { useMemo } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { CartaoEquip, Vazio, moedaBR } from '@/components/equipamentos/uiEquip'
import type { LinhaCustoAtivo } from '@/components/equipamentos/AbaResumoCustos'

const COR_CUSTO = '#1d4ed8' // azul Planner (mesma cor do gráfico de OS da Manutenção)

type DadoObra = { obra: string; custo: number }

/** Agrupa as linhas filtradas por obra somando o custo total (null não soma). */
export function agregarCustoPorObra(linhas: LinhaCustoAtivo[]): DadoObra[] {
  const mapa = new Map<string, DadoObra>()
  for (const l of linhas) {
    if (l.custoTotal == null) continue // equipamento sem custo não fabrica zero
    const atual = mapa.get(l.obraNome)
    if (atual) atual.custo += l.custoTotal
    else mapa.set(l.obraNome, { obra: l.obraNome, custo: l.custoTotal })
  }
  return [...mapa.values()].sort((a, b) => b.custo - a.custo)
}

export function GraficoCustosPorObra({
  linhas,
  obraFiltroNome,
  busca,
  periodo,
}: {
  linhas: LinhaCustoAtivo[]
  /** Nome da obra escolhida no filtro ('' = todas) — para o subtítulo. */
  obraFiltroNome?: string
  busca?: string
  /** Período de datas (De–Até) do recorte — só informativo, exibido no subtítulo. */
  periodo?: { de: string; ate: string }
}) {
  const dados = useMemo(() => agregarCustoPorObra(linhas), [linhas])

  const filtrosAtivos = [
    obraFiltroNome ? `obra: ${obraFiltroNome}` : '',
    busca ? `busca: "${busca}"` : '',
  ].filter(Boolean)
  const dataBR = (iso: string) => iso.split('-').reverse().join('/')

  return (
    <CartaoEquip>
      <h2 className="mb-1 font-semibold text-slate-800">Custo total por obra</h2>
      {dados.length === 0 ? (
        <Vazio>Nenhum custo registrado no filtro atual.</Vazio>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">
            Custo total (OS + planos) somado por obra, do maior para o menor — {dados.length}{' '}
            {dados.length === 1 ? 'obra/grupo' : 'obras/grupos'} com custo no filtro atual
            {filtrosAtivos.length > 0 && ` — filtros ativos: ${filtrosAtivos.join(', ')}`}
            {/* Subtítulo declara o recorte ativo (padrão da aba Manutenção) */}
            {periodo?.de ? `, custos de OS e planos de ${dataBR(periodo.de)}` : ''}
            {periodo?.ate
              ? periodo?.de
                ? ` a ${dataBR(periodo.ate)}`
                : `, custos de OS e planos até ${dataBR(periodo.ate)}`
              : ''}
            .
          </p>
          <div
            role="img"
            aria-label={`Gráfico de barras: custo total por obra — ${dados
              .map((d) => `${d.obra}: ${moedaBR(d.custo)}`)
              .join(', ')}`}
            className="h-72 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dados}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => moedaBR(v)}
                />
                <YAxis
                  type="category"
                  dataKey="obra"
                  width={180}
                  stroke="#888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(v) => moedaBR(Number(v))}
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}
                />
                <Bar
                  dataKey="custo"
                  name="Custo total (R$)"
                  fill={COR_CUSTO}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {/* Resumo em texto para leitores de tela (números-chave fora do gráfico) */}
          <p className="sr-only">
            {dados.map((d) => `${d.obra}: ${moedaBR(d.custo)}`).join('; ')}.
          </p>
        </>
      )}
    </CartaoEquip>
  )
}
