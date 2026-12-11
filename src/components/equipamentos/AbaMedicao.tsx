// Sub-aba Medição — boletim de locação com memória de cálculo EXIBIDA linha a linha.
// Reutiliza calcularMemoria (regrasEquipamentos.ts): franquia pro-rata, horas
// faturáveis (produtivas + paradas × % pago), max(faturáveis, franquia) × tarifa,
// mobilização/desmobilização + extras − descontos. Formatos BR.
// Fase 2: conferência de fatura do locador, selo vermelho de divergência
// (|faturado − medido| ÷ medido > tolerância) e justificativa da diferença.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  Vazio,
  Carregando,
  dataBR,
  moedaBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import {
  listarContratos,
  listarRegras,
  listarPartes,
  listarMedicoesEquip,
  criarMedicaoEquip,
  atualizarMedicaoEquip,
  parametroConfig,
} from '@/services/equipamentos'
import type { ContratoLocacao, MedicaoEquip, ParteDiaria, RegraParada } from '@/types/equipamentos'
import type { EntradaParte } from '@/utils/regrasEquipamentos'
import { calcularMemoria } from '@/utils/regrasEquipamentos'
import { statusDivergencia, valorDivergencia, TOLERANCIA_PADRAO_PCT } from '@/utils/regrasGestaoKpi'
import { useAuth } from '@/contexts/AuthContext'
import { ehMaster } from '@/lib/alcadas'
import { useToast } from '@/hooks/use-toast'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'

export function AbaMedicao() {
  const { usuario } = useAuth()
  const { toast } = useToast()

  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [partes, setPartes] = useState<ParteDiaria[]>([])
  const [boletins, setBoletins] = useState<MedicaoEquip[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [toleranciaPct, setToleranciaPct] = useState(TOLERANCIA_PADRAO_PCT)

  const [contratoId, setContratoId] = useState('')
  const [periodoInicio, setPeriodoInicio] = useState('')
  const [periodoFim, setPeriodoFim] = useState('')
  const [extras, setExtras] = useState('')
  const [descontos, setDescontos] = useState('')
  const [observacao, setObservacao] = useState('')

  // Conferência de fatura: edição por boletim
  const [editandoFaturaId, setEditandoFaturaId] = useState<string | null>(null)
  const [faturaValorInput, setFaturaValorInput] = useState('')
  const [faturaJustInput, setFaturaJustInput] = useState('')
  const [salvandoFatura, setSalvandoFatura] = useState(false)

  // Assinatura a risco: boletim em destaque na lista salvos (último gravado).
  const [idBoletimAtivo, setIdBoletimAtivo] = useState<string | null>(null)
  const boletimAtivo = boletins.find((b) => b.id === idBoletimAtivo) || null
  const podeAssinarBoletim = useCallback(
    (b: MedicaoEquip) =>
      !!usuario && (b.criado_por === (usuario.id || usuario.name) || ehMaster(usuario.email || '')),
    [usuario],
  )
  const aoAssinarBoletim = (id: string, dataUrl: string) =>
    setBoletins((xs) => xs.map((x) => (x.id === id ? { ...x, assinatura_risco: dataUrl } : x)))

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [c, p, b, tol] = await Promise.all([
        listarContratos(),
        listarPartes(),
        listarMedicoesEquip(),
        parametroConfig('tolerancia_fatura_pct', TOLERANCIA_PADRAO_PCT),
      ])
      setContratos(c)
      setPartes(p)
      setBoletins(b)
      setToleranciaPct(tol)
    } catch (e) {
      toast({
        title: 'Erro ao carregar medições.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const contrato = contratos.find((c) => c.id === contratoId)

  // partes do contrato dentro do período, excluindo estornadas
  const partesPeriodo = useMemo(() => {
    if (!contratoId) return []
    return partes
      .filter(
        (p) =>
          p.contrato === contratoId &&
          p.status !== 'Estornada' &&
          (!periodoInicio || p.data >= periodoInicio) &&
          (!periodoFim || p.data <= periodoFim),
      )
      .sort((x, y) => (x.data < y.data ? -1 : 1))
  }, [partes, contratoId, periodoInicio, periodoFim])

  const regras = useRegrasDoContrato(contratoId)

  const memoria = useMemo(() => {
    if (!contrato || partesPeriodo.length === 0) return null
    const entradas: EntradaParte[] = partesPeriodo.map((p) => ({
      data: p.data,
      minutos_produtivos: p.minutos_produtivos || 0,
      minutos_parados: p.minutos_parados || [],
    }))
    return calcularMemoria(
      entradas,
      regras,
      contrato,
      Number(extrNum(extras)) || 0,
      Number(extrNum(descontos)) || 0,
    )
  }, [contrato, partesPeriodo, regras, extras, descontos])

  async function salvarBoletim() {
    if (!contrato || !memoria) {
      toast({ title: 'Selecione um contrato com partes no período.', variant: 'destructive' })
      return
    }
    if (!periodoInicio || !periodoFim) {
      toast({ title: 'Informe o período (início e fim).', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarMedicaoEquip({
        contrato: contrato.id,
        periodo_inicio: periodoInicio,
        periodo_fim: periodoFim,
        memoria,
        horas_faturaveis: memoria.horas_faturaveis,
        horas_franquia: memoria.horas_franquia,
        franquia_periodo: memoria.franquia_periodo,
        extras: memoria.extras,
        descontos: memoria.descontos,
        valor: memoria.valor,
        observacao,
        fechado: false,
        criado_por: usuario?.name || '',
      })
      toast({ title: `Boletim salvo — ${moedaBR(memoria.valor)}.` })
      setExtras('')
      setDescontos('')
      setObservacao('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar boletim.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  function iniciarEdicaoFatura(b: MedicaoEquip) {
    setEditandoFaturaId(b.id)
    setFaturaValorInput(b.valor_faturado != null ? String(b.valor_faturado).replace('.', ',') : '')
    setFaturaJustInput(b.justificativa_divergencia || '')
  }

  function cancelarEdicaoFatura() {
    setEditandoFaturaId(null)
    setFaturaValorInput('')
    setFaturaJustInput('')
  }

  async function salvarFatura(b: MedicaoEquip) {
    const txt = faturaValorInput.trim()
    const valor = txt ? Number(txt.replace(/\./g, '').replace(',', '.')) : null
    if (txt && (valor == null || isNaN(valor) || valor < 0)) {
      toast({ title: 'Valor faturado inválido.', variant: 'destructive' })
      return
    }
    setSalvandoFatura(true)
    try {
      await atualizarMedicaoEquip(b.id, {
        valor_faturado: valor,
        justificativa_divergencia: faturaJustInput.trim(),
      })
      toast({ title: 'Fatura conferida e salva.' })
      cancelarEdicaoFatura()
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar fatura.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvandoFatura(false)
    }
  }

  if (carregando) return <Carregando />

  const boletinsDoContrato = boletins.filter((b) => b.contrato === contratoId)

  return (
    <div className="space-y-6">
      <CartaoEquip>
        <h3 className="mb-3 font-semibold text-slate-800">Boletim de medição de locação</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Rotulo htmlFor="med-contrato">Contrato de locação</Rotulo>
            <select
              id="med-contrato"
              className={inputCls}
              value={contratoId}
              onChange={(e) => setContratoId(e.target.value)}
            >
              <option value="">Selecione…</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero || 'sem número'} — {c.locador} ({c.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="med-ini">Início do período</Rotulo>
            <input
              id="med-ini"
              type="date"
              className={inputCls}
              value={periodoInicio}
              onChange={(e) => setPeriodoInicio(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="med-fim">Fim do período</Rotulo>
            <input
              id="med-fim"
              type="date"
              className={inputCls}
              value={periodoFim}
              onChange={(e) => setPeriodoFim(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="med-extras">Extras (R$)</Rotulo>
            <input
              id="med-extras"
              inputMode="decimal"
              className={inputCls}
              value={extras}
              onChange={(e) => setExtras(e.target.value)}
              placeholder="0,00"
            />
          </div>
          <div>
            <Rotulo htmlFor="med-desc">Descontos (R$)</Rotulo>
            <input
              id="med-desc"
              inputMode="decimal"
              className={inputCls}
              value={descontos}
              onChange={(e) => setDescontos(e.target.value)}
              placeholder="0,00"
            />
          </div>
          <div className="sm:col-span-2">
            <Rotulo htmlFor="med-obs">Observação</Rotulo>
            <input
              id="med-obs"
              className={inputCls}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
      </CartaoEquip>

      {contrato && (
        <CartaoEquip>
          <h4 className="mb-2 font-semibold text-slate-800">
            Partes consideradas ({partesPeriodo.length})
          </h4>
          <p className="text-xs text-slate-600">
            {partesPeriodo.length
              ? `${dataBR(partesPeriodo[0].data)} a ${dataBR(
                  partesPeriodo[partesPeriodo.length - 1].data,
                )} · contrato ${numeroBR(contrato.tarifa)} R$/${contrato.unidade}${
                  contrato.franquia_horas_mes
                    ? ` · franquia ${numeroBR(contrato.franquia_horas_mes)} h/mês${
                        contrato.pro_rata ? ' (pro rata)' : ''
                      }`
                    : ''
                }`
              : 'Nenhuma parte diária do contrato no período informado.'}
          </p>
        </CartaoEquip>
      )}

      {memoria && (
        <CartaoEquip>
          <h4 className="mb-3 font-semibold text-slate-800">Memória de cálculo</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Memória de cálculo do boletim, linha a linha</caption>
              <thead>
                <tr className="border-b border-slate-300 text-left text-xs uppercase text-slate-500">
                  <th scope="col" className="py-2 pr-2">
                    Data
                  </th>
                  <th scope="col" className="py-2 pr-2">
                    Tipo
                  </th>
                  <th scope="col" className="py-2 pr-2">
                    Fórmula
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right">
                    Horas
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {memoria.linhas.map((l, i) => {
                  const total = l.tipo === 'TOTAL DO BOLETIM'
                  return (
                    <tr
                      key={i}
                      className={
                        total
                          ? 'border-t-2 border-slate-400 font-semibold text-slate-900'
                          : 'border-b border-slate-100'
                      }
                    >
                      <td className="py-1.5 pr-2 whitespace-nowrap">
                        {l.data === 'período' || l.data === 'total' ? '—' : dataBR(l.data)}
                      </td>
                      <td className="py-1.5 pr-2">{l.tipo}</td>
                      <td className="py-1.5 pr-2 text-xs text-slate-500">{l.formula}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {l.horas ? numeroBR(l.horas) : ''}
                      </td>
                      <td
                        className={
                          'py-1.5 text-right tabular-nums ' + (l.valor < 0 ? 'text-red-700' : '')
                        }
                      >
                        {l.valor ? moedaBR(l.valor) : ''}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Resumo rotulo="Horas faturáveis" valor={numeroBR(memoria.horas_faturaveis) + ' h'} />
            <Resumo rotulo="Horas p/ franquia" valor={numeroBR(memoria.horas_franquia) + ' h'} />
            <Resumo
              rotulo="Franquia do período"
              valor={memoria.franquia_periodo ? numeroBR(memoria.franquia_periodo) + ' h' : '—'}
            />
            <Resumo rotulo="Valor do boletim" valor={moedaBR(memoria.valor)} destaque />
          </dl>
          <div className="mt-3 flex justify-end">
            <Button className="min-h-11" disabled={processando} onClick={salvarBoletim}>
              Salvar boletim
            </Button>
          </div>
        </CartaoEquip>
      )}

      {boletinsDoContrato.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold text-slate-800">
            Boletins salvos ({boletinsDoContrato.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {boletinsDoContrato.map((b) => {
              const medido = Number(b.valor) || 0
              const faturado = b.valor_faturado ?? null
              const status = statusDivergencia(faturado, medido, toleranciaPct)
              const diverg = valorDivergencia(faturado, medido)
              const emEdicao = editandoFaturaId === b.id

              return (
                <CartaoEquip key={b.id} className="space-y-2">
                  <p className="font-medium text-slate-900">
                    {dataBR(b.periodo_inicio)} a {dataBR(b.periodo_fim)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {numeroBR(b.horas_faturaveis)} h faturáveis ·{' '}
                    {b.franquia_periodo ? `${numeroBR(b.franquia_periodo)} h franquia · ` : ''}
                    <span className="font-semibold text-slate-900">{moedaBR(b.valor)}</span>
                  </p>

                  {/* Conferência de Fatura do Locador */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium uppercase tracking-wide text-slate-600">
                        Fatura do locador
                      </span>
                      {status === 'Divergente' && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800"
                          title={`Divergência superior a ${numeroBR(toleranciaPct)} %`}
                        >
                          Divergência &gt; {numeroBR(toleranciaPct)}%
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-sm text-slate-700">
                      Valor faturado:{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {faturado == null ? 'não informado' : moedaBR(faturado)}
                      </span>
                      {faturado != null && (
                        <span className="text-xs text-slate-500">
                          {' '}
                          (diferença:{' '}
                          <span
                            className={
                              diverg && Math.abs(diverg) > 0.01
                                ? status === 'Divergente'
                                  ? 'font-bold text-red-700'
                                  : 'text-slate-700'
                                : 'text-emerald-700'
                            }
                          >
                            {diverg == null ? '—' : (diverg > 0 ? '+' : '') + moedaBR(diverg)}
                          </span>
                          )
                        </span>
                      )}
                    </p>

                    {b.justificativa_divergencia ? (
                      <p className="mt-1 text-xs text-slate-600">
                        <span className="font-semibold">Justificativa:</span>{' '}
                        {b.justificativa_divergencia}
                      </p>
                    ) : (
                      status === 'Divergente' && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          ⚠ Justificativa de divergência pendente.
                        </p>
                      )
                    )}

                    {emEdicao ? (
                      <div className="mt-3 space-y-2 border-t pt-2">
                        <div>
                          <Rotulo htmlFor={`fat-val-${b.id}`}>Valor faturado (R$)</Rotulo>
                          <input
                            id={`fat-val-${b.id}`}
                            inputMode="decimal"
                            className={inputCls}
                            value={faturaValorInput}
                            onChange={(e) => setFaturaValorInput(e.target.value)}
                            placeholder="0,00"
                          />
                        </div>
                        <div>
                          <Rotulo htmlFor={`fat-just-${b.id}`}>Justificativa da divergência</Rotulo>
                          <textarea
                            id={`fat-just-${b.id}`}
                            className={inputCls + ' min-h-20 text-sm'}
                            value={faturaJustInput}
                            onChange={(e) => setFaturaJustInput(e.target.value)}
                            placeholder="Ex.: diária de operador inclusa na NF pelo locador"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            disabled={salvandoFatura}
                            onClick={cancelarEdicaoFatura}
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            className="min-h-11"
                            disabled={salvandoFatura}
                            onClick={() => salvarFatura(b)}
                          >
                            {salvandoFatura ? 'Salvando…' : 'Salvar fatura'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => iniciarEdicaoFatura(b)}
                        >
                          {faturado == null ? 'Conferir fatura' : 'Editar fatura'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {b.observacao && <p className="text-xs text-slate-500">{b.observacao}</p>}
                  {b.fechado && <p className="text-xs text-emerald-700">Fechado</p>}

                  <AssinaturaRisco
                    colecao="equip_medicoes"
                    fichaId={b.id}
                    papel="Responsável pela medição"
                    assinatura={b.assinatura_risco || ''}
                    podeAssinar={podeAssinarBoletim(b)}
                    avisoSemAlcada="Sem alçada de edição neste boletim: você pode consultar a assinatura, mas não assinar."
                    aoAssinar={(dataUrl) => aoAssinarBoletim(b.id, dataUrl)}
                  />

                  <div className="print:hidden">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => setIdBoletimAtivo(b.id)}
                    >
                      Imprimir boletim
                    </Button>
                  </div>
                </CartaoEquip>
              )
            })}
          </div>
        </section>
      )}

      {!contratoId && (
        <Vazio>Selecione um contrato de locação para montar o boletim do período.</Vazio>
      )}

      {/* Folha de impressão do boletim em destaque (fora do fluxo, padrão folha-apr). */}
      {boletimAtivo && (
        <div
          id="impressao-medicao-equip"
          className="hidden print:block"
          role="figure"
          aria-label="Impressão do boletim de medição"
        >
          <CabecalhoImpressao
            titulo="Boletim de medição de locação"
            subtitulo={`${dataBR(boletimAtivo.periodo_inicio)} a ${dataBR(boletimAtivo.periodo_fim)}`}
          />
          <div className="mt-3 space-y-1 text-[13px] text-slate-900">
            <p className="font-semibold">
              {contratos.find((c) => c.id === boletimAtivo.contrato)?.numero || 'Boletim'} —{' '}
              {contratos.find((c) => c.id === boletimAtivo.contrato)?.locador || ''}
            </p>
            <p>
              Período: {dataBR(boletimAtivo.periodo_inicio)} a {dataBR(boletimAtivo.periodo_fim)} ·
              Status: {boletimAtivo.fechado ? 'Fechado' : 'Aberto'}
            </p>
            <p>
              Horas faturáveis: {numeroBR(boletimAtivo.horas_faturaveis)} h
              {boletimAtivo.franquia_periodo
                ? ` · Franquia do período: ${numeroBR(boletimAtivo.franquia_periodo)} h`
                : ''}
              {' · '}Valor: {moedaBR(boletimAtivo.valor)}
            </p>
            {boletimAtivo.memoria?.linhas?.length ? (
              <table className="mt-2 w-full text-[11px]">
                <caption className="sr-only">Memória de cálculo do boletim, linha a linha</caption>
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th scope="col" className="py-1 pr-2">
                      Data
                    </th>
                    <th scope="col" className="py-1 pr-2">
                      Tipo
                    </th>
                    <th scope="col" className="py-1 pr-2">
                      Fórmula
                    </th>
                    <th scope="col" className="py-1 text-right">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {boletimAtivo.memoria.linhas.map((l, i) => (
                    <tr key={i} className="border-b border-slate-100">
                      <td className="py-1 pr-2 whitespace-nowrap">{l.data}</td>
                      <td className="py-1 pr-2">{l.tipo}</td>
                      <td className="py-1 pr-2 text-slate-600">{l.formula}</td>
                      <td className="py-1 text-right tabular-nums">{moedaBR(l.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {boletimAtivo.observacao ? (
              <p className="whitespace-pre-line">Observação: {boletimAtivo.observacao}</p>
            ) : null}
            <p className="text-[11px] text-slate-600">
              Fatura do locador:{' '}
              {boletimAtivo.valor_faturado == null
                ? 'não informada'
                : `${moedaBR(boletimAtivo.valor_faturado)} (${statusDivergencia(
                    boletimAtivo.valor_faturado,
                    Number(boletimAtivo.valor) || 0,
                    toleranciaPct,
                  )})`}
            </p>
            <ImagemAssinaturaImpressa
              registro={boletimAtivo}
              rotulo="Assinatura do responsável pela medição (risco)"
            />
          </div>
        </div>
      )}

      <style>{`
       @media print {
         body * { visibility: hidden; }
         #impressao-medicao-equip, #impressao-medicao-equip * { visibility: visible; }
         #impressao-medicao-equip {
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
         body { background: #fff !important; }
       }
     `}</style>
    </div>
  )
}

function Resumo({
  rotulo,
  valor,
  destaque,
}: {
  rotulo: string
  valor: string
  destaque?: boolean
}) {
  return (
    <div
      className={
        'rounded-lg border px-3 py-2 ' +
        (destaque
          ? 'border-sky-300 bg-sky-50 font-semibold text-slate-900'
          : 'border-slate-200 bg-slate-50 text-slate-700')
      }
    >
      <dt className="text-xs uppercase text-slate-500">{rotulo}</dt>
      <dd className={destaque ? 'text-base' : 'text-sm'}>{valor}</dd>
    </div>
  )
}

function extrNum(v: string): number {
  return Number(v.replace(',', '.'))
}

// Regras de parada do contrato (percentual pago / conta franquia) — via serviço.
function useRegrasDoContrato(contratoId: string) {
  const [regras, setRegras] = useState<RegraParada[]>([])
  useEffect(() => {
    let ativo = true
    if (!contratoId) {
      setRegras([])
      return
    }
    listarRegras(contratoId)
      .then((r) => {
        if (ativo) setRegras(r)
      })
      .catch(() => {
        if (ativo) setRegras([])
      })
    return () => {
      ativo = false
    }
  }, [contratoId])
  return regras
}
