// Sub-aba Custos (Fase 2) — apropriação de custo por obra/centro de custo para uma
// competência (mês). Próprios: horas produtivas × CHP + improdutivas × CHI; locados:
// valor do boletim de medição; mais manutenção (OS) e combustível (abastecimentos).
// Exportação CSV no layout "Obra Prima" (obra, centro de custo, insumo, competência,
// quantidade, valor, documento de origem).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CartaoEquip, Rotulo, Carregando, Vazio, moedaBR, baixarCsv } from './uiEquip'
import {
  listarAtivos,
  listarPartes,
  listarMedicoesEquip,
  listarContratos,
  listarOS,
  listarAbastecimentos,
  listarParametrosCusto,
  hojeISO,
} from '@/services/equipamentos'
import { listarObras } from '@/services/obras'
import { calcularCustoHorario, calcularApropriacao } from '@/utils/regrasGestao'
import type { ApropriacaoLinhaObra } from '@/utils/regrasGestao'
import type { ParametroCustoRecord } from '@/types/gestao'
import type { Obra } from '@/types'

function competenciaAtual(): string {
  return hojeISO().slice(0, 7)
}

function rotuloCompetencia(competencia: string): string {
  const [a, m] = competencia.split('-')
  if (!a || !m) return competencia
  const meses = [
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
  return `${meses[Number(m) - 1] || m} de ${a}`
}

export function AbaCustos() {
  const [carregando, setCarregando] = useState(true)
  const [competencia, setCompetencia] = useState(competenciaAtual())
  const [dados, setDados] = useState<ApropriacaoLinhaObra[]>([])
  const [total, setTotal] = useState(0)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [ativos, partes, medicoes, contratos, os, abasts, params, obras] = await Promise.all([
        listarAtivos(),
        listarPartes(),
        listarMedicoesEquip(),
        listarContratos(),
        listarOS(),
        listarAbastecimentos(),
        listarParametrosCusto(),
        listarObras(),
      ])

      // CHP/CHI por ativo a partir dos parâmetros salvos (equip_param_custo)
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

      const obraDe = new Map(obras.map((o) => [o.id, { id: o.id, nome: o.nome, codigo: o.codigo }]))
      const mes = calcularApropriacao({
        partes,
        ativos,
        medicoes,
        contratos,
        os: os.map((o) => ({ ativo: o.ativo, custo: o.custo, status: o.status })),
        abastecimentos: abasts.map((a) => ({ ativo: a.ativo, custo: a.custo })),
        chpDe,
        chiDe,
        obraDe,
        competencia,
      })
      setDados(mes.porObra)
      setTotal(mes.total)
    } catch (e) {
      toast({
        title: 'Erro ao calcular apropriação.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [competencia])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  // ---------- exportação CSV — layout Obra Prima ----------
  const exportarCsv = useCallback(() => {
    if (dados.length === 0) return
    const esc = (v: string | number) => {
      const s = String(v)
      return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
    }
    const head = [
      'Obra',
      'Centro de custo',
      'Insumo/Conta',
      'Competência',
      'Quantidade',
      'Valor',
      'Documento de origem',
    ]
    const numCsv = (v: number, casas = 2) =>
      v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

    const linhas: string[] = []
    for (const l of dados) {
      const itens: [string, number, string][] = [
        [
          'Mão de obra + depreciação etc. (horas produtivas × CHP)',
          l.proprios_produtivas,
          'Parte diária (horímetro)',
        ],
        [
          'Improdutivo (horas improdutivas × CHI)',
          l.proprios_improdutivas,
          'Parte diária (horímetro)',
        ],
        ['Locação de equipamentos', l.locados, 'Boletim de medição de locação'],
        ['Manutenção (OS)', l.manutencao, 'Ordem de serviço'],
        ['Combustível/lubrificante', l.combustivel, 'Abastecimento'],
      ]
      for (const [insumo, valor, doc] of itens) {
        if (valor === 0) continue
        linhas.push(
          [l.obraNome, l.centroCusto, insumo, competencia, '1,00', numCsv(valor), doc]
            .map(esc)
            .join(';'),
        )
      }
    }
    const corpo = [head.join(';'), ...linhas]
    baixarCsv(`apropriacao-custos-${competencia}.csv`, '\uFEFF' + corpo.join('\r\n'))
  }, [dados, competencia])

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Apropriação de custo de equipamentos por obra/centro de custo. Próprios: horas produtivas ×
        CHP + improdutivas × CHI (Parâmetros). Locados: boletim de medição do contrato. Somam-se
        manutenção (OS) e combustível (abastecimentos).
      </p>

      <CartaoEquip>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <Rotulo htmlFor="custos-competencia">Competência (mês)</Rotulo>
            <Input
              id="custos-competencia"
              type="month"
              className="w-48"
              value={competencia}
              onChange={(e) => setCompetencia(e.target.value)}
            />
          </div>
          <Button variant="outline" onClick={exportarCsv} disabled={dados.length === 0}>
            Exportar CSV (Obra Prima)
          </Button>
        </div>
      </CartaoEquip>

      {dados.length === 0 ? (
        <Vazio>
          Sem custos apropriados em {rotuloCompetencia(competencia)}. Lance partes diárias
          (próprios), boletins de medição (locados) ou OS/abastecimentos no mês.
        </Vazio>
      ) : (
        <CartaoEquip className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Apropriação de custo por obra na competência</caption>
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <th scope="col" className="px-4 py-2">
                    Obra
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Centro de custo
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Próprio prod. (CHP)
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Próprio improd. (CHI)
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Locados
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Manutenção
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Combustível
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.map((l) => (
                  <tr key={l.obraId} className="border-b last:border-0">
                    <td className="px-4 py-2">{l.obraNome}</td>
                    <td className="px-4 py-2 font-mono text-xs">{l.centroCusto}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.proprios_produtivas ? moedaBR(l.proprios_produtivas) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.proprios_improdutivas ? moedaBR(l.proprios_improdutivas) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.locados ? moedaBR(l.locados) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.manutencao ? moedaBR(l.manutencao) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.combustivel ? moedaBR(l.combustivel) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums">
                      {moedaBR(l.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <td className="px-4 py-2" colSpan={2}>
                    Total da competência
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {moedaBR(dados.reduce((s, l) => s + l.proprios_produtivas, 0))}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {moedaBR(dados.reduce((s, l) => s + l.proprios_improdutivas, 0))}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {moedaBR(dados.reduce((s, l) => s + l.locados, 0))}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {moedaBR(dados.reduce((s, l) => s + l.manutencao, 0))}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {moedaBR(dados.reduce((s, l) => s + l.combustivel, 0))}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{moedaBR(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CartaoEquip>
      )}

      {dados.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Valores em reais (R$), competência {rotuloCompetencia(competencia)} · {dados.length}{' '}
          {dados.length === 1 ? 'obra com custo' : 'obras com custo'} · detalhamento por ativo
          disponível na memória de cálculo das partes diárias.
        </p>
      )}
    </div>
  )
}
