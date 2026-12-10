// Aba RNC — formulário em 7 etapas navegáveis com ✓ nas concluídas.
// Numeração RNC-AAAA-NNNN e prazo por criticidade são definidos no SERVIDOR (hook qualidade.pb.js).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  Vazio,
  dataBR,
  dataHoraBR,
} from '@/components/equipamentos/uiEquip'
import {
  AZUL_QUAL,
  VERMELHO_NC,
  VERDE_LIB,
  AMBAR_PEND,
  FaixaQual,
  Carregando,
  SeloReincidente,
} from '@/components/qualidade/uiQual'
import { anexarFoto } from '@/components/qualidade/uiQual'
import {
  listarRnc,
  criarRnc,
  atualizarRnc,
  encerrarRnc,
  reabrirRnc,
  listarObrasQual,
  listarHistorico,
  gutDe,
} from '@/services/qualidade'
import { ehMaster } from '@/lib/alcadas'
import { podeGravar } from '@/lib/alcadas'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { DialogReabrirRnc } from '@/components/qualidade/DialogReabrirRnc'
import type { ReaberturaRnc, HistoricoQual } from '@/types/qualidade'
import { podeEncerrarRnc, motivoBloqueioEncerramento } from '@/utils/regrasQualidade'
import type { Causa6M, Rnc } from '@/types/qualidade'
import pb from '@/lib/pocketbase/client'
import {
  MarcaOk,
  PassoAbertura,
  PassoClassificacao,
  PassoContencao,
  PassoCausaRaiz,
  PassoPlano,
  PassoEficacia,
  type ComumPasso,
} from '@/components/qualidade/passosRnc'

const ETAPAS = [
  'Abertura',
  'Classificação',
  'Contenção',
  'Causa raiz',
  'Plano 5W2H',
  'Eficácia',
  'Ciência e encerramento',
] as const

function rncVazia(): Partial<Rnc> {
  return {
    obra: '',
    objeto: 'Serviço',
    origem: 'Inspeção interna (FVS)',
    tipo_acao: 'Corretiva',
    sistema: 'Passeio-acabamento',
    criticidade: 'Médio',
    anomalia: 'Endógena',
    gut_g: 3,
    gut_u: 3,
    gut_t: 3,
    causas_6m: [],
    plano: [],
    ciencia: [],
  }
}

export default function AbaRnc({
  idAbrir,
  aoConsumirAbrir,
}: {
  /** Id de RNC vinda do Painel/FVS — quando definido, abre a ficha direto e consome. */
  idAbrir?: string | null
  aoConsumirAbrir?: () => void
}) {
  const { usuario } = useAuth() as { usuario?: { name?: string; email?: string } | null }
  const [rncs, setRncs] = useState<Rnc[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [selecionada, setSelecionada] = useState<Rnc | null>(null)
  const [rascunho, setRascunho] = useState<Partial<Rnc> | null>(null)
  const [etapa, setEtapa] = useState(0)
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [dialogoReabrir, setDialogoReabrir] = useState(false)
  const [reaberturas, setReaberturas] = useState<ReaberturaRnc[]>([])
  const [historico, setHistorico] = useState<HistoricoQual[]>([])

  // Abre a RNC pedida por outra aba (Painel/FVS) assim que a lista carrega.
  useEffect(() => {
    if (!idAbrir || rncs.length === 0) return
    const alvo = rncs.find((r) => r.id === idAbrir)
    if (alvo) {
      setSelecionada(alvo)
      aoConsumirAbrir?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idAbrir, rncs])

  const recarregar = useCallback(async () => {
    const rs = await listarRnc()
    setRncs(rs)
    return rs
  }, [])

  useEffect(() => {
    Promise.all([listarRnc(), listarObrasQual()])
      .then(([rs, os]) => {
        setRncs(rs)
        setObras(os.map((o) => ({ id: o.id, nome: o.nome })))
        setSelecionada(rs[0] || null)
      })
      .finally(() => setCarregando(false))
  }, [])

  // O rascunho segue a RNC selecionada (edição) ou começa vazio (nova).
  useEffect(() => {
    if (selecionada) setRascunho({ ...selecionada })
    else setRascunho(null)
    setEtapa(0)
  }, [selecionada])

  // Histórico de reaberturas (campo reaberturas, gravado no servidor) + log qual_historico.
  useEffect(() => {
    if (!selecionada) {
      setReaberturas([])
      setHistorico([])
      return
    }
    setReaberturas((selecionada.reaberturas as ReaberturaRnc[] | null) || [])
    let vivo = true
    listarHistorico('RNC', selecionada.id)
      .then((h) => {
        if (vivo) setHistorico(h)
      })
      .catch(() => {
        /* histórico é acessório — falha silenciosa */
      })
    return () => {
      vivo = false
    }
  }, [selecionada])

  // Regra do projeto: alterações de registro só pelo criador, superior do setor ou master.
  // Em Qualidade, criado_por grava name||email como STRING.
  const podeReabrir = useMemo(() => {
    if (!selecionada || !usuario) return false
    const eu = usuario.name || usuario.email || ''
    return (
      selecionada.criado_por === eu ||
      selecionada.criado_por === usuario.email ||
      ehMaster(usuario.email || '')
    )
  }, [selecionada, usuario])

  // Assinatura manuscrita: mesmo gate das alterações do registro (criador,
  // superior do setor ou master) + alçada de gravação em Qualidade.
  const { nivel } = useAlcadas()
  const podeAssinarRnc =
    !!selecionada &&
    selecionada.status !== 'Encerrada' &&
    podeGravar(nivel('Qualidade')) &&
    podeReabrir
  const aoAssinarRnc = (dataUrl: string) => {
    if (!selecionada) return
    const nova = { ...selecionada, assinatura_risco: dataUrl }
    setSelecionada(nova)
    setRascunho((r) => ({ ...(r || {}), assinatura_risco: dataUrl }))
  }

  const novaRnc = () => {
    setSelecionada(null)
    setRascunho(rncVazia())
    setEtapa(0)
  }

  const comum: ComumPasso = useMemo(
    () => ({
      rnc: (rascunho || {}) as Partial<Rnc>,
      set: (p: Partial<Rnc>) => setRascunho((r) => ({ ...(r || {}), ...p })),
      obras,
      reincidente: !!rascunho?.reincidente,
      salvar: async () => {},
    }),
    [rascunho, obras],
  )

  const etapasFeitas = useMemo(() => {
    const r = (rascunho || {}) as Partial<Rnc>
    return [
      !!(r.obra && r.descricao), // 1 Abertura
      !!r.criticidade, // 2 Classificação
      !!(r.contencao_acao || r.contencao_descricao) && !!r.contencao_aprovada, // 3 Contenção
      !!(r.causas_6m || []).some((c: Causa6M) => c.resposta === 'Sim') || !!r.cinco_porques, // 4 Causa raiz
      ((r.plano as unknown[] | null) || []).length > 0, // 5 Plano
      !!r.eficacia_resultado, // 6 Eficácia
      ((r.ciencia as unknown[] | null) || []).length > 0 || r.visto_rt === true, // 7 Ciência
    ]
  }, [rascunho])

  const salvarTudo = async (): Promise<Rnc | null> => {
    if (!rascunho) return null
    if (!rascunho.obra || !rascunho.descricao) {
      toast({
        title: 'Preencha obra e descrição na etapa Abertura antes de salvar.',
        variant: 'destructive',
      })
      return null
    }
    setSalvando(true)
    try {
      if (rascunho.id) {
        const { id, numero, expand, criado_por, created, ...campos } = rascunho as Rnc
        await atualizarRnc(id, campos as Record<string, unknown>)
        const rs = await recarregar()
        const atualizada = rs.find((x) => x.id === id) || null
        setSelecionada(atualizada)
        toast({ title: 'RNC ' + (numero || id) + ' atualizada.' })
        return atualizada
      }
      const nova = (await criarRnc(rascunho)) as unknown as Rnc
      await recarregar()
      setSelecionada(nova)
      toast({
        title: 'RNC ' + nova.numero + ' aberta',
        description:
          'Prazo de tratamento: ' +
          dataBR(nova.prazo) +
          ' (definido pelo servidor conforme a criticidade).',
      })
      return nova
    } catch (err) {
      toast({
        title: 'Erro ao salvar RNC',
        description: String((err as Error).message),
        variant: 'destructive',
      })
      return null
    } finally {
      setSalvando(false)
    }
  }

  const encerrar = async () => {
    if (!selecionada || !podeEncerrarRnc(selecionada)) return
    try {
      const atualizada = (await encerrarRnc(selecionada.id)) as unknown as Rnc
      setSelecionada(atualizada)
      await recarregar()
      toast({ title: 'RNC ' + atualizada.numero + ' encerrada.' })
    } catch (err) {
      toast({
        title: 'Servidor recusou o encerramento',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const confirmarReabrir = async (justificativa: string) => {
    if (!selecionada) return
    try {
      const atualizada = (await reabrirRnc(selecionada.id, justificativa)) as unknown as Rnc
      setSelecionada(atualizada)
      await recarregar()
      setReaberturas((atualizada.reaberturas as ReaberturaRnc[] | null) || [])
      listarHistorico('RNC', atualizada.id)
        .then(setHistorico)
        .catch(() => {})
      toast({ title: 'RNC ' + atualizada.numero + ' reaberta — status “Em tratamento”.' })
    } catch (err) {
      toast({
        title: 'Erro ao reabrir RNC',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  // Cria RNC vinculada quando a eficácia é "Não eficaz".
  const abrirVinculada = async () => {
    if (!selecionada || selecionada.eficacia_resultado !== 'Não eficaz') return
    try {
      const nova = (await criarRnc({
        ...selecionada,
        id: undefined as unknown as string,
        numero: undefined as unknown as string,
        fvs: selecionada.fvs,
        descricao:
          'RNC vinculada — eficácia NÃO eficaz da ' +
          selecionada.numero +
          '. ' +
          (selecionada.eficacia_evidencias || selecionada.descricao || ''),
        criticidade: selecionada.criticidade,
      })) as unknown as Rnc
      await atualizarRnc(selecionada.id, { rnc_vinculada: nova.id })
      await recarregar()
      setSelecionada(nova)
      toast({
        title: 'RNC ' + nova.numero + ' vinculada',
        description: 'Criada a partir da eficácia não eficaz da ' + selecionada.numero + '.',
      })
    } catch (err) {
      toast({
        title: 'Erro ao abrir RNC vinculada',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const lista = useMemo(() => {
    const t = busca.toLowerCase()
    return rncs.filter((r) => {
      const casa = (
        r.numero +
        ' ' +
        (r as unknown as { obra_expanded?: { nome?: string } }).obra_expanded?.nome +
        ' ' +
        r.servico +
        ' ' +
        r.empreiteiro +
        ' ' +
        r.descricao
      ).toLowerCase()
      return !t || casa.includes(t)
    })
  }, [rncs, busca])

  const read_only = !!selecionada && selecionada.status === 'Encerrada'
  const podeEnc = !!selecionada && podeEncerrarRnc(selecionada)
  const motivos = selecionada ? motivoBloqueioEncerramento(selecionada) : []

  if (carregando) return <Carregando />

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(260px,320px)_1fr]">
      {/* ------------------------------------------------ lista */}
      <div className="space-y-3">
        <CartaoEquip>
          <Rotulo htmlFor="rnc-busca">Buscar RNC</Rotulo>
          <input
            id="rnc-busca"
            className={inputCls}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Número, obra, serviço…"
          />
          <button
            type="button"
            onClick={novaRnc}
            className="mt-2 min-h-11 w-full rounded-md px-4 text-sm font-bold text-white"
            style={{ backgroundColor: AZUL_QUAL }}
          >
            + Nova RNC
          </button>
        </CartaoEquip>
        <CartaoEquip className="p-0">
          <FaixaQual>
            <h3 className="text-sm font-bold uppercase tracking-wide">RNCs ({lista.length})</h3>
          </FaixaQual>
          {lista.length === 0 ? (
            <Vazio>Nenhuma RNC encontrada.</Vazio>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lista.map((r) => {
                const vencida =
                  r.status !== 'Encerrada' && r.prazo && new Date(r.prazo) < new Date()
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setSelecionada(r)}
                      className={
                        'w-full px-3 py-2.5 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 ' +
                        (selecionada?.id === r.id ? 'bg-slate-100' : '')
                      }
                    >
                      <p
                        className="flex items-center gap-1.5 text-sm font-bold"
                        style={{ color: AZUL_QUAL }}
                      >
                        {r.numero}
                        {r.reincidente && <SeloReincidente />}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(r as unknown as { obra_expanded?: { nome?: string } }).obra_expanded
                          ?.nome || '—'}{' '}
                        · {r.criticidade} · GUT {gutDe(r)}
                      </p>
                      <p className="mt-0.5 text-xs">
                        <span
                          className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
                          style={{
                            backgroundColor:
                              r.status === 'Encerrada'
                                ? '#475569'
                                : r.status === 'Aberta'
                                  ? VERMELHO_NC
                                  : AMBAR_PEND,
                          }}
                        >
                          {r.status}
                        </span>{' '}
                        {vencida && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                            style={{ backgroundColor: VERMELHO_NC }}
                          >
                            VENCIDA
                          </span>
                        )}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </CartaoEquip>
      </div>

      {/* ------------------------------------------------ formulário */}
      <div className="space-y-3">
        {!rascunho ? (
          <CartaoEquip>
            <Vazio>Selecione uma RNC à esquerda ou clique em “Nova RNC”.</Vazio>
          </CartaoEquip>
        ) : (
          <>
            {/* cabeçalho da RNC selecionada */}
            {selecionada && (
              <CartaoEquip>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold" style={{ color: AZUL_QUAL }}>
                      {selecionada.numero}
                    </p>
                    <p className="text-xs text-slate-500">
                      Aberta em {dataHoraBR(selecionada.aberta_em || selecionada.created)} · Prazo:{' '}
                      {dataBR(selecionada.prazo)} · por {selecionada.criado_por || '—'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selecionada.reincidente && <SeloReincidente />}
                    {selecionada.status === 'Encerrada' && podeReabrir && (
                      <button
                        type="button"
                        onClick={() => setDialogoReabrir(true)}
                        className="min-h-9 rounded-md px-3 text-xs font-bold text-white"
                        style={{ backgroundColor: VERMELHO_NC }}
                      >
                        Reabrir RNC
                      </button>
                    )}
                    <span
                      className="rounded-md px-3 py-1.5 text-xs font-bold uppercase text-white"
                      style={{
                        backgroundColor:
                          selecionada.status === 'Encerrada'
                            ? VERDE_LIB
                            : selecionada.status === 'Aberta'
                              ? VERMELHO_NC
                              : AMBAR_PEND,
                      }}
                    >
                      {selecionada.status}
                    </span>
                  </div>
                </div>
              </CartaoEquip>
            )}

            {/* navegação das 7 etapas */}
            <CartaoEquip className="p-2">
              <nav aria-label="Etapas da RNC" className="flex flex-wrap gap-1.5">
                {ETAPAS.map((nome, i) => (
                  <button
                    key={nome}
                    type="button"
                    aria-current={etapa === i ? 'step' : undefined}
                    onClick={() => setEtapa(i)}
                    className={
                      'flex min-h-11 flex-1 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold sm:text-sm ' +
                      (etapa === i
                        ? 'border-transparent text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')
                    }
                    style={etapa === i ? { backgroundColor: AZUL_QUAL } : {}}
                  >
                    <MarcaOk feito={etapasFeitas[i]} />
                    <span className="truncate">
                      {i + 1}. {nome}
                    </span>
                  </button>
                ))}
              </nav>
            </CartaoEquip>

            {/* etapa corrente */}
            {read_only ? (
              <CartaoEquip>
                <p className="text-sm font-semibold text-slate-700">
                  RNC encerrada em {dataHoraBR(selecionada?.encerrada_em)} — somente leitura.
                </p>
              </CartaoEquip>
            ) : (
              <>
                {etapa === 0 && <PassoAbertura {...comum} />}
                {etapa === 1 && <PassoClassificacao {...comum} />}
                {etapa === 2 && <PassoContencao {...comum} />}
                {etapa === 3 && <PassoCausaRaiz {...comum} />}
                {etapa === 4 && <PassoPlano {...comum} />}
                {etapa === 5 && <PassoEficacia {...comum} />}
                {etapa === 6 && (
                  <CartaoEquip className="p-0">
                    <FaixaQual>
                      <h3 className="text-sm font-bold uppercase tracking-wide">
                        7 · Ciência e encerramento
                      </h3>
                    </FaixaQual>
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
                      <RegistroCiencia
                        rnc={comum.rnc}
                        aoTrocar={(c) => comum.set({ ciencia: c })}
                      />
                      <div className="sm:col-span-3">
                        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-slate-800">
                          <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={comum.rnc.visto_rt === true}
                            onChange={(e) => comum.set({ visto_rt: e.target.checked })}
                          />
                          Visto do RT (Responsável Técnico)
                        </label>
                      </div>
                      {motivos.length > 0 && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 sm:col-span-3">
                          <p className="text-sm font-semibold text-amber-900">
                            Encerramento bloqueado enquanto:
                          </p>
                          <ul className="mt-1 list-inside list-disc text-sm text-amber-900">
                            {motivos.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </CartaoEquip>
                )}

                {/* ações */}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={etapa === 0}
                    onClick={() => setEtapa((e) => Math.max(0, e - 1))}
                    className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
                  >
                    ← Anterior
                  </button>
                  <button
                    type="button"
                    disabled={etapa === ETAPAS.length - 1}
                    onClick={() => setEtapa((e) => Math.min(ETAPAS.length - 1, e + 1))}
                    className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Próxima →
                  </button>
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={salvarTudo}
                    className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:opacity-60"
                    style={{ backgroundColor: AZUL_QUAL }}
                  >
                    {salvando
                      ? 'Salvando…'
                      : rascunho.id
                        ? 'Salvar alterações'
                        : 'Salvar e abrir RNC'}
                  </button>
                  {selecionada &&
                    selecionada.status !== 'Encerrada' &&
                    selecionada.eficacia_resultado === 'Não eficaz' &&
                    !selecionada.rnc_vinculada && (
                      <button
                        type="button"
                        onClick={abrirVinculada}
                        className="min-h-11 rounded-md px-4 text-sm font-bold text-white"
                        style={{ backgroundColor: VERMELHO_NC }}
                      >
                        Abrir RNC vinculada
                      </button>
                    )}
                  {selecionada && selecionada.status !== 'Encerrada' && (
                    <button
                      type="button"
                      disabled={!podeEnc}
                      title={podeEnc ? '' : motivos.join('; ')}
                      onClick={encerrar}
                      className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                      style={{ backgroundColor: podeEnc ? VERDE_LIB : '#94a3b8' }}
                    >
                      Encerrar RNC
                    </button>
                  )}
                </div>
              </>
            )}

            {/* assinatura manuscrita ("risco") da RNC — mesmo gate das edições */}
            {selecionada && (
              <AssinaturaRisco
                colecao="qual_rnc"
                fichaId={selecionada.id}
                papel="Responsável pelo tratamento"
                assinatura={selecionada.assinatura_risco || ''}
                podeAssinar={podeAssinarRnc}
                avisoSemAlcada="Sem alçada de edição nesta RNC: você pode consultar a assinatura, mas não assinar."
                aoAssinar={aoAssinarRnc}
              />
            )}
            {/* assinatura no relatório impresso */}
            {selecionada && (
              <ImagemAssinaturaImpressa
                registro={selecionada}
                rotulo="Assinatura do responsável pelo tratamento (risco)"
                legenda={selecionada.criado_por || undefined}
              />
            )}

            {/* histórico de reaberturas + log do registro */}
            {selecionada && (reaberturas.length > 0 || historico.length > 0) && (
              <CartaoEquip className="p-0">
                <FaixaQual>
                  <h3 className="text-sm font-bold uppercase tracking-wide">
                    Histórico {reaberturas.length > 0 && `· ${reaberturas.length} reabertura(s)`}
                  </h3>
                </FaixaQual>
                <div className="space-y-2 p-4">
                  {reaberturas.length > 0 && (
                    <ul className="space-y-1.5">
                      {reaberturas.map((r, i) => (
                        <li
                          key={i}
                          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
                        >
                          <span className="font-bold">
                            Reaberta em {dataHoraBR(r.data)} por {r.por}
                          </span>
                          {r.justificativa && <span> — {r.justificativa}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {historico.length > 0 && (
                    <ul className="list-inside list-disc text-xs text-slate-600">
                      {historico.map((h) => (
                        <li key={h.id}>
                          {dataHoraBR(h.created)} — {h.usuario}: {h.detalhe}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CartaoEquip>
            )}
          </>
        )}
      </div>

      {selecionada && (
        <DialogReabrirRnc
          numero={selecionada.numero || ''}
          aberto={dialogoReabrir}
          onOpenChange={setDialogoReabrir}
          aoConfirmar={confirmarReabrir}
        />
      )}
    </div>
  )
}

// ------------------------------------------------------------- ciência
function RegistroCiencia({
  rnc,
  aoTrocar,
}: {
  rnc: Partial<Rnc>
  aoTrocar: (c: { nome: string; cargo: string; data: string }[]) => void
}) {
  const [nome, setNome] = useState('')
  const [cargo, setCargo] = useState('')
  const [data, setData] = useState('')
  const lista = (rnc.ciencia as { nome: string; cargo: string; data: string }[] | null) || []
  return (
    <div className="sm:col-span-3">
      <p className="text-sm font-semibold text-slate-700">Registros de ciência</p>
      <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-4">
        <div>
          <Rotulo htmlFor="cie-n">Nome</Rotulo>
          <input
            id="cie-n"
            className={inputCls}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>
        <div>
          <Rotulo htmlFor="cie-c">Cargo</Rotulo>
          <input
            id="cie-c"
            className={inputCls}
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
          />
        </div>
        <div>
          <Rotulo htmlFor="cie-d">Data</Rotulo>
          <input
            id="cie-d"
            type="date"
            className={inputCls}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            disabled={!nome}
            className="min-h-11 w-full rounded-md px-3 text-sm font-semibold text-white disabled:opacity-40"
            style={{ backgroundColor: AZUL_QUAL }}
            onClick={() => {
              aoTrocar([...lista, { nome, cargo, data }])
              setNome('')
              setCargo('')
              setData('')
            }}
          >
            + Registrar
          </button>
        </div>
      </div>
      {lista.length > 0 && (
        <ul className="mt-2 list-inside list-disc text-sm text-slate-700">
          {lista.map((c, i) => (
            <li key={i}>
              {c.nome}
              {c.cargo ? ' — ' + c.cargo : ''} · {dataBR(c.data)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
