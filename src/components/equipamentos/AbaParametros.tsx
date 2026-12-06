// Sub-aba Parâmetros — custo horário de equipamento próprio (seção 9.4).
// Edita equip_param_custo por ativo e exibe CHP/CHI com memória de cálculo.

import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import type { Ativo } from '@/types/equipamentos'
import type { ParametroCustoForm, ParametroCustoRecord } from '@/types/gestao'
import {
  atualizarParametroCusto,
  criarParametroCusto,
  listarAtivos,
  listarParametrosCusto,
} from '@/services/equipamentos'
import { calcularCustoHorario, type CustoHorarioEntrada } from '@/utils/regrasGestao'
import { CartaoEquip, Carregando, Rotulo, moedaBR, numeroBR, inputCls } from './uiEquip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'

const FORM_VAZIO: ParametroCustoForm = {
  valor_aquisicao: '',
  valor_residual_pct: '10',
  vida_util_anos: '5',
  horas_ano: '1760',
  taxa_juros_anual_pct: '12',
  coef_manutencao: '0.6',
  consumo_h: '',
  preco_combustivel: '6.2',
  custo_operador_h: '35',
  operador_fixo: false,
}

function numDe(s: string): number {
  // aceita vírgula decimal brasileira
  const v = Number(String(s).replace(/\./g, '').replace(',', '.'))
  return isFinite(v) ? v : 0
}

export default function AbaParametros() {
  const { perfilAtual } = useAuth()
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [params, setParams] = useState<ParametroCustoRecord[]>([])
  const [carregando, setCarregando] = useState(true)
  const [editando, setEditando] = useState<{
    ativo: Ativo
    rec: ParametroCustoRecord | null
  } | null>(null)
  const [form, setForm] = useState<ParametroCustoForm>(FORM_VAZIO)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let vivo = true
    Promise.all([listarAtivos(), listarParametrosCusto()])
      .then(([a, p]) => {
        if (!vivo) return
        setAtivos(a)
        setParams(p)
      })
      .catch(() => toast({ title: 'Erro ao carregar parâmetros', variant: 'destructive' }))
      .finally(() => vivo && setCarregando(false))
    return () => {
      vivo = false
    }
  }, [])

  const proprios = useMemo(
    () =>
      ativos
        .filter((a) => a.origem === 'Próprio' && a.classe !== 'A')
        .sort((a, b) => a.codigo_caf.localeCompare(b.codigo_caf)),
    [ativos],
  )

  const paramPorAtivo = useMemo(() => {
    const m = new Map<string, ParametroCustoRecord>()
    for (const p of params) m.set(p.ativo, p)
    return m
  }, [params])

  const entradaAtual: CustoHorarioEntrada | null = useMemo(() => {
    if (!editando) return null
    return {
      valor_aquisicao: numDe(form.valor_aquisicao),
      valor_residual_pct: numDe(form.valor_residual_pct),
      vida_util_anos: numDe(form.vida_util_anos),
      horas_ano: numDe(form.horas_ano),
      taxa_juros_anual_pct: numDe(form.taxa_juros_anual_pct),
      coef_manutencao: numDe(form.coef_manutencao),
      consumo_h: numDe(form.consumo_h),
      preco_combustivel: numDe(form.preco_combustivel),
      custo_operador_h: numDe(form.custo_operador_h),
      operador_fixo: form.operador_fixo,
    }
  }, [editando, form])

  const calc = useMemo(
    () => (entradaAtual ? calcularCustoHorario(entradaAtual) : null),
    [entradaAtual],
  )

  function abrirEdicao(ativo: Ativo, rec: ParametroCustoRecord | null) {
    setEditando({ ativo, rec })
    if (rec) {
      setForm({
        valor_aquisicao: String(rec.valor_aquisicao ?? ''),
        valor_residual_pct: String(rec.valor_residual_pct ?? ''),
        vida_util_anos: String(rec.vida_util_anos ?? ''),
        horas_ano: String(rec.horas_ano ?? ''),
        taxa_juros_anual_pct: String(rec.taxa_juros_anual_pct ?? ''),
        coef_manutencao: String(rec.coef_manutencao ?? ''),
        consumo_h: String(rec.consumo_h ?? ''),
        preco_combustivel: String(rec.preco_combustivel ?? ''),
        custo_operador_h: String(rec.custo_operador_h ?? ''),
        operador_fixo: !!rec.operador_fixo,
      })
    } else {
      setForm({
        ...FORM_VAZIO,
        valor_aquisicao: String(ativo.valor_aquisicao ?? ''),
        consumo_h: '',
      })
    }
  }

  async function salvar() {
    if (!editando) return
    setSalvando(true)
    try {
      const body = {
        valor_aquisicao: numDe(form.valor_aquisicao),
        valor_residual_pct: numDe(form.valor_residual_pct),
        vida_util_anos: numDe(form.vida_util_anos),
        horas_ano: numDe(form.horas_ano),
        taxa_juros_anual_pct: numDe(form.taxa_juros_anual_pct),
        coef_manutencao: numDe(form.coef_manutencao),
        consumo_h: numDe(form.consumo_h),
        preco_combustivel: numDe(form.preco_combustivel),
        custo_operador_h: numDe(form.custo_operador_h),
        operador_fixo: form.operador_fixo,
      }
      if (editando.rec) {
        await atualizarParametroCusto(editando.rec.id, body)
      } else {
        await criarParametroCusto({ ...body, ativo: editando.ativo.id })
      }
      toast({ title: 'Parâmetros salvos' })
      setEditando(null)
      setParams(await listarParametrosCusto())
    } catch (e) {
      toast({ title: 'Erro ao salvar parâmetros', description: String(e), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) return <Carregando rotulo="Carregando parâmetros de custo…" />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Custo horário de equipamento <strong>próprio</strong> (seção 9.4). CHP = D + J + M + MO +
        mão de obra; CHI = D + J (+ mão de obra se o operador fica à disposição).
      </p>

      <CartaoEquip>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Ativo</th>
                <th className="py-2 pr-3">Descrição</th>
                <th className="py-2 pr-3 text-right">Va (R$)</th>
                <th className="py-2 pr-3 text-right">CHP (R$/h)</th>
                <th className="py-2 pr-3 text-right">CHI (R$/h)</th>
                <th className="py-2 pr-3" />
              </tr>
            </thead>
            <tbody>
              {proprios.map((a) => {
                const rec = paramPorAtivo.get(a.id) || null
                const calc2 = rec
                  ? calcularCustoHorario({
                      valor_aquisicao: rec.valor_aquisicao,
                      valor_residual_pct: rec.valor_residual_pct,
                      vida_util_anos: rec.vida_util_anos,
                      horas_ano: rec.horas_ano,
                      taxa_juros_anual_pct: rec.taxa_juros_anual_pct,
                      coef_manutencao: rec.coef_manutencao,
                      consumo_h: rec.consumo_h,
                      preco_combustivel: rec.preco_combustivel,
                      custo_operador_h: rec.custo_operador_h,
                      operador_fixo: rec.operador_fixo,
                    })
                  : null
                return (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs">{a.codigo_caf}</td>
                    <td className="py-2 pr-3">{a.descricao}</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {moedaBR(rec?.valor_aquisicao ?? a.valor_aquisicao ?? 0)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {calc2 ? (
                        moedaBR(calc2.CHP)
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {calc2 ? (
                        moedaBR(calc2.CHI)
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Button
                        size="sm"
                        variant={rec ? 'outline' : 'default'}
                        onClick={() => abrirEdicao(a, rec)}
                      >
                        {rec ? 'Editar' : 'Parametrizar'}
                      </Button>
                    </td>
                  </tr>
                )
              })}
              {proprios.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">
                    Nenhum ativo próprio das classes B/C/D.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CartaoEquip>

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Parâmetros de custo — {editando?.ativo.codigo_caf}{' '}
              {editando ? `· ${editando.ativo.descricao}` : ''}
            </DialogTitle>
          </DialogHeader>

          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                ['valor_aquisicao', 'Valor de aquisição Va (R$)'],
                ['valor_residual_pct', 'Valor residual R (% de Va)'],
                ['vida_util_anos', 'Vida útil n (anos)'],
                ['horas_ano', 'Horas trabalhadas por ano HTA'],
                ['taxa_juros_anual_pct', 'Taxa de juros anual i (% a.a.)'],
                ['coef_manutencao', 'Coeficiente de manutenção K'],
                ['consumo_h', 'Consumo combustível (L/h)'],
                ['preco_combustivel', 'Preço do combustível (R$/L)'],
                ['custo_operador_h', 'Custo horário do operador (R$/h)'],
              ] as [keyof ParametroCustoForm, string][]
            ).map(([campo, rotulo]) => (
              <div key={campo} className="space-y-1">
                <Rotulo>{rotulo}</Rotulo>
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={form[campo] as string}
                  onChange={(ev) => setForm({ ...form, [campo]: ev.target.value })}
                />
              </div>
            ))}
            <div className="flex items-end gap-2 md:col-span-3">
              <input
                id="operador_fixo"
                type="checkbox"
                checked={form.operador_fixo}
                onChange={(ev) => setForm({ ...form, operador_fixo: ev.target.checked })}
              />
              <label htmlFor="operador_fixo" className="text-sm">
                Operador à disposição (CHI inclui mão de obra)
              </label>
            </div>
          </div>

          {calc && (
            <div className="rounded-lg border bg-muted/40 p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="text-sm font-semibold">Memória de cálculo</span>
                <Badge>CHP {moedaBR(calc.CHP)}/h</Badge>
                <Badge variant="outline">CHI {moedaBR(calc.CHI)}/h</Badge>
              </div>
              <table className="w-full text-xs">
                <tbody>
                  {calc.linhas.map((l, idx) => (
                    <tr key={idx} className="border-b last:border-0">
                      <td className="py-1 pr-2 font-medium">{l.rotulo}</td>
                      <td className="py-1 pr-2 font-mono text-muted-foreground">{l.formula}</td>
                      <td className="py-1 text-right font-mono">{moedaBR(l.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export { numeroBR }
