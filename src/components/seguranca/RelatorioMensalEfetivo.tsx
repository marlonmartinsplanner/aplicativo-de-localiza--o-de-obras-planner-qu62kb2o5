/**
 * RelatorioMensalEfetivo — relatório MENSAL de presenças do efetivo (aba
 * Efetivo, SST): consolida os lançamentos diários de sst_efetivo_presencas
 * num mês, com totais por obra e por colaborador, taxa de presença e
 * exportação .xlsx (padrão Planner) e folha de impressão isolada em PDF.
 * Somente LEITURA — nada é gravado; a assinatura a risco é efêmera.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { dataBR, hojeISO } from '@/services/seguranca'
import {
  consolidarMes,
  listarPresencasMes,
  type ConsolidacaoMes,
  type RegistroPresencas,
} from '@/services/efetivoPresencasMes'
import { baixarXlsxPlannerAbas } from '@/lib/exportarXlsxPlanner'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { CartaoEquip, Carregando, inputCls } from './uiSst'
import { ImpressaoRelatorioMensalEfetivo } from './ImpressaoRelatorioMensalEfetivo'
import { PainelAlertasFaltas, CRITERIOS_ALERTA } from './PainelAlertasFaltas'
import {
  alertasFaltasRecorrentes,
  type AlertaFaltaRecorrente,
} from '@/services/efetivoPresencasMes'

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1).replace('.', ',')}%`)

function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const nomes = [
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
  if (!a || !m || m < 1 || m > 12) return mes
  return `${nomes[m - 1]} de ${a}`
}

function exportarXlsx(
  cons: ConsolidacaoMes,
  mes: string,
  obraNome: string,
  alertas: AlertaFaltaRecorrente[],
) {
  const subtitulo = `Período: ${rotuloMes(mes)} · Obra: ${obraNome} · Emitido em ${new Date().toLocaleString('pt-BR')}`
  const abas = [
    {
      nomeAba: 'Resumo',
      titulo: `Relatório mensal de efetivo — Resumo (${rotuloMes(mes)})`,
      subtitulo,
      cabecalho: [
        'Indicador',
        'Dias lançados',
        'Previstos',
        'Presenças',
        'Faltas',
        'Atestados',
        'Saídas',
        'Atrasos',
        'Taxa de presença (%)',
      ],
      linhas: [
        [
          'Geral',
          cons.geral.lancamentos,
          cons.geral.previstos,
          cons.geral.presencas,
          cons.geral.faltas,
          cons.geral.atestados,
          cons.geral.saidas,
          cons.geral.atrasos,
          cons.geral.taxaPct === null ? '—' : Math.round(cons.geral.taxaPct * 10) / 10,
        ],
      ],
    },
    {
      nomeAba: 'Por obra',
      titulo: `Relatório mensal de efetivo — Por obra (${rotuloMes(mes)})`,
      subtitulo,
      cabecalho: [
        'Obra',
        'Dias lançados',
        'Previstos',
        'Presenças',
        'Faltas',
        'Atestados',
        'Saídas',
        'Atrasos',
        'Taxa de presença (%)',
      ],
      linhas: cons.porObra.map((o) => [
        o.obraNome,
        o.totais.lancamentos,
        o.totais.previstos,
        o.totais.presencas,
        o.totais.faltas,
        o.totais.atestados,
        o.totais.saidas,
        o.totais.atrasos,
        o.totais.taxaPct === null ? '—' : Math.round(o.totais.taxaPct * 10) / 10,
      ]),
    },
    {
      nomeAba: 'Por colaborador',
      titulo: `Relatório mensal de efetivo — Por colaborador (${rotuloMes(mes)})`,
      subtitulo,
      cabecalho: [
        'Colaborador',
        'Função',
        'Empresa',
        'Dias lançados',
        'Presenças',
        'Faltas',
        'Atestados',
        'Saídas',
        'Atrasos',
        'Taxa de presença (%)',
      ],
      linhas: cons.porColaborador.map((c) => [
        c.nome,
        c.funcao || '—',
        c.empresa || '—',
        c.diasLancados,
        c.totais.presencas,
        c.totais.faltas,
        c.totais.atestados,
        c.totais.saidas,
        c.totais.atrasos,
        c.totais.taxaPct === null ? '—' : Math.round(c.totais.taxaPct * 10) / 10,
      ]),
    },
    {
      nomeAba: 'Alertas de faltas',
      titulo: `Relatório mensal de efetivo — Alertas de faltas recorrentes (${rotuloMes(mes)})`,
      subtitulo: subtitulo + ' · ' + CRITERIOS_ALERTA,
      cabecalho: [
        'Colaborador',
        'Função',
        'Empresa',
        'Obras',
        'Faltas',
        'Atestados',
        'Total de ausências',
        'Motivo do alerta',
      ],
      linhas: alertas.map((a) => [
        a.nome,
        a.funcao || '—',
        a.empresa || '—',
        a.obras.join(', ') || '—',
        a.faltas,
        a.atestados,
        a.totalAusencias,
        motivoAlerta(a),
      ]),
    },
  ]
  baixarXlsxPlannerAbas(`relatorio-mensal-efetivo-${mes}.xlsx`, abas)
  toast({ title: 'Planilha exportada', description: `relatorio-mensal-efetivo-${mes}.xlsx` })
}

/** Descrição dos motivos do alerta para Excel e PDF. */
function motivoAlerta(a: AlertaFaltaRecorrente): string {
  const m: string[] = []
  if (a.motivoMensal) m.push(`${a.totalAusencias} ausências no mês`)
  if (a.motivoSequencia)
    m.push(
      `${a.maiorSequencia} ausências seguidas (${a.datasSequencia.map((d) => dataBR(d)).join(', ')})`,
    )
  return m.join(' · ')
}

type OrdemColab = 'faltas' | 'nome'

export default function RelatorioMensalEfetivo() {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const podeAssinar = podeGravar(nivel('Segurança'))

  const [mes, setMes] = useState(hojeISO().slice(0, 7))
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [obraFiltro, setObraFiltro] = useState('')
  const [registros, setRegistros] = useState<RegistroPresencas[]>([])
  const [carregando, setCarregando] = useState(true)
  const [ordem, setOrdem] = useState<OrdemColab>('faltas')
  const [assinatura, setAssinatura] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [regs, obrasLista] = await Promise.all([
        listarPresencasMes(mes),
        import('@/services/obras').then((m) => m.listarObras()),
      ])
      setRegistros(regs)
      setObras(obrasLista.map((o) => ({ id: o.id, nome: o.nome })))
    } catch (e) {
      toast({
        title: 'Erro ao carregar lançamentos do mês',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [mes])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const cons = useMemo(
    () => consolidarMes(registros, mes, obraFiltro),
    [registros, mes, obraFiltro],
  )

  const alertas = useMemo(
    () => alertasFaltasRecorrentes(registros, mes, obraFiltro || undefined),
    [registros, mes, obraFiltro],
  )

  const colabOrdenado = useMemo(() => {
    const lista = [...cons.porColaborador]
    if (ordem === 'nome') return lista.sort((a, b) => a.nome.localeCompare(b.nome))
    return lista.sort(
      (a, b) =>
        b.totais.faltas + b.totais.atestados - (a.totais.faltas + a.totais.atestados) ||
        a.nome.localeCompare(b.nome),
    )
  }, [cons.porColaborador, ordem])

  const obraNome = obraFiltro
    ? obras.find((o) => o.id === obraFiltro)?.nome || '—'
    : 'Todas as obras'
  const responsavel = usuario?.name || usuario?.email || ''

  const imprimir = () => {
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    // Padrão ComparativoMetasObras/ListaPresencasEfetivo: isola a folha no body
    // (classe própria) e limpa no afterprint — sem isso sai a página inteira.
    const body = document.body
    body.classList.add('so-rel-efetivo-mes')
    const limpar = () => {
      body.classList.remove('so-rel-efetivo-mes')
      window.removeEventListener('afterprint', limpar)
    }
    window.addEventListener('afterprint', limpar)
    window.print()
    // Chrome dispara afterprint; Safari/older não — fallback.
    window.setTimeout(limpar, 1500)
  }

  if (carregando) return <Carregando />

  const semDados = cons.geral.lancamentos === 0

  return (
    <div className="space-y-4">
      <CartaoEquip
        titulo="Relatório mensal de efetivo — presenças e faltas"
        acao={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={imprimir}
              disabled={semDados}
              className="border-slate-300"
            >
              Exportar PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => exportarXlsx(cons, mes, obraNome, alertas)}
              disabled={semDados}
              className="border-blue-700 text-blue-700"
            >
              Exportar Excel
            </Button>
          </div>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="rel-mes">Mês de referência</Label>
            <Input
              id="rel-mes"
              type="month"
              value={mes}
              onChange={(e) => {
                setMes(e.target.value || hojeISO().slice(0, 7))
                setAssinatura('')
              }}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="rel-obra">Obra</Label>
            <select
              id="rel-obra"
              value={obraFiltro}
              onChange={(e) => setObraFiltro(e.target.value)}
              className={inputCls + ' mt-1'}
            >
              <option value="">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <p className="text-xs text-slate-600">
              {cons.geral.lancamentos}{' '}
              {cons.geral.lancamentos === 1 ? 'dia lançado' : 'dias lançados'} no período
              {obraFiltro ? ' nesta obra' : ' (todas as obras)'}.
            </p>
          </div>
        </div>

        {/* Resumo do mês — mesma semântica dos totais do dia */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { t: 'Previstos', v: cons.geral.previstos, cor: 'text-slate-800' },
            { t: 'Presenças', v: cons.geral.presencas, cor: 'text-green-700' },
            {
              t: 'Faltas',
              v: cons.geral.faltas,
              cor: 'text-red-700',
            },
            { t: 'Atestados', v: cons.geral.atestados, cor: 'text-amber-700' },
            { t: 'Saídas', v: cons.geral.saidas, cor: 'text-violet-700' },
            { t: 'Atrasos', v: cons.geral.atrasos, cor: 'text-yellow-700' },
          ].map((k) => (
            <div key={k.t} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {k.t}
              </p>
              <p className={'text-lg font-bold ' + k.cor}>{k.v}</p>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Taxa de presença
            </p>
            <p className="text-lg font-bold text-blue-700">{pct(cons.geral.taxaPct)}</p>
          </div>
          <p className="text-xs text-slate-500">
            Presenças (com atrasos) ÷ previstos lançados no período. Dias previstos no mês:{' '}
            {diasNoMes(mes)} · lançados: {cons.geral.lancamentos}.
          </p>
        </div>
      </CartaoEquip>

      {/* Por obra */}
      <CartaoEquip titulo="Totais por obra">
        <div className="overflow-x-auto rounded border border-slate-200">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="sr-only">Totais do mês por obra</caption>
            <thead>
              <tr className="border-b bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-2 py-1.5">
                  Obra
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Dias lançados
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Previstos
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Presenças
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Faltas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atestados
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Saídas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atrasos
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Taxa
                </th>
              </tr>
            </thead>
            <tbody>
              {cons.porObra.map((o) => (
                <tr key={o.obraId} className="border-b border-slate-100">
                  <th scope="row" className="px-2 py-1.5 text-left font-medium text-slate-800">
                    {o.obraNome}
                  </th>
                  <td className="px-2 py-1.5 text-center">{o.totais.lancamentos}</td>
                  <td className="px-2 py-1.5 text-center">{o.totais.previstos}</td>
                  <td className="px-2 py-1.5 text-center font-semibold text-green-700">
                    {o.totais.presencas}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-red-700">
                    {o.totais.faltas}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-amber-700">
                    {o.totais.atestados}
                  </td>
                  <td className="px-2 py-1.5 text-center">{o.totais.saidas}</td>
                  <td className="px-2 py-1.5 text-center">{o.totais.atrasos}</td>
                  <td className="px-2 py-1.5 text-center font-semibold text-blue-700">
                    {pct(o.totais.taxaPct)}
                  </td>
                </tr>
              ))}
              {cons.porObra.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-2 py-4 text-center text-sm text-slate-500">
                    Nenhum lançamento em {rotuloMes(mes)} para o recorte escolhido.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CartaoEquip>

      {/* Alertas de faltas recorrentes — mesmo recorte (mês + obra), só leitura */}
      <PainelAlertasFaltas registros={registros} obras={obras} mes={mes} obraFiltro={obraFiltro} />

      {/* Por colaborador */}
      <CartaoEquip
        titulo="Totais por colaborador"
        acao={
          <div className="flex items-center gap-2">
            <Label htmlFor="rel-ordem" className="text-xs text-slate-600">
              Ordenar por
            </Label>
            <select
              id="rel-ordem"
              value={ordem}
              onChange={(e) => setOrdem(e.target.value as OrdemColab)}
              className={inputCls + ' h-8 w-40 text-xs'}
            >
              <option value="faltas">Mais faltas (+ atestados)</option>
              <option value="nome">Nome (A–Z)</option>
            </select>
          </div>
        }
      >
        <div className="max-h-[28rem] overflow-y-auto rounded border border-slate-200">
          <table className="w-full min-w-[760px] text-sm">
            <caption className="sr-only">Totais do mês por colaborador</caption>
            <thead>
              <tr className="border-b bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="sticky left-0 z-10 bg-slate-100 px-2 py-1.5">
                  Colaborador
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Função
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Empresa
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Dias lançados
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Presenças
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Faltas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atestados
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Saídas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atrasos
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Taxa
                </th>
              </tr>
            </thead>
            <tbody>
              {colabOrdenado.map((c) => (
                <tr key={c.chave} className="border-b border-slate-100">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-2 py-1.5 text-left font-medium text-slate-800"
                  >
                    {c.nome}
                  </th>
                  <td className="px-2 py-1.5 text-slate-600">{c.funcao || '—'}</td>
                  <td className="px-2 py-1.5 text-slate-600">{c.empresa || '—'}</td>
                  <td className="px-2 py-1.5 text-center">{c.diasLancados}</td>
                  <td className="px-2 py-1.5 text-center font-semibold text-green-700">
                    {c.totais.presencas}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-red-700">
                    {c.totais.faltas}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-amber-700">
                    {c.totais.atestados}
                  </td>
                  <td className="px-2 py-1.5 text-center">{c.totais.saidas}</td>
                  <td className="px-2 py-1.5 text-center">{c.totais.atrasos}</td>
                  <td className="px-2 py-1.5 text-center font-semibold text-blue-700">
                    {pct(c.totais.taxaPct)}
                  </td>
                </tr>
              ))}
              {colabOrdenado.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-2 py-4 text-center text-sm text-slate-500">
                    Nenhum colaborador lançado em {rotuloMes(mes)} para o recorte escolhido.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CartaoEquip>

      {/* Assinatura a risco — efêmera, só na impressão; relatório é leitura. */}
      <section aria-label="Assinatura do relatório mensal" className="print:hidden">
        <div className="rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm">
          <p className="mb-2 text-sm font-semibold text-slate-800">Assinatura na folha impressa</p>
          <AssinaturaRascunho
            papel="Responsável pelo relatório mensal"
            podeAssinar={podeAssinar}
            avisoSemAlcada="Sem alçada de gravação em Segurança: você pode consultar e exportar o relatório, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinatura}
          />
        </div>
      </section>

      <ImpressaoRelatorioMensalEfetivo
        mes={mes}
        obraNome={obraNome}
        cons={cons}
        colabOrdenado={colabOrdenado}
        alertas={alertas}
        assinatura={assinatura}
        responsavel={responsavel}
      />
    </div>
  )
}

function diasNoMes(mes: string): number {
  const [y, m] = mes.split('-').map(Number)
  if (!y || !m) return 0
  return new Date(y, m, 0).getDate()
}
