/** AbaDashboard — seção "Comparativo de metas entre obras": uma linha por obra,
 *  uma coluna por KPI (TF, TG, ocorrências, dias perdidos, inspeções, DDS,
 *  treinamentos), cada célula "realizado / meta" com o MESMO semáforo dos
 *  cartões. A agregação por obra vive em src/services/comparativoMetasSst.ts
 *  (mesmas fontes dos cartões; nenhum dado novo no banco). Folha de impressão
 *  própria (#impressao-comparativo-metas) isolada no papel como as demais
 *  folhas do app, com logo Planner e assinatura a risco EFÊMERA
 *  (AssinaturaRascunho — nada é gravado). */
import { useMemo, useState } from 'react'
import { FileDown, Printer, Sheet } from 'lucide-react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { toast } from '@/hooks/use-toast'
import type { MetaSst } from '@/services/metasSst'
import {
  KPIS_COMPARATIVO,
  linhasComparativo,
  rotuloPeriodoComparativo,
  evolucaoKpiComparativo,
  type DadosComparativo,
  type ChaveKpi,
  type LinhaComparativo,
  type PontoEvolucao,
} from '@/services/comparativoMetasSst'
import {
  statusMeta,
  COR_STATUS,
  ROTULO_STATUS,
  ROTULO_FOLHA_STATUS,
  type StatusMeta,
} from './statusMeta'
import { CartaoEquip, numeroBR, dataBR } from './uiSst'
import { exportarComparativoExcel } from './exportarComparativoExcel'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { hojeISO } from '@/services/seguranca3'
import { useAuth } from '@/contexts/AuthContext'
import { AZUL_SST, VERDE_SST, VERMELHO_SST } from './uiSst'

/** Estilo do tooltip de recharts — mesmo visual dos gráficos do AbaDashboard. */
const tooltipCls = {
  contentStyle: {
    background: '#0f172a',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: '#fff' },
  itemStyle: { color: '#e2e8f0' },
}

/** Pior status da linha (obra) entre as células com realizados e metas. */
function statusDaLinha(linha: LinhaComparativo): StatusMeta | null {
  const sts = linha.celulas
    .filter((c) => c.meta != null && c.realizado != null)
    .map((c) => statusMeta(c.realizado!, c.meta!, c.kpi.menorEhMelhor))
  if (sts.length === 0) return null
  if (sts.includes('critico')) return 'critico'
  if (sts.includes('atencao')) return 'atencao'
  return 'ok'
}

function fmtCelula(v: number | null): string {
  if (v === null) return '—'
  return numeroBR(v, v % 1 !== 0 ? 2 : 0)
}

interface Props {
  dados: DadosComparativo
  /** Mesmo gate da folha #impressao-dashboard-sst (podeGravar em Segurança). */
  podeAssinar: boolean
}

export default function SecaoComparativoMetas({ dados, podeAssinar }: Props) {
  const { usuario } = useAuth()
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')

  const linhas = useMemo(() => linhasComparativo(dados), [dados])

  // ----- Gráfico de evolução do KPI escolhido (mesmas fontes dos cartões) -----
  const [kpiGrafico, setKpiGrafico] = useState<ChaveKpi>('tf')
  // Escopo do gráfico: 'todas' (agregado, comportamento original) ou id de obra.
  const [obraGrafico, setObraGrafico] = useState('todas')
  const serieGrafico = useMemo(
    () => evolucaoKpiComparativo(dados, kpiGrafico, obraGrafico),
    [dados, kpiGrafico, obraGrafico],
  )
  const kpiAtual = KPIS_COMPARATIVO.find((k) => k.chave === kpiGrafico) || KPIS_COMPARATIVO[0]
  const obrasGrafico = useMemo(
    () => [...dados.obras].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [dados.obras],
  )
  const obraEscolhida =
    obraGrafico === 'todas' ? null : obrasGrafico.find((o) => o.id === obraGrafico)
  const nomeObraGrafico = obraEscolhida?.nome || 'Obra'
  const pontosComMeta = serieGrafico.some((p) => p.meta != null)
  const temRealizado = serieGrafico.some((p) => p.realizado != null)
  /** Aviso quando o gráfico escolhido não tem meta no ano (com obra própria
   *  ou sem, a regra metaAplicável já decidiu a linha de referência). */
  const avisoSemMetaGrafico = pontosComMeta
    ? ''
    : obraEscolhida
      ? `${nomeObraGrafico} sem meta em ${dados.ano}: o gráfico mostra apenas o realizado.`
      : `Sem meta cadastrada para ${dados.ano}: o gráfico mostra apenas o realizado.`
  const escopoGrafico = obraEscolhida ? `obra ${nomeObraGrafico}` : 'todas as obras do filtro'
  /** recharts não desenha null; para a linha “Realizado” existir sempre, o
   *  ponto sem valor vira ausente (conectNullType mantém o traço contínuo). */
  const pontos: (PontoEvolucao & { realizadoNum: number | null })[] = serieGrafico.map((p) => ({
    ...p,
    realizadoNum: p.realizado,
  }))

  /** Coloca a classe de isolamento no body e imprime; remove no afterprint
   *  (fallback: timer, para navegadores sem afterprint). */
  const imprimirComparativo = () => {
    const body = document.body
    body.classList.add('so-comparativo')
    const limpar = () => {
      body.classList.remove('so-comparativo')
      window.removeEventListener('afterprint', limpar)
    }
    window.addEventListener('afterprint', limpar)
    window.print()
    // Chrome dispara afterprint; Safari/older não — fallback.
    window.setTimeout(limpar, 1500)
  }
  const rotuloPeriodo = rotuloPeriodoComparativo(dados.mes, dados.ano)
  const responsavel = usuario?.name || usuario?.email || '—'

  const temMetaGeral = dados.metas.some((m) => Number(m.ano) === Number(dados.ano) && !m.obra)
  const comStatus = linhas.filter((l) => statusDaLinha(l) !== null).length

  const temAlgumaMeta = linhas.some((l) => l.celulas.some((c) => c.meta != null))

  /** Exporta para .xlsx os MESMOS valores exibidos na tabela acima. Sem nenhuma
   *  meta no ano, avisa com toast em vez de baixar arquivo vazio. */
  const semMetaAviso = () => {
    toast({
      title: 'Nada para exportar',
      description: `Nenhuma meta cadastrada para ${dados.ano}: use o botão “Metas” para cadastrar antes de exportar.`,
      variant: 'destructive',
    })
  }

  const exportar = () => {
    if (!temAlgumaMeta || linhas.length === 0) {
      semMetaAviso()
      return
    }
    exportarComparativoExcel(linhas, dados.ano, dados.mes)
  }

  /** Exporta em PDF reusando a MESMA folha de impressão do comparativo
   *  (#impressao-comparativo-metas): coloca a classe de isolamento no body,
   *  abre o diálogo de impressão do navegador (aí o usuário escolhe
   *  "Salvar como PDF") e limpa no afterprint. Mesmo gate e mesmo aviso de
   *  "Nada para exportar" do Excel. */
  const exportarPdf = () => {
    if (!temAlgumaMeta || linhas.length === 0) {
      semMetaAviso()
      return
    }
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    imprimirComparativo()
  }

  return (
    <CartaoEquip titulo="Comparativo de metas entre obras">
      <p className="mb-2 text-xs text-slate-500">
        Realizado / meta por obra no período filtrado ({rotuloPeriodo}). Meta da célula = meta
        própria da obra quando cadastrada, senão a meta geral do ano
        {temMetaGeral ? '' : ' (nenhuma geral neste ano)'}. Obras com ★ têm meta própria.
      </p>

      {/* ----- Evolução mensal do KPI (gráfico de linhas) ----- */}
      <div className="mt-3 print:hidden">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label htmlFor="obra-evolucao" className="text-sm font-medium text-slate-700">
            Obra do gráfico
          </label>
          <select
            id="obra-evolucao"
            value={obraGrafico}
            onChange={(e) => setObraGrafico(e.target.value)}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
          >
            <option value="todas">Todas as obras (agregado)</option>
            {obrasGrafico.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
          <label htmlFor="kpi-evolucao" className="text-sm font-medium text-slate-700">
            KPI do gráfico de evolução
          </label>
          <select
            id="kpi-evolucao"
            value={kpiGrafico}
            onChange={(e) => setKpiGrafico(e.target.value as ChaveKpi)}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
          >
            {KPIS_COMPARATIVO.map((k) => (
              <option key={k.chave} value={k.chave}>
                {k.titulo}
              </option>
            ))}
          </select>
        </div>
        <div
          role="img"
          aria-label={`Gráfico de linhas: evolução de ${kpiAtual.titulo} mês a mês em ${dados.ano} (${escopoGrafico})`}
          className="h-64 w-full"
        >
          {linhas.length === 0 ? (
            <p className="flex h-full items-center justify-center text-sm text-slate-500">
              Nenhuma obra cadastrada.
            </p>
          ) : !temRealizado ? (
            <p className="flex h-full items-center justify-center text-sm text-slate-500">
              {obraEscolhida
                ? `Nenhum dado de ${kpiAtual.titulo.toLowerCase()} para ${nomeObraGrafico} no período filtrado.`
                : `Nenhum dado de ${kpiAtual.titulo.toLowerCase()} no período filtrado.`}
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pontos} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="rotulo"
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  {...tooltipCls}
                  labelFormatter={(_, pl) => pl?.[0]?.payload?.rotuloCompleto || ''}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="realizadoNum"
                  name="Realizado"
                  stroke={AZUL_SST}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                {pontosComMeta && (
                  <Line
                    type="monotone"
                    dataKey="meta"
                    name="Meta"
                    stroke={VERMELHO_SST}
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    dot={false}
                    connectNulls
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        {!pontosComMeta && <p className="mt-1 text-[11px] text-amber-700">{avisoSemMetaGrafico}</p>}
        <p className="mt-1 text-[11px] text-slate-500">
          {dados.mes === 'todos'
            ? `Cada ponto é o valor do mês no ano de ${dados.ano} (${escopoGrafico}).`
            : `Cada ponto é o acumulado de janeiro até o mês, com corte em ${Number(dados.mes)}/${dados.ano} (${escopoGrafico}).`}
          {kpiAtual.menorEhMelhor ? ' Menor é melhor.' : ' Maior é melhor.'}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <caption className="sr-only">
            Comparativo de realizado x meta dos KPIs de SST entre obras no período filtrado
          </caption>
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Obra
              </th>
              {KPIS_COMPARATIVO.map((k) => (
                <th
                  key={k.chave}
                  scope="col"
                  className="py-2 pr-3 text-right font-semibold"
                  title={k.titulo}
                >
                  {k.curto}
                </th>
              ))}
              <th scope="col" className="py-2 pr-3 text-right font-semibold">
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => {
              const st = statusDaLinha(linha)
              return (
                <tr key={linha.obra.id} className="border-b border-slate-100">
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-800">
                    <span aria-hidden="true" className={linha.temMetaPropria ? '' : 'opacity-0'}>
                      ★{' '}
                    </span>
                    <span className={linha.temMetaPropria ? '' : 'sr-only'}>
                      {linha.temMetaPropria ? 'com meta própria' : 'sem meta própria'}
                    </span>
                    {linha.obra.nome}
                  </th>
                  {linha.celulas.map((c) => {
                    const celSt =
                      c.meta != null && c.realizado != null
                        ? statusMeta(c.realizado, c.meta, c.kpi.menorEhMelhor)
                        : null
                    return (
                      <td
                        key={c.kpi.chave}
                        className="py-2 pr-3 text-right whitespace-nowrap"
                        style={celSt ? { color: COR_STATUS[celSt], fontWeight: 600 } : undefined}
                        title={
                          celSt
                            ? `${c.kpi.titulo}: realizado ${fmtCelula(c.realizado)} de ${fmtCelula(c.meta)} — ${ROTULO_STATUS[celSt]}`
                            : c.meta == null
                              ? `${c.kpi.titulo}: sem meta cadastrada`
                              : undefined
                        }
                      >
                        {c.meta == null ? (
                          <span className="text-slate-400">sem meta</span>
                        ) : (
                          <>
                            {fmtCelula(c.realizado)} / {fmtCelula(c.meta)}
                          </>
                        )}
                      </td>
                    )
                  })}
                  <td className="py-2 pr-3 text-right">
                    {st ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                        style={{ color: COR_STATUS[st], borderColor: COR_STATUS[st] }}
                        title={ROTULO_STATUS[st]}
                      >
                        ● {ROTULO_STATUS[st].split(' ')[0]}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
            {comStatus === 0 && linhas.length > 0 && (
              <tr>
                <td
                  colSpan={KPIS_COMPARATIVO.length + 2}
                  className="py-2 text-[11px] text-amber-700"
                >
                  Nenhuma meta cadastrada para {dados.ano}: todas as células mostram “sem meta”. Use
                  o botão “Metas” para cadastrar.
                </td>
              </tr>
            )}
            {linhas.length === 0 && (
              <tr>
                <td
                  colSpan={KPIS_COMPARATIVO.length + 2}
                  className="py-3 text-center text-sm text-slate-500"
                >
                  Nenhuma obra cadastrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] text-slate-500">
        ★ obra com meta própria · “realizado / meta” · verde na meta, amarelo até 20% de desvio,
        vermelho além · TF/TG/ocorrências/dias perdidos: menor é melhor; inspeções/DDS/treinamentos:
        maior é melhor.
      </p>

      {/* Assinatura a risco no ato da impressão (EFÊMERA — nada vai ao banco). */}
      <section aria-label="Assinatura do comparativo" className="mt-3 print:hidden">
        <AssinaturaRascunho
          papel="Responsável pelo comparativo de metas"
          podeAssinar={podeAssinar}
          avisoSemAlcada="Sem alçada de gravação em Segurança: você pode imprimir o comparativo, mas a área de assinatura sai em branco."
          aoDesenhar={setAssinaturaRascunho}
        />
        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={exportar}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Sheet size={16} aria-hidden="true" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={exportarPdf}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <FileDown size={16} aria-hidden="true" />
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={imprimirComparativo}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Printer size={16} aria-hidden="true" />
            Imprimir comparativo
          </button>
        </div>
      </section>

      {/* ---------------- Folha de impressão do comparativo ---------------- */}
      <div id="impressao-comparativo-metas" className="hidden print:block">
        <CabecalhoImpressao
          titulo="Comparativo de metas de SST entre obras"
          subtitulo={rotuloPeriodo}
        />
        <p className="mt-2 text-[11px] text-slate-700">
          Emitido em {dataBR(hojeISO())} · Responsável: {responsavel} · Período: {rotuloPeriodo}
          {obraEscolhida
            ? ` · Gráfico de evolução: ${nomeObraGrafico}`
            : ' · Gráfico de evolução: todas as obras (agregado)'}
        </p>
        {/* Gráfico de evolução na folha: recharts renderiza SVG e o CSS de
            isolamento só usa visibility (não display), então o SVG sai junto.
            Largura fixa para o ResponsiveContainer não medir 0 no papel. */}
        <h2 className="mt-3 text-[12px] font-bold uppercase tracking-wide text-slate-900">
          Evolução de {kpiAtual.titulo} em {dados.ano} — {escopoGrafico}
        </h2>
        <div style={{ width: '700px', height: 200 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pontos} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <XAxis
                dataKey="rotulo"
                stroke="#555"
                fontSize={9}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#555"
                fontSize={9}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                {...tooltipCls}
                labelFormatter={(_, pl) => pl?.[0]?.payload?.rotuloCompleto || ''}
              />
              <Legend wrapperStyle={{ fontSize: 9 }} />
              <Line
                type="monotone"
                dataKey="realizadoNum"
                name="Realizado"
                stroke={AZUL_SST}
                strokeWidth={2}
                dot={{ r: 2 }}
                connectNulls
              />
              {pontosComMeta && (
                <Line
                  type="monotone"
                  dataKey="meta"
                  name="Meta"
                  stroke={VERMELHO_SST}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={false}
                  connectNulls
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
        {!pontosComMeta && <p className="text-[8px] text-slate-500">{avisoSemMetaGrafico}</p>}
        <table className="mt-2 w-full text-[11px] text-slate-900">
          <caption className="sr-only">Comparativo de metas entre obras</caption>
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th scope="col" className="py-1 pr-2 font-medium">
                Obra
              </th>
              {KPIS_COMPARATIVO.map((k) => (
                <th
                  key={k.chave}
                  scope="col"
                  className="py-1 pr-2 text-right font-medium"
                  title={k.titulo}
                >
                  {k.curto}
                </th>
              ))}
              <th scope="col" className="py-1 text-right font-medium">
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => {
              const st = statusDaLinha(linha)
              return (
                <tr key={linha.obra.id} className="border-b border-slate-200">
                  <th scope="row" className="py-1 pr-2 text-left font-medium">
                    {linha.temMetaPropria ? '★ ' : ''}
                    {linha.obra.nome}
                  </th>
                  {linha.celulas.map((c) => {
                    const celSt =
                      c.meta != null && c.realizado != null
                        ? statusMeta(c.realizado, c.meta, c.kpi.menorEhMelhor)
                        : null
                    return (
                      <td
                        key={c.kpi.chave}
                        className="py-1 pr-2 text-right"
                        style={celSt ? { color: COR_STATUS[celSt], fontWeight: 700 } : undefined}
                      >
                        {c.meta == null
                          ? 'sem meta'
                          : `${fmtCelula(c.realizado)} / ${fmtCelula(c.meta)}`}
                      </td>
                    )
                  })}
                  <td className="py-1 text-right">{st ? ROTULO_FOLHA_STATUS[st] : '—'}</td>
                </tr>
              )
            })}
            {linhas.length === 0 && (
              <tr>
                <td colSpan={KPIS_COMPARATIVO.length + 2} className="py-1 text-slate-500">
                  Nenhuma obra cadastrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-1 text-[8px] text-slate-500">
          ★ obra com meta própria · célula = realizado / meta · TF/TG/ocorrências/dias perdidos:
          menor é melhor; inspeções/DDS/treinamentos: maior é melhor.
        </p>
        <div className="mt-6 flex justify-end">
          <ImagemAssinaturaImpressa
            registro={{ assinatura_risco: assinaturaRascunho }}
            rotulo="Assinatura do responsável (risco — não registrada)"
            legenda={`Assinado na emissão em ${dataBR(hojeISO())}`}
          />
        </div>
        <p className="mt-3 text-[8px] text-slate-400">
          Documento controlado pelo PGR da Construtora Planner Engenharia · Emitido em{' '}
          {dataBR(hojeISO())}
        </p>
      </div>

      {/* Isolamento da folha no papel: as regras só valem quando a classe
          so-comparativo está no body (colocada pelo botão desta seção e removida
          no afterprint) — assim o "Imprimir dashboard" continua saindo como já
          saía, e a folha #impressao-dashboard-sst NÃO é tocada. */}
      <style>{`
        @media print {
          body.so-comparativo * { visibility: hidden; }
          body.so-comparativo #impressao-comparativo-metas,
          body.so-comparativo #impressao-comparativo-metas * { visibility: visible; }
          body.so-comparativo #impressao-comparativo-metas {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body.so-comparativo #impressao-dashboard-sst { display: none !important; }
          body { background: #fff !important; }
        }
      `}</style>
    </CartaoEquip>
  )
}

// Tipo reexportado para o pai montar os dados sem acoplar ao service.
export type { DadosComparativo, MetaSst }
