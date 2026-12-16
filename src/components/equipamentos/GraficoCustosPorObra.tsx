// Gráfico de custos por obra — sub-aba "Resumo de custos" do módulo
// Equipamentos. Somente leitura: recebe as MESMAS linhas já filtradas da
// tabela (LinhaCustoAtivo) e agrega o custo do TIPO escolhido no filtro
// ("Todos os custos" = OS + planos; "OS", "Planos" ou "Aquisição" usam só
// aquele valor). Não recalcula nada do banco e não altera a tabela, as
// exportações nem o TOTAL — é uma visão dos mesmos dados.
// Padrão visual: CartaoEquip + recharts como no Dashboard SST e no gráfico da
// aba Manutenção (GraficoOSPorObra); azul Planner na cor da logo.
import { useMemo } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { CartaoEquip, Vazio, moedaBR } from '@/components/equipamentos/uiEquip'
import type { LinhaCustoAtivo } from '@/components/equipamentos/AbaResumoCustos'
import { custoDoTipo, ROTULO_TIPO_CUSTO, type TipoCusto } from './tipoCusto'

const COR_CUSTO = '#1d4ed8' // azul Planner (mesma cor do gráfico de OS da Manutenção)

type DadoObra = { obra: string; custo: number }

/** Agrupa as linhas filtradas por obra somando o custo do TIPO escolhido
 *  (null não soma — equipamento sem custo não fabrica zero). */
export function agregarCustoPorObra(linhas: LinhaCustoAtivo[], tipo: TipoCusto): DadoObra[] {
  const mapa = new Map<string, DadoObra>()
  for (const l of linhas) {
    const custo = custoDoTipo(l, tipo)
    if (custo == null) continue
    const atual = mapa.get(l.obraNome)
    if (atual) atual.custo += custo
    else mapa.set(l.obraNome, { obra: l.obraNome, custo })
  }
  return [...mapa.values()].sort((a, b) => b.custo - a.custo)
}

export function GraficoCustosPorObra({
  linhas,
  obraFiltroNome,
  busca,
  periodo,
  tipoCusto = 'todos',
}: {
  linhas: LinhaCustoAtivo[]
  /** Nome da obra escolhida no filtro ('' = todas) — para o subtítulo. */
  obraFiltroNome?: string
  busca?: string
  /** Período de datas (De–Até) do recorte — só informativo, exibido no subtítulo. */
  periodo?: { de: string; ate: string }
  /** Tipo de custo ativo no filtro (afeta o valor agregado e o subtítulo). */
  tipoCusto?: TipoCusto
}) {
  const dados = useMemo(() => agregarCustoPorObra(linhas, tipoCusto), [linhas, tipoCusto])

  const rotulo = ROTULO_TIPO_CUSTO[tipoCusto]
  const filtrosAtivos = [
    obraFiltroNome ? `obra: ${obraFiltroNome}` : '',
    busca ? `busca: "${busca}"` : '',
    tipoCusto !== 'todos' ? `tipo de custo: ${rotulo}` : '',
  ].filter(Boolean)
  const dataBR = (iso: string) => iso.split('-').reverse().join('/')
  // Frase do recorte de período — declara o tipo quando não for "Todos"
  const fontePeriodo = tipoCusto === 'todos' ? 'custos de OS e planos' : `custo de ${rotulo}`

  return (
    <CartaoEquip>
      <h2 className="mb-1 font-semibold text-slate-800">
        {tipoCusto === 'todos'
          ? 'Custo total por obra'
          : `Custo de ${rotulo.toLowerCase()} por obra`}
      </h2>
      {dados.length === 0 ? (
        <Vazio>Nenhum custo registrado no filtro atual.</Vazio>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">
            {tipoCusto === 'todos'
              ? 'Custo total (OS + planos)'
              : `Custo de ${rotulo.toLowerCase()}`}{' '}
            somado por obra, do maior para o menor — {dados.length}{' '}
            {dados.length === 1 ? 'obra/grupo' : 'obras/grupos'} com custo no filtro atual
            {filtrosAtivos.length > 0 && ` — filtros ativos: ${filtrosAtivos.join(', ')}`}
            {/* Subtítulo declara o recorte ativo (padrão da aba Manutenção) */}
            {periodo?.de ? `, ${fontePeriodo} de ${dataBR(periodo.de)}` : ''}
            {periodo?.ate
              ? periodo?.de
                ? ` a ${dataBR(periodo.ate)}`
                : `, ${fontePeriodo} até ${dataBR(periodo.ate)}`
              : ''}
            .
          </p>
          <div
            role="img"
            aria-label={`Gráfico de barras: custo por obra — ${dados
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
                  name={`Custo — ${rotulo} (R$)`}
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
