// Sub-aba Parte diária (classes C e D) — lançamento por ativo/dia com
// horímetro (1 casa), tempo em MINUTOS INTEIROS, paradas por motivo,
// aprovação pelo engenheiro e estorno com justificativa.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  BadgeStatusEquip,
  Rotulo,
  inputCls,
  Vazio,
  dataBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import { listarObras as listarObrasSvc } from '@/services/obras'
import {
  listarAtivos,
  listarPartes,
  criarParte,
  atualizarParte,
  listarContratos,
  parametroConfig,
  hojeISO,
} from '@/services/equipamentos'
import type { Ativo, ContratoLocacao, ParteDiaria } from '@/types/equipamentos'
import { MOTIVOS_PARADA_SUGERIDOS } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { validarParteDiaria, arred1, horas1, minutosEmHoras } from '@/utils/regrasEquipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

const inputMin = 'w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-sm'

interface LinhaParada {
  motivo: string
  minutos: string
}

export function AbaPartes() {
  const { usuario } = useAuth()
  const { toast } = useToast()

  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [partes, setPartes] = useState<ParteDiaria[]>([])
  const [toleranciaHorimetro, setToleranciaHorimetro] = useState(0.5)
  const [toleranciaHoras, setToleranciaHoras] = useState(0.5)
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)

  // filtro de listagem
  const [filtroAtivo, setFiltroAtivo] = useState('')

  // formulário
  const [ativoId, setAtivoId] = useState('')
  const [obraId, setObraId] = useState('')
  const [contratoId, setContratoId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [frente, setFrente] = useState('')
  const [operador, setOperador] = useState('')
  const [horaInicio, setHoraInicio] = useState('07:00')
  const [horaFim, setHoraFim] = useState('17:00')
  const [horimetroInicial, setHorimetroInicial] = useState('')
  const [horimetroFinal, setHorimetroFinal] = useState('')
  const [minutosProd, setMinutosProd] = useState('')
  const [paradas, setParadas] = useState<LinhaParada[]>([])
  const [descricao, setDescricao] = useState('')
  const [justificativa, setJustificativa] = useState('')

  // estorno
  const [estornoId, setEstornoId] = useState('')
  const [estornoJustificativa, setEstornoJustificativa] = useState('')

  const ativosPartes = useMemo(
    () => ativos.filter((a) => (a.classe === 'C' || a.classe === 'D') && !a.deletado),
    [ativos],
  )

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [a, o, c, p, toH, toHH] = await Promise.all([
        listarAtivos(),
        listarObrasSvc(),
        listarContratos(),
        listarPartes(),
        parametroConfig('tolerancia_horimetro_horas', 0.5),
        parametroConfig('tolerancia_horas_horimetro', 0.5),
      ])
      setAtivos(a)
      setObras(o)
      setContratos(c)
      setPartes(p)
      setToleranciaHorimetro(toH)
      setToleranciaHoras(toHH)
    } catch (e) {
      toast({
        title: 'Erro ao carregar partes diárias.',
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

  const ativoSelecionado = ativos.find((a) => a.id === ativoId)
  const partesDoAtivo = useMemo(
    () =>
      partes
        .filter((p) => p.ativo === ativoId && p.status !== 'Estornada')
        .sort((x, y) => (x.data < y.data ? -1 : 1)),
    [partes, ativoId],
  )
  const ultimaParte = partesDoAtivo[partesDoAtivo.length - 1]

  // ao escolher ativo: pré-preenche obra e horímetro atual
  useEffect(() => {
    if (!ativoSelecionado) return
    if (ativoSelecionado.obra) setObraId(ativoSelecionado.obra)
    const contratoAtivo = contratos.find((c) => c.ativo === ativoId && c.status === 'Ativo')
    if (contratoAtivo) {
      setContratoId(contratoAtivo.id)
      if (contratoAtivo.obra) setObraId(contratoAtivo.obra)
    }
    if (ativoSelecionado.horimetro > 0) {
      setHorimetroInicial(String(ativoSelecionado.horimetro).replace('.', ','))
    }
  }, [ativoId, ativoSelecionado, contratos])

  async function salvar() {
    const hi = arred1(Number(horimetroInicial.replace(',', '.')) || 0)
    const hf = arred1(Number(horimetroFinal.replace(',', '.')) || 0)
    const mp = Math.round(Number(minutosProd) || 0)
    if (!ativoId || !obraId) {
      toast({ title: 'Informe ativo e obra.', variant: 'destructive' })
      return
    }
    if (!data) {
      toast({ title: 'Informe a data da parte.', variant: 'destructive' })
      return
    }
    if (hf < hi) {
      toast({
        title: 'Lançamento bloqueado.',
        description: 'Horímetro final deve ser ≥ inicial.',
        variant: 'destructive',
      })
      return
    }
    const erros = validarParteDiaria({
      horimetro_inicial: hi,
      horimetro_final: hf,
      minutos_produtivos: mp,
      minutos_parados: paradas
        .filter((p) => p.motivo && Number(p.minutos) > 0)
        .map((p) => ({ motivo: p.motivo, minutos: Math.round(Number(p.minutos)) })),
      ultimoHorimetroFinal: ultimaParte ? ultimaParte.horimetro_final : null,
      toleranciaHorimetro,
      toleranciaHoras,
      justificativa,
    })
    if (erros.length) {
      toast({
        title: 'Verifique o lançamento.',
        description: erros.map((e) => e.mensagem).join(' '),
        variant: 'destructive',
      })
      return
    }
    setProcessando(true)
    try {
      await criarParte({
        ativo: ativoId,
        obra: obraId,
        contrato: contratoId,
        data,
        frente,
        operador,
        hora_inicio: horaInicio,
        hora_fim: horaFim,
        horimetro_inicial: hi,
        horimetro_final: hf,
        minutos_produtivos: mp,
        minutos_parados: paradas
          .filter((p) => p.motivo && Number(p.minutos) > 0)
          .map((p) => ({ motivo: p.motivo, minutos: Math.round(Number(p.minutos)) })),
        descricao_servico: descricao,
        justificativa_divergencia: justificativa,
        status: 'Lançada',
        criado_por: usuario?.name || '',
      })
      // horímetro atual do ativo acompanha o maior valor
      if (ativoSelecionado && hf > ativoSelecionado.horimetro) {
        await import('@/services/equipamentos').then((m) =>
          m.atualizarAtivo(ativoId, { horimetro: hf }),
        )
      }
      toast({ title: 'Parte diária lançada.' })
      limparForm()
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao lançar parte.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  function limparForm() {
    setContratoId('')
    setData(hojeISO())
    setFrente('')
    setOperador('')
    setHoraInicio('07:00')
    setHoraFim('17:00')
    setHorimetroInicial('')
    setHorimetroFinal('')
    setMinutosProd('')
    setParadas([])
    setDescricao('')
    setJustificativa('')
  }

  async function aprovar(p: ParteDiaria) {
    setProcessando(true)
    try {
      await atualizarParte(p.id, {
        status: 'Aprovada',
        aprovada_por: usuario?.name || '',
        aprovada_em: new Date().toISOString(),
      })
      toast({ title: 'Parte aprovada — agora está travada.' })
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao aprovar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function estornar(p: ParteDiaria) {
    if (!estornoJustificativa.trim()) {
      toast({
        title: 'Justificativa obrigatória para estornar parte aprovada.',
        variant: 'destructive',
      })
      return
    }
    setProcessando(true)
    try {
      await atualizarParte(p.id, {
        status: 'Estornada',
        estorno_justificativa: estornoJustificativa,
      })
      toast({ title: 'Parte estornada.' })
      setEstornoId('')
      setEstornoJustificativa('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao estornar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  const partesFiltradas = useMemo(
    () => (filtroAtivo ? partes.filter((p) => p.ativo === filtroAtivo) : partes),
    [partes, filtroAtivo],
  )

  if (carregando) return null

  return (
    <div className="space-y-6">
      <CartaoEquip>
        <h3 className="mb-3 font-semibold text-slate-800">Lançar parte diária</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Rotulo htmlFor="pd-ativo">Ativo (classes C e D)</Rotulo>
            <select
              id="pd-ativo"
              className={inputCls}
              value={ativoId}
              onChange={(e) => setAtivoId(e.target.value)}
            >
              <option value="">Selecione…</option>
              {ativosPartes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.codigo_caf} — {a.descricao} ({a.classe})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="pd-obra">Obra</Rotulo>
            <select
              id="pd-obra"
              className={inputCls}
              value={obraId}
              onChange={(e) => setObraId(e.target.value)}
            >
              <option value="">Selecione…</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="pd-contrato">Contrato de locação (opcional)</Rotulo>
            <select
              id="pd-contrato"
              className={inputCls}
              value={contratoId}
              onChange={(e) => setContratoId(e.target.value)}
            >
              <option value="">— sem contrato —</option>
              {contratos
                .filter((c) => c.status === 'Ativo')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.locador}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="pd-data">Data</Rotulo>
            <input
              id="pd-data"
              type="date"
              className={inputCls}
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-frente">Frente / serviço</Rotulo>
            <input
              id="pd-frente"
              className={inputCls}
              value={frente}
              onChange={(e) => setFrente(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-operador">Operador</Rotulo>
            <input
              id="pd-operador"
              className={inputCls}
              value={operador}
              onChange={(e) => setOperador(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-hi">Horímetro inicial (h)</Rotulo>
            <input
              id="pd-hi"
              inputMode="decimal"
              className={inputCls}
              value={horimetroInicial}
              onChange={(e) => setHorimetroInicial(e.target.value)}
              placeholder="0,0"
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-hf">Horímetro final (h)</Rotulo>
            <input
              id="pd-hf"
              inputMode="decimal"
              className={inputCls}
              value={horimetroFinal}
              onChange={(e) => setHorimetroFinal(e.target.value)}
              placeholder="0,0"
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-horas">Jornada</Rotulo>
            <div className="flex items-center gap-2">
              <input
                id="pd-hora-ini"
                type="time"
                className={inputCls}
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
              />
              <span className="text-slate-500">até</span>
              <input
                id="pd-hora-fim"
                type="time"
                className={inputCls}
                value={horaFim}
                onChange={(e) => setHoraFim(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Rotulo htmlFor="pd-prod">Horas produtivas (minutos inteiros)</Rotulo>
            <input
              id="pd-prod"
              inputMode="numeric"
              className={inputCls}
              value={minutosProd}
              onChange={(e) => setMinutosProd(e.target.value.replace(/\D/g, ''))}
              placeholder="480"
            />
            <p className="mt-1 text-xs text-slate-500">
              {minutosProd
                ? `${minutosEmHoras(Number(minutosProd))} (${horas1(Number(minutosProd) / 60)} h)`
                : 'ex.: 480 = 8,0 h'}
            </p>
          </div>
          <div>
            <Rotulo>Horas paradas por motivo (minutos inteiros)</Rotulo>
            {paradas.length === 0 && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={() => setParadas([{ motivo: MOTIVOS_PARADA_SUGERIDOS[0], minutos: '' }])}
              >
                Adicionar parada
              </Button>
            )}
            {paradas.map((p, i) => (
              <div key={i} className="mb-2 flex items-center gap-2">
                <select
                  aria-label={`Motivo da parada ${i + 1}`}
                  className={inputCls}
                  value={p.motivo}
                  onChange={(e) => {
                    const nova = [...paradas]
                    nova[i] = { ...nova[i], motivo: e.target.value }
                    setParadas(nova)
                  }}
                >
                  {MOTIVOS_PARADA_SUGERIDOS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Minutos parados ${i + 1}`}
                  inputMode="numeric"
                  className={inputMin}
                  value={p.minutos}
                  onChange={(e) => {
                    const nova = [...paradas]
                    nova[i] = { ...nova[i], minutos: e.target.value.replace(/\D/g, '') }
                    setParadas(nova)
                  }}
                  placeholder="min"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Remover parada ${i + 1}`}
                  onClick={() => setParadas(paradas.filter((_, ix) => ix !== i))}
                >
                  ✕
                </Button>
              </div>
            ))}
            {paradas.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  setParadas([...paradas, { motivo: MOTIVOS_PARADA_SUGERIDOS[0], minutos: '' }])
                }
              >
                Adicionar outra parada
              </Button>
            )}
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Rotulo htmlFor="pd-desc">Descrição do serviço</Rotulo>
            <textarea
              id="pd-desc"
              className={inputCls}
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="pd-just">Justificativa de divergência de horímetro</Rotulo>
            <textarea
              id="pd-just"
              className={inputCls}
              rows={2}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Obrigatória se o horímetro inicial divergir do último lançamento"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <Button className="min-h-11" disabled={processando} onClick={salvar}>
            Lançar parte
          </Button>
        </div>
      </CartaoEquip>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-800">
            Partes lançadas ({partesFiltradas.length})
          </h2>
          <select
            aria-label="Filtrar por ativo"
            className={inputCls + ' max-w-xs'}
            value={filtroAtivo}
            onChange={(e) => setFiltroAtivo(e.target.value)}
          >
            <option value="">Todos os ativos</option>
            {ativosPartes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.codigo_caf} — {a.descricao}
              </option>
            ))}
          </select>
        </div>
        {partesFiltradas.length === 0 ? (
          <Vazio>Nenhuma parte diária lançada.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {partesFiltradas.map((p) => {
              const ativo = ativos.find((a) => a.id === p.ativo)
              const obra = obras.find((o) => o.id === p.obra)
              const minutosParados = (p.minutos_parados || []).reduce(
                (s, m) => s + (m.minutos || 0),
                0,
              )
              return (
                <CartaoEquip key={p.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <BadgeStatusEquip
                      status={
                        p.status === 'Aprovada'
                          ? 'Em uso'
                          : p.status === 'Estornada'
                            ? 'Bloqueado'
                            : 'Reservado'
                      }
                    />
                    <span className="text-xs text-slate-500">{p.status}</span>
                    <span className="ml-auto text-xs text-slate-500">{dataBR(p.data)}</span>
                  </div>
                  <p className="mt-2 font-medium text-slate-900">
                    {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Ativo'}
                  </p>
                  <p className="text-sm text-slate-600">{obra?.nome || ''}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      p.frente,
                      p.operador ? `oper. ${p.operador}` : '',
                      `${p.hora_inicio}–${p.hora_fim}`,
                      `horím. ${numeroBR(p.horimetro_inicial)} → ${numeroBR(p.horimetro_final)} h`,
                      `prod. ${horas1(p.minutos_produtivos / 60)} h`,
                      minutosParados ? `parado ${horas1(minutosParados / 60)} h` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {p.descricao_servico && (
                    <p className="mt-1 text-xs text-slate-600">{p.descricao_servico}</p>
                  )}
                  {p.justificativa_divergencia && (
                    <p className="mt-1 text-xs text-amber-700">
                      Justificativa: {p.justificativa_divergencia}
                    </p>
                  )}
                  {p.status === 'Lançada' && (
                    <div className="mt-2">
                      <Button
                        size="sm"
                        className="min-h-11"
                        disabled={processando}
                        onClick={() => aprovar(p)}
                      >
                        Aprovar (engenheiro)
                      </Button>
                    </div>
                  )}
                  {p.status === 'Aprovada' && (
                    <div className="mt-2">
                      {estornoId === p.id ? (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            aria-label="Justificativa do estorno"
                            className={inputCls}
                            value={estornoJustificativa}
                            onChange={(e) => setEstornoJustificativa(e.target.value)}
                            placeholder="Justificativa do estorno"
                          />
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-11"
                            disabled={processando}
                            onClick={() => estornar(p)}
                          >
                            Confirmar estorno
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-11"
                            onClick={() => {
                              setEstornoId('')
                              setEstornoJustificativa('')
                            }}
                          >
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => setEstornoId(p.id)}
                        >
                          Estornar (com justificativa)
                        </Button>
                      )}
                    </div>
                  )}
                  {p.status === 'Estornada' && p.estorno_justificativa && (
                    <p className="mt-1 text-xs text-red-700">Estorno: {p.estorno_justificativa}</p>
                  )}
                </CartaoEquip>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
