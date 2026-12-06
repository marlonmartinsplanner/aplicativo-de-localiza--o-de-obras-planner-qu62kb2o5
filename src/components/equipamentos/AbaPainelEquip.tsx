// Sub-aba Painel (Fase 2) — dashboard de KPIs do módulo Equipamentos, com filtros
// de período e obra. Fonte: partes diárias, OS, medições de locação e faturas.
// Vazio é aceitável: sem partes diárias (ex.: ativos classe C) os KPIs vêm nulos.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CartaoEquip,
  Rotulo,
  Carregando,
  Vazio,
  moedaBR,
  numeroBR,
  dataBR,
  hojeISO,
} from './uiEquip'
import {
  listarAtivos,
  listarPartes,
  listarMedicoesEquip,
  listarContratos,
  listarOS,
  listarParametrosCusto,
  parametroConfig,
  hojeISO as hojeSvc,
} from '@/services/equipamentos'
import { listarObras } from '@/services/obras'
import { calcularCustoHorario, calcularApropriacao } from '@/utils/regrasGestao'
import { calcularKpis } from '@/utils/regrasGestaoKpi'
import type { KpisPeriodo, OciosoLocado } from '@/utils/regrasGestaoKpi'
import type { ParametroCustoRecord } from '@/types/gestao'
import type { Obra } from '@/types'

function primeiroDiaMes(): string {
  return hojeISO().slice(0, 7) + '-01'
}

function diasEntre(inicio: string, fim: string): number {
  if (!inicio || !fim) return 1
  const d = new Date(inicio + 'T12:00:00').getTime()
  const f = new Date(fim + 'T12:00:00').getTime()
  return Math.max(1, Math.round((f - d) / 86400000) + 1)
}

function diasUteisEntre(inicio: string, fim: string): number {
  if (!inicio || !fim || inicio > fim) return 1
  let n = 0
  const d = new Date(inicio + 'T12:00:00')
  const f = new Date(fim + 'T12:00:00')
  while (d <= f) {
    const dia = d.getDay()
    if (dia !== 0 && dia !== 6) n++
    d.setDate(d.getDate() + 1)
  }
  return Math.max(1, n)
}

function CartaoKpi({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string
  valor: string
  detalhe?: string
}) {
  return (
    <CartaoEquip className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</span>
      <span className="text-2xl font-bold text-slate-900 tabular-nums">{valor}</span>
      {detalhe ? <span className="text-xs text-muted-foreground">{detalhe}</span> : null}
    </CartaoEquip>
  )
}

function LinhaOcioso({ o }: { o: OciosoLocado }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0">
      <span className="text-sm text-slate-800">
        Contrato <span className="font-mono">{o.numero}</span> — {numeroBR(o.diasOciosos)} dias
        úteis ociosos × {moedaBR(o.custoDia)}/dia
      </span>
      <span className="font-mono text-sm font-semibold tabular-nums text-amber-700">
        {moedaBR(o.custoTotal)}
      </span>
    </li>
  )
}

export function AbaPainelEquip() {
  const [carregando, setCarregando] = useState(true)
  const [dataIni, setDataIni] = useState(primeiroDiaMes())
  const [dataFim, setDataFim] = useState(hojeSvc())
  const [obraFiltro, setObraFiltro] = useState('')

  const [obras, setObras] = useState<Obra[]>([])
  const [kpis, setKpis] = useState<KpisPeriodo | null>(null)
  const [custoPorObraNomes, setCustoPorObraNomes] = useState<{ nome: string; valor: number }[]>([])

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [ativos, partes, medicoes, contratos, os, params, obras, tolerancia] =
        await Promise.all([
          listarAtivos(),
          listarPartes(),
          listarMedicoesEquip(),
          listarContratos(),
          listarOS(),
          listarParametrosCusto(),
          listarObras(),
          parametroConfig('tolerancia_fatura_pct', 1),
        ])
      void tolerancia

      const chpDe = new Map<string, number>()
      const chiDe = new Map<string, number>()
      for (const p of params as ParametroCustoRecord[]) {
        const calc = calcularCustoHorario({
          valor_aquisicao: Number(p.valor_aquisicao) || 0,
          valor_residual_pct: Number(p.valor_residual_pct) || 0,
          vida_util_anos: Number(p.vida_util_anos) || 0,
          horas_ano: Number(p.horas_ano) || 0,
          taxa_juros_anual_pct: Number(p.taxa_juros_anual_pct) || 0,
          coef_manutencao: Number(p.coef_manutencao) || 0,
          consumo_h: Number(p.consumo_h) || 0,
          preco_combustivel: Number(p.preco_combustivel) || 0,
          custo_operador_h: Number(p.custo_operador_h) || 0,
          operador_fixo: !!p.operador_fixo,
        })
        chpDe.set(p.ativo, calc.CHP)
        chiDe.set(p.ativo, calc.CHI)
      }

      const noPeriodo = <T extends { data?: string }>(lista: T[]): T[] =>
        lista.filter((x) => {
          const d = (x.data || '').slice(0, 10)
          return d >= dataIni && d <= dataFim
        })

      const partesFiltradas = noPeriodo(partes)
      const osFiltradas = os.filter((o) => {
        const d = (o.aberta_em || '').slice(0, 10)
        return d >= dataIni && d <= dataFim
      })
      const obraIdsFiltro = obraFiltro
        ? partesFiltradas.filter((p) => p.obra === obraFiltro).map((p) => p.ativo)
        : []
      const ativosFiltrados =
        obraFiltro && obraIdsFiltro.length
          ? ativos.filter((a) => obraIdsFiltro.includes(a.id))
          : ativos

      const k = calcularKpis({
        ativos: ativosFiltrados,
        partes: partesFiltradas.filter((p) => (obraFiltro ? p.obra === obraFiltro : true)),
        ordens: osFiltradas.map((o) => ({
          tipo: o.tipo,
          status: o.status,
          horas: o.horas,
          custo: o.custo,
          ativo: o.ativo,
        })),
        contratos,
        medicoes,
        diasCorridos: diasEntre(dataIni, dataFim),
        diasUteis: diasUteisEntre(dataIni, dataFim),
        chpDe,
        chiDe,
      })
      setKpis(k)

      // nomes de obra para o custo por obra
      const mapa = new Map(obras.map((o) => [o.id, o.nome]))
      setCustoPorObraNomes(
        k.custoPorObra.map((x) => ({
          nome: mapa.get(x.obraId) || 'Obra removida',
          valor: x.valor,
        })),
      )
      setObras(obras)
    } catch (e) {
      toast({
        title: 'Erro ao calcular KPIs.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [dataIni, dataFim, obraFiltro])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const temDados = useMemo(
    () =>
      !!kpis &&
      (kpis.horasProdutivas > 0 || kpis.custoManutencao > 0 || kpis.ociosidade.length > 0),
    [kpis],
  )

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Indicadores da frota e locações no período: disponibilidade, utilização, MTBF/MTTR,
        cumprimento do preventivo, ociosidade de locados e desvio medição × fatura.
      </p>

      <CartaoEquip>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Rotulo htmlFor="kpi-ini">De</Rotulo>
            <Input
              id="kpi-ini"
              type="date"
              className="w-44"
              value={dataIni}
              onChange={(e) => setDataIni(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Rotulo htmlFor="kpi-fim">Até</Rotulo>
            <Input
              id="kpi-fim"
              type="date"
              className="w-44"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Rotulo htmlFor="kpi-obra">Obra</Rotulo>
            <select
              id="kpi-obra"
              className="h-10 w-64 rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={obraFiltro}
              onChange={(e) => setObraFiltro(e.target.value)}
            >
              <option value="">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo} — {o.nome}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => {
              setDataIni(primeiroDiaMes())
              setDataFim(hojeSvc())
              setObraFiltro('')
            }}
          >
            Limpar filtros
          </Button>
        </div>
      </CartaoEquip>

      {!temDados ? (
        <Vazio>
          Sem dados no período — lance partes diárias, ordens de serviço ou boletins de medição para
          ver os KPIs.
        </Vazio>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <CartaoKpi
              titulo="Disponibilidade física"
              valor={
                kpis?.disponibilidadeFisica == null
                  ? '—'
                  : `${numeroBR(kpis.disponibilidadeFisica)} %`
              }
              detalhe={`horas paradas em manutenção: ${numeroBR(kpis?.horasParadasManutencao ?? null, 1)} h`}
            />
            <CartaoKpi
              titulo="Utilização"
              valor={kpis?.utilizacao == null ? '—' : `${numeroBR(kpis.utilizacao)} %`}
              detalhe={`horas produtivas: ${numeroBR(kpis?.horasProdutivas ?? null, 1)} h`}
            />
            <CartaoKpi
              titulo="MTBF"
              valor={kpis?.mtbf == null ? '—' : `${numeroBR(kpis.mtbf)} h`}
              detalhe="tempo médio entre falhas"
            />
            <CartaoKpi
              titulo="MTTR"
              valor={kpis?.mttr == null ? '—' : `${numeroBR(kpis.mttr)} h`}
              detalhe="tempo médio de reparo"
            />
            <CartaoKpi
              titulo="Cumprimento preventivo"
              valor={
                kpis?.cumprimentoPreventivo == null
                  ? '—'
                  : `${numeroBR(kpis.cumprimentoPreventivo)} %`
              }
              detalhe={`${kpis?.preventivasConcluidas ?? 0} de ${kpis?.preventivasPlanejadas ?? 0} preventivas concluídas`}
            />
            <CartaoKpi
              titulo="Custo manutenção ÷ valor de aquisição"
              valor={
                kpis?.custoManutencaoValorAtivo == null
                  ? '—'
                  : `${numeroBR(kpis.custoManutencaoValorAtivo)} %`
              }
              detalhe={`custo total de manutenção: ${moedaBR(kpis?.custoManutencao ?? 0)}`}
            />
            <CartaoKpi
              titulo="Ociosidade de locados"
              valor={moedaBR(kpis?.custoOciosidadeTotal ?? 0)}
              detalhe={
                kpis && kpis.ociosidade.length
                  ? `${kpis.ociosidade.length} contrato(s) ocioso(s)`
                  : 'nenhum contrato ocioso'
              }
            />
            <CartaoKpi
              titulo="Desvio medição × fatura"
              valor={
                kpis?.desvioMedicaoFatura == null ? '—' : `${numeroBR(kpis.desvioMedicaoFatura)} %`
              }
              detalhe="faturado vs. medido (boletins com fatura lançada)"
            />
          </div>

          {(kpis?.ociosidade.length ?? 0) > 0 && (
            <CartaoEquip>
              <h3 className="mb-2 font-semibold text-slate-800">Contratos locados ociosos</h3>
              <ul>
                {kpis!.ociosidade.map((o) => (
                  <LinhaOcioso key={o.contratoId} o={o} />
                ))}
              </ul>
            </CartaoEquip>
          )}

          {custoPorObraNomes.length > 0 && (
            <CartaoEquip>
              <h3 className="mb-2 font-semibold text-slate-800">
                Custo de próprios por obra (horas × CHP/CHI)
              </h3>
              <ul>
                {custoPorObraNomes.map((x) => (
                  <li
                    key={x.nome}
                    className="flex items-center justify-between border-b py-2 last:border-0"
                  >
                    <span className="text-sm text-slate-800">{x.nome}</span>
                    <span className="font-mono text-sm tabular-nums">{moedaBR(x.valor)}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between pt-2 font-semibold">
                  <span className="text-sm">Total do período</span>
                  <span className="font-mono text-sm tabular-nums">
                    {moedaBR(kpis?.custoTotalProprios ?? 0)}
                  </span>
                </li>
              </ul>
            </CartaoEquip>
          )}
        </>
      )}

      <p className="text-xs text-muted-foreground">
        Período: {dataBR(dataIni)} a {dataBR(dataFim)} · dias corridos:{' '}
        {diasEntre(dataIni, dataFim)} · dias úteis: {diasUteisEntre(dataIni, dataFim)}
      </p>
    </div>
  )
}
