// Sub-aba Manutenção — planos preventivos (tempo/horas/km), ordens de serviço
// preventivas/corretivas. Preventiva vencida bloqueia o ativo e gera OS.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  Carregando,
  Vazio,
  dataHoraBR,
  moedaBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import {
  listarPlanos,
  criarPlano,
  atualizarPlano,
  listarOS,
  criarOS,
  atualizarOS,
  listarAtivos,
  atualizarAtivo,
  registrarEvento,
  agoraISO,
} from '@/services/equipamentos'
import { preventivaVencida } from '@/utils/regrasEquipamentos'
import type { Ativo, OrdemServico, PlanoManutencao } from '@/types/equipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export function AbaManutencao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [planos, setPlanos] = useState<PlanoManutencao[]>([])
  const [os, setOs] = useState<OrdemServico[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)

  // form novo plano
  const [planoAtivo, setPlanoAtivo] = useState('')
  const [nomePlano, setNomePlano] = useState('')
  const [porTempo, setPorTempo] = useState('')
  const [porHoras, setPorHoras] = useState('')
  const [porKm, setPorKm] = useState('')

  // form nova OS
  const [osAtivo, setOsAtivo] = useState('')
  const [osTipo, setOsTipo] = useState<'Preventiva' | 'Corretiva'>('Corretiva')
  const [osProblema, setOsProblema] = useState('')
  const [osParado, setOsParado] = useState(false)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [p, o, a] = await Promise.all([listarPlanos(), listarOS(), listarAtivos()])
      setPlanos(p)
      setOs(o)
      setAtivos(a)
    } catch (e) {
      toast({
        title: 'Erro ao carregar manutenção.',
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

  function diasDesde(iso: string | null | undefined): number | null {
    if (!iso) return null
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''))
    if (isNaN(d.getTime())) return null
    return Math.floor((Date.now() - d.getTime()) / 86400000)
  }

  const estadoPlanos = useMemo(
    () =>
      planos.map((p) => {
        const ativo = p.ativo ? ativos.find((a) => a.id === p.ativo) : undefined
        // última OS preventiva CONCLUÍDA deste plano/ativo
        const ultima = os
          .filter((o) => o.tipo === 'Preventiva' && o.status === 'Concluída' && o.ativo === p.ativo)
          .sort((x, y) => (x.concluida_em < y.concluida_em ? 1 : -1))[0]
        const vencida = preventivaVencida({
          por_tempo_dias: p.por_tempo_dias,
          por_horas: p.por_horas,
          por_km: p.por_km,
          diasDesdeUltima: ultima?.concluida_em
            ? diasDesde(ultima.concluida_em.slice(0, 10))
            : null,
          horasDesdeUltima: ultima && ativo ? ativo.horimetro - (ultima.horas ?? 0) : null,
          kmDesdeUltima: null,
        })
        return { plano: p, ativo, vencida, ultima }
      }),
    [planos, os, ativos],
  )

  async function criarPlanoNovo() {
    if (!planoAtivo || !nomePlano.trim()) {
      toast({ title: 'Informe o ativo e o nome do plano.', variant: 'destructive' })
      return
    }
    if (!porTempo && !porHoras && !porKm) {
      toast({ title: 'Informe ao menos um critério (dias, horas ou km).', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarPlano({
        nome: nomePlano,
        ativo: planoAtivo,
        por_tempo_dias: porTempo ? Number(porTempo) : null,
        por_horas: porHoras ? Number(porHoras) : null,
        por_km: porKm ? Number(porKm) : null,
        ativo_plano: true,
        criado_por: usuario?.id || '',
      })
      toast({ title: 'Plano preventivo criado.' })
      setNomePlano('')
      setPorTempo('')
      setPorHoras('')
      setPorKm('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao criar plano.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function gerarOSPreventiva(info: {
    plano: PlanoManutencao
    ativo?: Ativo
    vencida: boolean
  }) {
    if (!info.vencida || !info.ativo) return
    setProcessando(true)
    try {
      await criarOS({
        ativo: info.ativo.id,
        tipo: 'Preventiva',
        problema: `Preventiva vencida — ${info.plano.nome}`,
        executor: '',
        plano: info.plano.id,
        criado_por: usuario?.id || '',
      })
      await atualizarAtivo(info.ativo.id, {
        status: 'Bloqueado',
        bloqueado: true,
        motivo_bloqueio: 'Manutenção preventiva vencida (tempo/horas)',
      })
      await registrarEvento({
        ativo: info.ativo.id,
        tipo: 'Bloqueio',
        de: info.ativo.status,
        para: 'Bloqueado',
        detalhe: `Preventiva vencida (${info.plano.nome}) — OS preventiva gerada`,
        usuario: usuario?.name || '—',
      })
      toast({ title: 'OS preventiva gerada e ativo bloqueado.', variant: 'destructive' })
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao gerar OS.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function abrirOSCorretiva() {
    if (!osAtivo || !osProblema.trim()) {
      toast({ title: 'Informe o ativo e o problema.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarOS({
        ativo: osAtivo,
        tipo: 'Corretiva',
        problema: osProblema,
        parado_de: osParado ? agoraISO() : '',
        criado_por: usuario?.id || '',
      })
      if (osParado) {
        await atualizarAtivo(osAtivo, {
          status: 'Em manutenção',
          bloqueado: true,
          motivo_bloqueio: 'OS corretiva aberta com ativo parado',
        })
        await registrarEvento({
          ativo: osAtivo,
          tipo: 'Manutenção',
          de: '',
          para: 'Em manutenção',
          detalhe: `OS corretiva aberta (parado) — ${osProblema}`,
          usuario: usuario?.name || '—',
        })
      }
      toast({ title: 'OS corretiva aberta.' })
      setOsAtivo('')
      setOsProblema('')
      setOsParado(false)
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao abrir OS.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function concluirOS(o: OrdemServico) {
    setProcessando(true)
    try {
      await atualizarOS(o.id, { status: 'Concluída', concluida_em: agoraISO() })
      // Conclusão de preventiva reativa o ativo (se não houver outro bloqueio)
      if (o.tipo === 'Preventiva') {
        await atualizarAtivo(o.ativo, {
          status: 'Disponível',
          bloqueado: false,
          motivo_bloqueio: '',
        })
        await registrarEvento({
          ativo: o.ativo,
          tipo: 'Desbloqueio',
          de: 'Bloqueado',
          para: 'Disponível',
          detalhe: `Preventiva ${o.numero} concluída`,
          usuario: usuario?.name || '—',
        })
      }
      toast({ title: `OS ${o.numero} concluída.` })
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao concluir OS.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  if (carregando) return <Carregando />

  const osAbertas = os.filter((o) => o.status === 'Aberta' || o.status === 'Em execução')

  return (
    <div className="space-y-6">
      {/* Planos preventivos */}
      <section>
        <h2 className="mb-2 font-semibold text-slate-800">Planos preventivos ({planos.length})</h2>
        {planos.length === 0 ? (
          <Vazio>Nenhum plano cadastrado.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {estadoPlanos.map(({ plano, ativo, vencida, ultima }) => (
              <CartaoEquip key={plano.id} className={vencida ? 'border-red-300 bg-red-50/60' : ''}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{plano.nome}</h3>
                  {vencida ? (
                    <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                      VENCIDA
                    </span>
                  ) : (
                    <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Em dia
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Sem ativo vinculado'}
                  {ativo ? ` · horímetro ${numeroBR(ativo.horimetro)} h` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {[
                    plano.por_tempo_dias && `a cada ${plano.por_tempo_dias} dias`,
                    plano.por_horas && `a cada ${plano.por_horas} h`,
                    plano.por_km && `a cada ${plano.por_km} km`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Sem critério'}
                  {ultima?.concluida_em
                    ? ` · última: ${dataHoraBR(ultima.concluida_em)}`
                    : ' · nunca realizada'}
                </p>
                {vencida && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      className="min-h-11"
                      variant="destructive"
                      disabled={processando || !ativo}
                      onClick={() => gerarOSPreventiva({ plano, ativo, vencida })}
                    >
                      Gerar OS preventiva e bloquear
                    </Button>
                  </div>
                )}
              </CartaoEquip>
            ))}
          </div>
        )}
      </section>

      {/* Ordens de serviço */}
      <section>
        <h2 className="mb-2 font-semibold text-slate-800">
          Ordens de serviço abertas ({osAbertas.length})
        </h2>
        {osAbertas.length === 0 ? (
          <Vazio>Nenhuma OS aberta.</Vazio>
        ) : (
          <ul className="space-y-1.5">
            {osAbertas.map((o) => {
              const ativo = ativos.find((a) => a.id === o.ativo)
              return (
                <li
                  key={o.id}
                  className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-800">{o.numero}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        o.tipo === 'Preventiva'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {o.tipo}
                    </span>
                    <span className="text-slate-700">
                      {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : o.ativo}
                    </span>
                  </div>
                  <p className="text-slate-600">{o.problema}</p>
                  <p className="text-[11px] text-slate-500">
                    aberta em {dataHoraBR(o.aberta_em)}
                    {o.parado_de ? ' · ativo PARADO' : ''}
                  </p>
                  <div className="mt-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-9"
                      disabled={processando}
                      onClick={() => concluirOS(o)}
                    >
                      Concluir
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Formulários */}
      <div className="grid gap-4 md:grid-cols-2">
        <CartaoEquip>
          <h3 className="mb-3 font-semibold text-slate-800">Novo plano preventivo</h3>
          <div className="space-y-3">
            <div>
              <Rotulo htmlFor="plano-ativo">Ativo</Rotulo>
              <select
                id="plano-ativo"
                className={inputCls}
                value={planoAtivo}
                onChange={(e) => setPlanoAtivo(e.target.value)}
              >
                <option value="">Selecione…</option>
                {ativos
                  .filter((a) => a.classe !== 'A')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo_caf} — {a.descricao}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="plano-nome">Nome do plano</Rotulo>
              <input
                id="plano-nome"
                className={inputCls}
                value={nomePlano}
                onChange={(e) => setNomePlano(e.target.value)}
                placeholder="Ex.: Troca de óleo 250h"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Rotulo htmlFor="plano-dias">Dias</Rotulo>
                <input
                  id="plano-dias"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  className={inputCls}
                  value={porTempo}
                  onChange={(e) => setPorTempo(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="plano-horas">Horas</Rotulo>
                <input
                  id="plano-horas"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.1"
                  className={inputCls}
                  value={porHoras}
                  onChange={(e) => setPorHoras(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="plano-km">Km</Rotulo>
                <input
                  id="plano-km"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  className={inputCls}
                  value={porKm}
                  onChange={(e) => setPorKm(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button className="min-h-11" disabled={processando} onClick={criarPlanoNovo}>
                Criar plano
              </Button>
            </div>
          </div>
        </CartaoEquip>

        <CartaoEquip>
          <h3 className="mb-3 font-semibold text-slate-800">Abrir OS corretiva</h3>
          <div className="space-y-3">
            <div>
              <Rotulo htmlFor="os-ativo">Ativo</Rotulo>
              <select
                id="os-ativo"
                className={inputCls}
                value={osAtivo}
                onChange={(e) => setOsAtivo(e.target.value)}
              >
                <option value="">Selecione…</option>
                {ativos
                  .filter((a) => a.classe !== 'A')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo_caf} — {a.descricao}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="os-problema">Problema relatado</Rotulo>
              <textarea
                id="os-problema"
                className={inputCls}
                rows={2}
                value={osProblema}
                onChange={(e) => setOsProblema(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={osParado}
                onChange={(e) => setOsParado(e.target.checked)}
                className="h-4 w-4"
              />
              Ativo parado (bloqueia o ativo até a conclusão)
            </label>
            <div className="flex justify-end">
              <Button className="min-h-11" disabled={processando} onClick={abrirOSCorretiva}>
                Abrir OS
              </Button>
            </div>
          </div>
        </CartaoEquip>
      </div>
    </div>
  )
}
