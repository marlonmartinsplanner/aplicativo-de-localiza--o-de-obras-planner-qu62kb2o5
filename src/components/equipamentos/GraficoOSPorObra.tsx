// Gráfico de OS em aberto e planos de manutenção por obra — aba Manutenção.
// Somente leitura: recebe as listas JÁ FILTRADAS (mesmo filtro de obra + busca
// das listas) e agrega por obra, com o grupo "Sem obra / Almoxarifado central".
// Padrão visual: CartaoEquip + recharts como no Dashboard SST.
import { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import { CartaoEquip, Vazio } from '@/components/equipamentos/uiEquip'
import type { OrdemServico, PlanoManutencao } from '@/types/equipamentos'

const COR_OS = '#1d4ed8' // azul Planner (mesma AZUL_SST/logo)
const COR_PLANOS = '#0d9488' // teal — distinta da OS também para daltônicos

export interface LinhaGraficoObra {
  obra: string
  os: number
  planos: number
}

/** Agrupa as listas filtradas por obra e ordena do maior total para o menor. */
export function agregarPorObra(
  osAbertas: Pick<OrdemServico, 'obra' | 'obra_expanded'>[],
  planos: Pick<PlanoManutencao, 'obra' | 'obra_expanded'>[],
): LinhaGraficoObra[] {
  const mapa = new Map<string, LinhaGraficoObra>()
  const rotuloDe = (item: { obra?: string | ''; obra_expanded?: { nome?: string } }) =>
    item.obra_expanded?.nome || 'Sem obra / Almoxarifado central'
  const linhaDe = (obra: string | '' | undefined, rotulo: string) => {
    const chave = obra || ''
    let linha = mapa.get(chave)
    if (!linha) {
      linha = { obra: rotulo, os: 0, planos: 0 }
      mapa.set(chave, linha)
    }
    return linha
  }
  for (const o of osAbertas) linhaDe(o.obra, rotuloDe(o)).os += 1
  for (const p of planos) linhaDe(p.obra, rotuloDe(p)).planos += 1
  return [...mapa.values()].sort((a, b) => b.os + b.planos - (a.os + a.planos))
}

export function GraficoOSPorObra({
  osAbertas,
  planosFiltrados,
  periodo,
}: {
  osAbertas: OrdemServico[]
  planosFiltrados: { plano: PlanoManutencao }[]
  /** Período de datas ativo (De–Até) — só informativo, exibido no subtítulo. */
  periodo?: { de: string; ate: string }
}) {
  const planos = useMemo(() => planosFiltrados.map(({ plano }) => plano), [planosFiltrados])
  const dados = useMemo(() => agregarPorObra(osAbertas, planos), [osAbertas, planos])
  const totalOs = dados.reduce((t, d) => t + d.os, 0)
  const totalPlanos = dados.reduce((t, d) => t + d.planos, 0)

  return (
    <CartaoEquip>
      <h2 className="mb-1 font-semibold text-slate-800">OS em aberto e planos por obra</h2>
      {dados.length === 0 ? (
        <Vazio>Nenhuma OS em aberto nem plano de manutenção com os filtros atuais.</Vazio>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">
            {totalOs} OS em aberto e {totalPlanos} plano(s) de manutenção em {dados.length}{' '}
            {dados.length === 1 ? 'obra/grupo' : 'obras/grupos'} no filtro atual
            {periodo?.de
              ? `, criados a partir de ${periodo.de.split('-').reverse().join('/')}`
              : ''}
            {periodo?.ate ? `, até ${periodo.ate.split('-').reverse().join('/')}` : ''}.
          </p>
          <div
            role="img"
            aria-label={`Gráfico de barras: OS em aberto e planos de manutenção por obra — ${dados
              .map((d) => d.obra)
              .join(', ')}`}
            className="h-72 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dados}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="obra"
                  width={170}
                  stroke="#888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="os" name="OS em aberto" fill={COR_OS} radius={[0, 4, 4, 0]} />
                <Bar
                  dataKey="planos"
                  name="Planos de manutenção"
                  fill={COR_PLANOS}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {/* Resumo em texto para leitores de tela (números-chave fora do gráfico) */}
          <p className="sr-only">
            {dados.map((d) => `${d.obra}: ${d.os} OS em aberto, ${d.planos} planos`).join('; ')}.
          </p>
        </>
      )}
    </CartaoEquip>
  )
}
