// Sub-aba "Resumo de custos" do módulo Equipamentos — consolidação POR
// EQUIPAMENTO: uma linha por ativo com a soma dos custos das suas OS
// (campo equip_os.custo, fonte única — o mesmo editado no DialogOS).
// Somente leitura: nenhuma escrita, nenhuma migration — tudo é agregação
// dos registros já existentes. A aba "Custos" irmã (AbaCustos.tsx) é a
// apropriação por obra/competência; esta complementa por ativo.
// Filtro "Tipo de custo" (v0.0.171): regras em tipoCusto.ts, compartilhadas
// pelo gráfico e pela folha impressa.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download, FileDown, Search, X } from 'lucide-react'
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
import { ROTULO_TIPO_CUSTO, custoDoTipo, type TipoCusto } from '@/components/equipamentos/tipoCusto'
import { DetalheCustosEquipamento } from '@/components/equipamentos/DetalheCustosEquipamento'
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
export type { LinhaCustoAtivo } from '@/components/equipamentos/tipoCusto'
import type { LinhaCustoAtivo } from '@/components/equipamentos/tipoCusto'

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

/** Some dois "custos opcionais" (null = sem custo) sem fabricar zero. */
function somarOpcionais(a: number | null, b: number | null): number | null {
  if (a == null && b == null) return null
  return (a ?? 0) + (b ?? 0)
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
  /** Tipo de custo ativo — define o valor da tabela, do gráfico e dos totais. */
  const [tipoCusto, setTipoCusto] = useState<TipoCusto>('todos')
  // período do GRÁFICO (data de criação da OS/plano) — não afeta a tabela nem
  // as exportações, mesmo padrão do gráfico da aba Manutenção
  const [periodoDe, setPeriodoDe] = useState('')
  const [periodoAte, setPeriodoAte] = useState('')
  /** Assinatura a risco desenhada na tela — EFÊMERA, só na folha impressa. */
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  /** Equipamento expandido (detalhamento de OS/planos) — um por vez. */
  const [expandido, setExpandido] = useState<string | null>(null)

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
    // padrão do pedido: maior custo DO TIPO escolhido primeiro; sem custo vai
    // para o fim (null nunca fabrica zero)
    return res.sort((a, b) => (custoDoTipo(b, tipoCusto) ?? -1) - (custoDoTipo(a, tipoCusto) ?? -1))
  }, [linhas, casaBuscaObra, tipoCusto])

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

  /** Mapa ativo.id → { os, planos } no recorte ATUAL: quando o período De/Até
   *  está ativo, o detalhe usa o MESMO recorte do gráfico (data de criação da
   *  OS/plano); sem período, tudo dos filtros obra+busca. Reuso total — as
   *  listas já carregadas pela aba, nunca nova query por linha. */
  const detalhesPorAtivo = useMemo(() => {
    const map = new Map<string, { os: OrdemServico[]; planos: PlanoManutencao[] }>()
    const agrupar = (lista: (OrdemServico | PlanoManutencao)[]) => {
      for (const r of lista) {
        if (!r.ativo) continue
        let item = map.get(r.ativo)
        if (!item) {
          item = { os: [], planos: [] }
          map.set(r.ativo, item)
        }
        if ('numero' in r) item.os.push(r as OrdemServico)
        else item.planos.push(r as PlanoManutencao)
      }
    }
    agrupar(periodoAtivo ? osPeriodo : os)
    agrupar(periodoAtivo ? planosPeriodo : planos)
    return map
  }, [os, planos, osPeriodo, planosPeriodo, periodoAtivo])

  /** Soma da coluna de custo no TIPO escolhido (null = ninguém tem custo). */
  const totalDoTipo = useMemo(() => {
    let soma = 0
    let temCusto = false
    for (const l of filtradas) {
      const c = custoDoTipo(l, tipoCusto)
      if (c != null) {
        soma += c
        temCusto = true
      }
    }
    return temCusto ? soma : null
  }, [filtradas, tipoCusto])

  /** TOTAL da tabela/folha: quando o tipo altera o significado da coluna,
   *  ele é a soma do tipo; senão, o comportamento atual (OS + planos). */
  const totalGeral = totalDoTipo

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

  /** Nome da obra escolhida no filtro (para a folha e o Excel). */
  const nomeObraFiltro = obraFiltro ? obras.find((o) => o.id === obraFiltro)?.nome || SEM_OBRA : ''

  const exportarXlsx = () => {
    if (filtradas.length === 0) return
    const emitidoEm = dataHoraBR(new Date().toISOString())
    const filtroTxt = [
      obraFiltro ? `obra: ${nomeObraFiltro}` : '',
      busca.trim() ? `busca: "${busca.trim()}"` : '',
      tipoCusto !== 'todos' ? `tipo de custo: ${ROTULO_TIPO_CUSTO[tipoCusto]}` : '',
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
      rotuloColunaCusto(tipoCusto),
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
      custoDoTipo(l, tipoCusto) != null ? (custoDoTipo(l, tipoCusto) as number) : '—',
      l.custoPlanos != null ? l.custoPlanos : '—',
      l.ativo.valor_aquisicao != null ? l.ativo.valor_aquisicao : '—',
      l.ultimaOSem ? dataHoraBR(l.ultimaOSem) : '—',
    ])
    // TOTAL geral: soma dos custos exibidos ('' quando nenhum custo — nada de
    // zero inventado); segue a regra do tipo escolhido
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
          <div>
            <Rotulo htmlFor="resumo-custos-tipo">Tipo de custo</Rotulo>
            <select
              id="resumo-custos-tipo"
              className={inputCls}
              value={tipoCusto}
              onChange={(e) => setTipoCusto(e.target.value as TipoCusto)}
            >
              {(Object.keys(ROTULO_TIPO_CUSTO) as TipoCusto[]).map((t) => (
                <option key={t} value={t}>
                  {ROTULO_TIPO_CUSTO[t]}
                </option>
              ))}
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
          filtradas da tabela com o recorte de período do gráfico (De/Até) e o
          MESMO tipo de custo do filtro. O período afeta SÓ o gráfico: a tabela,
          o Excel e o PDF seguem com `filtradas` (recorte por obra + busca de
          hoje), como na Manutenção. */}
      <GraficoCustosPorObra
        linhas={filtradasGrafico}
        obraFiltroNome={nomeObraFiltro}
        busca={busca.trim()}
        periodo={{ de: periodoDe, ate: periodoAte }}
        tipoCusto={tipoCusto}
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
                    {rotuloColunaCusto(tipoCusto)}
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
                {filtradas.map((l) => {
                  const aberto = expandido === l.ativo.id
                  const detalhe = detalhesPorAtivo.get(l.ativo.id) || { os: [], planos: [] }
                  return (
                    <Fragment key={l.ativo.id}>
                      <tr
                        className={`cursor-pointer border-b transition-colors hover:bg-blue-50/60 ${
                          aberto ? 'bg-blue-50/80' : ''
                        } last:border-0`}
                        aria-expanded={aberto}
                        onClick={() => setExpandido(aberto ? null : l.ativo.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setExpandido(aberto ? null : l.ativo.id)
                          }
                        }}
                        tabIndex={0}
                        role="button"
                        aria-label={`Detalhamento de OS e planos de ${l.ativo.descricao}`}
                      >
                        <td className="px-4 py-2">
                          <span className="mr-1.5 inline-flex items-center">
                            {aberto ? (
                              <ChevronDown className="h-4 w-4 text-blue-700" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                            )}
                          </span>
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
                          {renderCusto(custoDoTipo(l, tipoCusto))}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">
                          {renderCusto(l.custoPlanos)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">
                          {renderCusto(l.ativo.valor_aquisicao ?? null)}
                        </td>
                        <td className="px-4 py-2 text-right text-xs text-slate-600">
                          {l.ultimaOSem ? dataHoraBR(l.ultimaOSem) : '—'}
                        </td>
                      </tr>
                      {aberto && (
                        <tr className="border-b bg-slate-50/50" aria-hidden={false}>
                          <td colSpan={10} className="p-0">
                            <DetalheCustosEquipamento
                              os={detalhe.os}
                              planos={detalhe.planos}
                              tipoCusto={tipoCusto}
                              periodoAtivo={periodoAtivo}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <td className="px-4 py-2" colSpan={6}>
                    Total geral ({filtradas.length}{' '}
                    {filtradas.length === 1 ? 'equipamento' : 'equipamentos'})
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {renderCusto(totalGeral)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {renderCusto(totalPlanosGeral)}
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
        tipoCusto={tipoCusto}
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

/** Rótulo da coluna de custo da tabela/Excel conforme o tipo escolhido. */
function rotuloColunaCusto(tipo: TipoCusto): string {
  if (tipo === 'todos') return 'Custo total (R$)'
  if (tipo === 'os') return 'Custo OS (R$)'
  if (tipo === 'planos') return 'Custo planos (R$)'
  return 'Aquisição (R$)'
}

/** Custo opcional em moeda pt-BR; null vira '—' (nunca fabrica zero). */
function renderCusto(v: number | null): string {
  return v != null ? moedaBR(v) : '—'
}
