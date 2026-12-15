// Sub-aba "Resumo de custos" do módulo Equipamentos — consolidação POR
// EQUIPAMENTO: uma linha por ativo com a soma dos custos das suas OS
// (campo equip_os.custo, fonte única — o mesmo editado no DialogOS).
// Somente leitura: nenhuma escrita, nenhuma migration — tudo é agregação
// dos registros já existentes. A aba "Custos" irmã (AbaCustos.tsx) é a
// apropriação por obra/competência; esta complementa por ativo.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, FileDown, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { CartaoEquip, Rotulo, Carregando, Vazio, moedaBR, inputCls, dataHoraBR } from './uiEquip'
import { baixarXlsxPlanner, type ValorCel } from '@/lib/exportarXlsxPlanner'
import {
  FolhaResumoCustos,
  imprimirFolhaResumoCustos,
} from '@/components/equipamentos/FolhaResumoCustos'
import { GraficoCustosPorObra } from '@/components/equipamentos/GraficoCustosPorObra'
import { listarAtivos, listarOS, listarPlanos } from '@/services/equipamentos'
import { listarObras } from '@/services/obras'
import type { Ativo, OrdemServico, PlanoManutencao } from '@/types/equipamentos'
import type { Obra } from '@/types'

const SEM_OBRA = 'Sem obra / Almoxarifado central'

function nomeObraDe(ativo: Ativo): string {
  return ativo.almoxarifado || !ativo.obra_expanded?.nome ? SEM_OBRA : ativo.obra_expanded.nome
}

/** Mesma regra do filtro de período do gráfico da aba Manutenção (v0.0.156):
 *  compara o dia 'YYYY-MM-DD' (de o.created) lexicograficamente; sem data,
 *  só passa quando nenhum limite está ativo. */
function dentroDoPeriodo(iso: string | undefined, de: string, ate: string): boolean {
  if (!iso) return !de && !ate
  const dia = iso.slice(0, 10)
  if (de && dia < de) return false
  if (ate && dia > ate) return false
  return true
}

function descAtivo(a: Ativo): string {
  return a.codigo_caf ? `${a.codigo_caf} — ${a.descricao}` : a.descricao
}

/** Uma linha do resumo: o ativo com a agregação das OS e dos PLANOS dele. */
export type LinhaCustoAtivo = {
  ativo: Ativo
  obraNome: string
  /** obra atual do ativo (id; '' = Sem obra / Almoxarifado central) */
  obraId: string
  qtdOS: number
  qtdAbertas: number
  qtdConcluidas: number
  /** soma dos custos NÃO nulos das OS (null = nenhuma OS tem custo) */
  custoOS: number | null
  /** soma dos custos NÃO nulos dos planos de manutenção do ativo (mig 0048) */
  custoPlanos: number | null
  /**
   * Custo consolidado do equipamento = OS + planos (decisão do pedido:
   * o resumo passa a incluir o custo real dos planos, que gasta peças/serviço
   * sem virar OS). null = nem OS nem plano têm custo. "Custo total (R$)" na
   * tabela/exportação é ESTE valor; "Custo planos (R$)" existe como coluna
   * de desdobramento para não ficar confuso de onde vem a soma.
   */
  custoTotal: number | null
  /** data da OS mais recente do ativo */
  ultimaOSem: string | null
}

/** Some dois "custos opcionais" (null = sem custo) sem fabricar zero. */
function somarOpcionais(a: number | null, b: number | null): number | null {
  if (a == null && b == null) return null
  return (a ?? 0) + (b ?? 0)
}

/** Agrega OS e planos de manutenção por ativo, mantendo null quando nada tem custo. */
function agregar(
  ativos: Ativo[],
  os: OrdemServico[],
  planos: PlanoManutencao[],
): LinhaCustoAtivo[] {
  const porAtivo = new Map<string, OrdemServico[]>()
  for (const o of os) {
    if (!o.ativo) continue
    const lista = porAtivo.get(o.ativo)
    if (lista) lista.push(o)
    else porAtivo.set(o.ativo, [o])
  }
  const planosPorAtivo = new Map<string, PlanoManutencao[]>()
  for (const p of planos) {
    if (!p.ativo) continue
    const lista = planosPorAtivo.get(p.ativo)
    if (lista) lista.push(p)
    else planosPorAtivo.set(p.ativo, [p])
  }

  return ativos.map((a) => {
    const lista = porAtivo.get(a.id) || []
    let somaOS = 0
    let temCustoOS = false
    let abertas = 0
    let concluidas = 0
    let ultimaOSem: string | null = null
    for (const o of lista) {
      if (o.custo != null) {
        somaOS += o.custo
        temCustoOS = true
      }
      if (o.status === 'Aberta' || o.status === 'Em execução') abertas++
      if (o.status === 'Concluída') concluidas++
      const d = o.aberta_em || o.created || ''
      if (d && (!ultimaOSem || d > ultimaOSem)) ultimaOSem = d
    }
    // custos dos planos do ativo (opcional; null = nenhum plano tem custo)
    let somaPlanos = 0
    let temCustoPlanos = false
    for (const p of planosPorAtivo.get(a.id) || []) {
      if (p.custo != null) {
        somaPlanos += p.custo
        temCustoPlanos = true
      }
    }
    const custoOS = temCustoOS ? somaOS : null
    const custoPlanos = temCustoPlanos ? somaPlanos : null
    return {
      ativo: a,
      obraNome: nomeObraDe(a),
      obraId: a.almoxarifado ? '' : a.obra || '',
      qtdOS: lista.length,
      qtdAbertas: abertas,
      qtdConcluidas: concluidas,
      custoOS,
      custoPlanos,
      custoTotal: somarOpcionais(custoOS, custoPlanos),
      ultimaOSem,
    }
  })
}

export function AbaResumoCustos() {
  const { nivel } = useAlcadas()
  const podeAssinarImpressao = podeGravar(nivel('Equipamentos'))
  const [carregando, setCarregando] = useState(true)
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [os, setOs] = useState<OrdemServico[]>([])
  const [planos, setPlanos] = useState<PlanoManutencao[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [busca, setBusca] = useState('')
  const [obraFiltro, setObraFiltro] = useState('')
  // período do GRÁFICO (data de criação da OS/plano) — não afeta a tabela nem
  // as exportações, mesmo padrão do gráfico da aba Manutenção
  const [periodoDe, setPeriodoDe] = useState('')
  const [periodoAte, setPeriodoAte] = useState('')
  /** Assinatura a risco desenhada na tela — EFÊMERA, só na folha impressa. */
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')

  useEffect(() => {
    let vivo = true
    Promise.all([listarAtivos(), listarOS(), listarPlanos()])
      .then(([a, o, p]) => {
        if (vivo) {
          setAtivos(a)
          setOs(o)
          setPlanos(p)
        }
      })
      .catch(() => {
        if (vivo) {
          setAtivos([])
          setOs([])
          setPlanos([])
        }
      })
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    // obras em paralelo — erro lá não derruba o resumo
    listarObras()
      .then((o) => {
        if (vivo) setObras(o)
      })
      .catch(() => {
        if (vivo) setObras([])
      })
    return () => {
      vivo = false
    }
  }, [])

  const linhas = useMemo(() => agregar(ativos, os, planos), [ativos, os, planos])

  /** Predicado de obra + busca — o MESMO para a tabela e para o gráfico. */
  const casaBuscaObra = useCallback(
    (l: LinhaCustoAtivo) => {
      if (obraFiltro && l.obraId !== obraFiltro) return false
      const q = busca.trim().toLowerCase()
      if (!q) return true
      return descAtivo(l.ativo).toLowerCase().includes(q)
    },
    [busca, obraFiltro],
  )

  const filtradas = useMemo(() => {
    const res = linhas.filter(casaBuscaObra)
    // padrão do pedido: maior custo primeiro; sem custo vai para o fim
    return res.sort((a, b) => (b.custoTotal ?? -1) - (a.custoTotal ?? -1))
  }, [linhas, casaBuscaObra])

  /** Linhas do recorte do PERÍODO: re-agregação com só as OS/planos criados
   *  no intervalo (data de criação, mesma data que a Manutenção usa). Só o
   *  gráfico consome — a tabela, o Excel e o PDF seguem com `filtradas`. */
  const osPeriodo = useMemo(
    () => os.filter((o) => dentroDoPeriodo(o.created, periodoDe, periodoAte)),
    [os, periodoDe, periodoAte],
  )
  const planosPeriodo = useMemo(
    () => planos.filter((p) => dentroDoPeriodo(p.created, periodoDe, periodoAte)),
    [planos, periodoDe, periodoAte],
  )
  const linhasPeriodo = useMemo(
    () => agregar(ativos, osPeriodo, planosPeriodo),
    [ativos, osPeriodo, planosPeriodo],
  )
  const filtradasGrafico = useMemo(
    () => linhasPeriodo.filter(casaBuscaObra),
    [linhasPeriodo, casaBuscaObra],
  )
  const periodoAtivo = !!(periodoDe || periodoAte)

  const totalGeral = useMemo(() => {
    let soma = 0
    let temCusto = false
    for (const l of filtradas) {
      if (l.custoTotal != null) {
        soma += l.custoTotal
        temCusto = true
      }
    }
    return temCusto ? soma : null
  }, [filtradas])

  /** Soma dos custos dos planos (desdobramento exibido ao lado do total). */
  const totalPlanosGeral = useMemo(() => {
    let soma = 0
    let temCusto = false
    for (const l of filtradas) {
      if (l.custoPlanos != null) {
        soma += l.custoPlanos
        temCusto = true
      }
    }
    return temCusto ? soma : null
  }, [filtradas])

  /** Nome da obra escolhida no filtro (para a folha e o Excel). */
  const nomeObraFiltro = obraFiltro ? obras.find((o) => o.id === obraFiltro)?.nome || SEM_OBRA : ''

  /** Soma dos custos de OS (coluna própria na folha impressa). */
  const totalOsGeral = useMemo(() => {
    let soma = 0
    let temCusto = false
    for (const l of filtradas) {
      if (l.custoOS != null) {
        soma += l.custoOS
        temCusto = true
      }
    }
    return temCusto ? soma : null
  }, [filtradas])

  const exportarXlsx = () => {
    if (filtradas.length === 0) return
    const emitidoEm = dataHoraBR(new Date().toISOString())
    const filtroTxt = [
      obraFiltro ? `obra: ${nomeObraFiltro}` : '',
      busca.trim() ? `busca: "${busca.trim()}"` : '',
    ]
      .filter(Boolean)
      .join(' · ')

    const cabecalho = [
      'Código',
      'Equipamento',
      'Classe',
      'Obra atual',
      'OS (abertas)',
      'OS (concluídas)',
      'OS (total)',
      'Custo total (R$)',
      'Custo planos (R$)',
      'Aquisição (R$)',
      'Última OS',
    ]
    const linhasXlsx: ValorCel[][] = filtradas.map((l) => [
      l.ativo.codigo_caf || '',
      l.ativo.descricao,
      l.ativo.classe,
      l.obraNome,
      l.qtdAbertas,
      l.qtdConcluidas,
      l.qtdOS,
      l.custoTotal != null ? l.custoTotal : '—',
      l.custoPlanos != null ? l.custoPlanos : '—',
      l.ativo.valor_aquisicao != null ? l.ativo.valor_aquisicao : '—',
      l.ultimaOSem ? dataHoraBR(l.ultimaOSem) : '—',
    ])
    // TOTAL geral: soma dos custos exibidos ('' quando nenhum custo — nada de zero inventado);
    // custoTotal já inclui OS + planos; desdobramento dos planos na coluna própria
    linhasXlsx.push([
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      '',
      totalGeral != null ? totalGeral : '',
      totalPlanosGeral != null ? totalPlanosGeral : '',
      '',
      '',
    ])

    baixarXlsxPlanner(
      `resumo-custos-equipamentos-${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Resumo de custos por equipamento',
      cabecalho,
      linhasXlsx,
      'Resumo de custos',
      `Emitido em ${emitidoEm} — Planner Engenharia${filtroTxt ? ` · ${filtroTxt}` : ''}`,
    )
  }

  /** Exporta em PDF reusando a folha #impressao-resumo-custos: coloca a classe
   *  de isolamento no body, abre o diálogo de impressão do navegador (aí o
   *  usuário escolhe "Salvar como PDF") e limpa no afterprint. Mesmo gate e
   *  mesmo aviso de "Nada para exportar" do Excel. */
  const exportarPdf = () => {
    if (filtradas.length === 0) return
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    imprimirFolhaResumoCustos()
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Consolidação dos custos de manutenção por equipamento: soma dos custos registrados nas
        ordens de serviço (campo "Custo" da OS) e nos planos de manutenção (campo "Custo (R$)" do
        plano — peças/serviço que não viraram OS). Aquisição exibida como referência. Somente
        leitura — para editar um custo, abra a OS ou o plano na aba Manutenção.
      </p>

      <CartaoEquip>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Rotulo htmlFor="resumo-custos-busca">Buscar</Rotulo>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="resumo-custos-busca"
                type="search"
                className={`${inputCls} pl-9`}
                placeholder="Nome ou código do equipamento…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Rotulo htmlFor="resumo-custos-obra">Obra</Rotulo>
            <select
              id="resumo-custos-obra"
              className={inputCls}
              value={obraFiltro}
              onChange={(e) => setObraFiltro(e.target.value)}
            >
              <option value="">Todas</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo ? `${o.codigo} — ${o.nome}` : o.nome}
                </option>
              ))}
              <option value="__semobra__">{SEM_OBRA}</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              size="sm"
              variant="outline"
              className="min-h-9 w-full sm:ml-auto sm:w-auto"
              disabled={filtradas.length === 0}
              title={filtradas.length === 0 ? 'Nada para exportar' : undefined}
              onClick={exportarXlsx}
            >
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" /> Exportar (.xlsx)
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="min-h-9 w-full sm:w-auto"
              disabled={filtradas.length === 0}
              title={filtradas.length === 0 ? 'Nada para exportar' : undefined}
              onClick={exportarPdf}
            >
              <FileDown className="mr-1.5 h-4 w-4" aria-hidden="true" /> Exportar PDF
            </Button>
          </div>
          {/* Período do gráfico: data de criação da OS/plano (não afeta a tabela
              nem as exportações — mesmo padrão da aba Manutenção) */}
          <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div>
              <label
                htmlFor="resumo-custos-periodo-de"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Período do gráfico — De
              </label>
              <input
                id="resumo-custos-periodo-de"
                type="date"
                className={inputCls}
                value={periodoDe}
                onChange={(e) => setPeriodoDe(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="resumo-custos-periodo-ate"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Até
              </label>
              <input
                id="resumo-custos-periodo-ate"
                type="date"
                className={inputCls}
                value={periodoAte}
                onChange={(e) => setPeriodoAte(e.target.value)}
              />
            </div>
            {periodoAtivo && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setPeriodoDe('')
                  setPeriodoAte('')
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Limpar período
              </Button>
            )}
          </div>
        </div>
      </CartaoEquip>
      {filtradas.length === 0 && linhas.length > 0 && (
        <p className="mt-2 text-xs text-slate-500" role="status">
          Nada para exportar com os filtros atuais.
        </p>
      )}

      {/* Assinatura a risco no ato da impressão (EFÊMERA — nada vai ao banco). */}
      {filtradas.length > 0 && (
        <section aria-label="Assinatura do resumo de custos" className="print:hidden">
          <AssinaturaRascunho
            papel="Responsável pelo resumo de custos"
            podeAssinar={podeAssinarImpressao}
            avisoSemAlcada="Sem alçada de gravação em Equipamentos: você pode imprimir o resumo, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinaturaRascunho}
          />
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {filtradas.length} equipamento{filtradas.length === 1 ? '' : 's'}
          {linhas.length !== filtradas.length && ` (de ${linhas.length})`}
        </p>
      </div>

      {/* Gráfico de custos por obra — somente leitura, deriva das MESMAS linhas
          filtradas da tabela com o recorte de período do gráfico (De/Até). O
          período afeta SÓ o gráfico: a tabela, o Excel e o PDF seguem com
          `filtradas` (recorte por obra + busca de hoje), como na Manutenção. */}
      <GraficoCustosPorObra
        linhas={filtradasGrafico}
        obraFiltroNome={nomeObraFiltro}
        busca={busca.trim()}
        periodo={{ de: periodoDe, ate: periodoAte }}
      />

      {filtradas.length === 0 ? (
        <Vazio>
          {linhas.length === 0
            ? 'Nenhum equipamento cadastrado.'
            : 'Nenhum equipamento para os filtros aplicados.'}
        </Vazio>
      ) : (
        <CartaoEquip className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Resumo de custos por equipamento</caption>
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <th scope="col" className="px-4 py-2">
                    Equipamento
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Classe
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Obra atual
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    OS (abertas)
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    OS (concluídas)
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    OS (total)
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Custo total
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Custo planos
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Aquisição
                  </th>
                  <th scope="col" className="px-4 py-2 text-right">
                    Última OS
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((l) => (
                  <tr key={l.ativo.id} className="border-b last:border-0">
                    <td className="px-4 py-2">
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {l.ativo.codigo_caf || '—'}
                      </span>{' '}
                      <span className="font-medium text-slate-800">{l.ativo.descricao}</span>
                    </td>
                    <td className="px-4 py-2">{l.ativo.classe}</td>
                    <td className="px-4 py-2">{l.obraNome}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{l.qtdAbertas}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{l.qtdConcluidas}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{l.qtdOS}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums">
                      {l.custoTotal != null ? moedaBR(l.custoTotal) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.custoPlanos != null ? moedaBR(l.custoPlanos) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {l.ativo.valor_aquisicao != null ? moedaBR(l.ativo.valor_aquisicao) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right text-xs text-slate-600">
                      {l.ultimaOSem ? dataHoraBR(l.ultimaOSem) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <td className="px-4 py-2" colSpan={6}>
                    Total geral ({filtradas.length}{' '}
                    {filtradas.length === 1 ? 'equipamento' : 'equipamentos'})
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {totalGeral != null ? moedaBR(totalGeral) : '—'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {totalPlanosGeral != null ? moedaBR(totalPlanosGeral) : '—'}
                  </td>
                  <td colSpan={2} className="px-4 py-2 text-right font-mono tabular-nums">
                    {/* Aquisição não entra em soma — célula vazia, padrão da tabela */}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CartaoEquip>
      )}

      {/* Folha de impressão dedicada — print-only, fora da identidade escura da
          tela; só sai no papel quando o Exportar PDF isola o body. */}
      <FolhaResumoCustos
        linhas={filtradas}
        obraFiltroNome={nomeObraFiltro}
        busca={busca.trim()}
        totalOsGeral={totalOsGeral}
        totalPlanosGeral={totalPlanosGeral}
        totalGeral={totalGeral}
        assinatura={assinaturaRascunho}
        emitidoEm={dataHoraBR(new Date().toISOString())}
      />
    </div>
  )
}
