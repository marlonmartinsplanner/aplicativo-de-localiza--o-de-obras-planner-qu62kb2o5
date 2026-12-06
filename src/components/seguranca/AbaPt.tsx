// Aba PT — Fase 2 SST: Permissão de Trabalho por tipo, APR vinculada obrigatória,
// executantes só aptos (semáforo da Fase 1), checklist do verso por tipo
// emitente × executante, quadro de PTs abertas, fechamento com motivo e expiração.
// Regras duras também no hook sst.pb.js.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { hojeISO, dataHoraBR } from '@/services/seguranca'
import { statusAptidao } from '@/services/seguranca'
import {
  aprValida,
  criarPt,
  executantesDe,
  fecharPt,
  incluirExecutantePt,
  listarAprs,
  listarPts,
  versoDaPt,
} from '@/services/seguranca2'
import type { Apr, ItemVersoPt, Pt, TipoPt } from '@/types/seguranca2'
import { listarColaboradoresSst } from '@/services/seguranca'
import type { ColaboradorSst } from '@/types/seguranca'
import { CabecalhoSst } from './CabecalhoSst'
import { CartaoEquip as CartaoSst, Rotulo as RotuloSst, inputCls as inputSst } from './uiSst'

const TIPOS_PT: { v: TipoPt; label: string }[] = [
  { v: 'Altura (NR-35)', label: 'Altura (NR-35)' },
  { v: 'Espaço confinado (NR-33)', label: 'Espaço confinado (NR-33)' },
  { v: 'Escavação', label: 'Escavação' },
  { v: 'Eletricidade (NR-10)', label: 'Eletricidade (NR-10)' },
  { v: 'Trabalho a quente', label: 'Trabalho a quente' },
  { v: 'Içamento de carga', label: 'Içamento de carga' },
  { v: 'Outros', label: 'Outros' },
]

function dataBR(v?: string): string {
  if (!v) return '—'
  const [a, m, d] = v.slice(0, 10).split('-')
  return d ? `${d}/${m}/${a}` : v
}

function SeloPt({ p }: { p: Pt }) {
  const cls =
    p.status === 'Aberta'
      ? 'bg-green-900/60 text-green-200 border-green-700'
      : p.status === 'Fechada'
        ? 'bg-slate-800 text-slate-300 border-slate-600'
        : p.status === 'Cancelada'
          ? 'bg-red-900/60 text-red-200 border-red-700'
          : 'bg-amber-900/60 text-amber-200 border-amber-700'
  return <Badge className={cls}>{p.status}</Badge>
}

export default function AbaPt({
  idAbrir,
  aoConsumirAbrir,
}: {
  idAbrir?: string
  aoConsumirAbrir?: () => void
}) {
  const [obras, setObras] = useState<Obra[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [pts, setPts] = useState<Pt[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('')
  const [filtroTexto, setFiltroTexto] = useState('')

  // ----- modal nova PT
  const [modalPt, setModalPt] = useState(false)
  const [obraId, setObraId] = useState('')
  const [tipo, setTipo] = useState<TipoPt>('Altura (NR-35)')
  const [atividade, setAtividade] = useState('')
  const [local, setLocal] = useState('')
  const [aprId, setAprId] = useState('')
  const [emitente, setEmitente] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [executantes, setExecutantes] = useState<string[]>([])
  const [versos, setVersos] = useState<ItemVersoPt[]>([])

  // ----- incluir executante na PT aberta
  const [ptExec, setPtExec] = useState<Pt | null>(null)
  const [execIncluir, setExecIncluir] = useState('')

  // ----- fechamento
  const [ptFechar, setPtFechar] = useState<Pt | null>(null)
  const [fechStatus, setFechStatus] = useState<'Fechada' | 'Cancelada'>('Fechada')
  const [fechMotivo, setFechMotivo] = useState('')
  const [fechIrr, setFechIrr] = useState('')
  const [fechResp, setFechResp] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, a, p, c] = await Promise.all([
        listarObras(),
        listarAprs(),
        listarPts(),
        listarColaboradoresSst(),
      ])
      setObras(o)
      setAprs(a)
      setPts(p)
      setColabs(c)
      if (idAbrir) {
        const alvo = p.find((x) => x.id === idAbrir)
        if (alvo) setPtExec(alvo)
        aoConsumirAbrir?.()
      }
    } catch (e) {
      toast({
        title: 'Erro ao carregar PTs',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [idAbrir, aoConsumirAbrir])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const abertas = useMemo(() => pts.filter((p) => p.status === 'Aberta'), [pts])
  const ptsFiltradas = useMemo(
    () =>
      pts.filter(
        (p) =>
          (!filtroObra || filtroObra === 'all' || p.obra === filtroObra) &&
          (!filtroTexto ||
            p.atividade.toLowerCase().includes(filtroTexto.toLowerCase()) ||
            (p.emitente || '').toLowerCase().includes(filtroTexto.toLowerCase())),
      ),
    [pts, filtroObra, filtroTexto],
  )
  const aprsAprovadas = useMemo(() => aprs.filter((a) => aprValida(a).ok), [aprs])

  const nomeObra = (id?: string) => obras.find((o) => o.id === id)?.nome || '—'

  function abrirModalPt() {
    setObraId('')
    setTipo('Altura (NR-35)')
    setAtividade('')
    setLocal('')
    setAprId('')
    setEmitente('')
    setInicio(hojeISO())
    setFim(hojeISO())
    setExecutantes([])
    setVersos([])
    setModalPt(true)
  }

  function escolherApr(id: string) {
    setAprId(id)
    const apr = aprs.find((a) => a.id === id)
    if (apr) {
      setObraId(apr.obra)
      setAtividade(apr.atividade)
      setLocal(apr.local || '')
    }
    setVersos([...versoDaPt(tipo, 'Emitente'), ...versoDaPt(tipo, 'Executante')])
  }

  function escolherTipo(t: TipoPt) {
    setTipo(t)
    setVersos([...versoDaPt(t, 'Emitente'), ...versoDaPt(t, 'Executante')])
  }

  async function salvarPt() {
    if (!aprId) {
      toast({
        title: 'APR vinculada é obrigatória',
        description: 'Emita e aprove uma APR antes de abrir a PT.',
        variant: 'destructive',
      })
      return
    }
    const apr = aprs.find((a) => a.id === aprId)
    const v = aprValida(apr)
    if (!v.ok) {
      toast({ title: 'APR não pode ser usada', description: v.motivo, variant: 'destructive' })
      return
    }
    if (!obraId || !atividade.trim() || !emitente.trim()) {
      toast({ title: 'Preencha obra, atividade e emitente', variant: 'destructive' })
      return
    }
    if (!versos.every((x) => x.resposta === 'S')) {
      toast({
        title: 'Checklist do verso incompleto',
        description: 'Todas as verificações do verso devem estar marcadas (S) para emitir a PT.',
        variant: 'destructive',
      })
      return
    }
    try {
      await criarPt({
        obra: obraId,
        apr: aprId,
        tipo,
        atividade: atividade.trim(),
        local: local.trim(),
        emitente: emitente.trim(),
        inicio: inicio || hojeISO(),
        fim: fim || hojeISO(),
        executantes: JSON.stringify(executantes),
        versos: JSON.stringify(versos),
        status: 'Aberta',
      })
      toast({ title: 'PT emitida', description: `Expira em ${dataBR(fim || hojeISO())}.` })
      setModalPt(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao emitir PT',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function incluirExecutante() {
    if (!ptExec || !execIncluir) return
    const col = colabs.find((c) => c.id === execIncluir)
    if (!col) return
    const apt = statusAptidao(col)
    if (!apt.apto) {
      toast({
        title: 'Colaborador inapto',
        description: apt.motivo || 'Colaborador sem aptidão para inclusão na PT.',
        variant: 'destructive',
      })
      return
    }
    try {
      await incluirExecutantePt({ pt: ptExec.id, colaborador: execIncluir, ciencia_hash: '' })
      toast({ title: 'Executante incluído' })
      setExecIncluir('')
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao incluir executante',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function fechar() {
    if (!ptFechar) return
    if (!fechMotivo.trim() || !fechResp.trim()) {
      toast({ title: 'Motivo e responsável são obrigatórios', variant: 'destructive' })
      return
    }
    try {
      await fecharPt(ptFechar.id, {
        status: fechStatus,
        fechamento_motivo: fechMotivo.trim(),
        fechamento_irregularidades: fechIrr.trim(),
        fechamento_responsavel: fechResp.trim(),
      })
      toast({ title: `PT ${ptFechar.numero || ''} ${fechStatus.toLowerCase()}` })
      setPtFechar(null)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao fechar PT',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  if (carregando) {
    return <p className="text-sm text-slate-400">Carregando PTs…</p>
  }

  return (
    <div className="space-y-4">
      <CabecalhoSst
        codigo="FOR-SST-07"
        revisao="rev.00"
        titulo="Permissão de Trabalho (PT)"
        subtitulo="APR vinculada obrigatória · executantes aptos · expira no fim do período"
      />

      {/* quadro PTs abertas agora */}
      <CartaoSst titulo={`PTs abertas agora (${abertas.length})`}>
        {abertas.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma PT aberta neste momento.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {abertas.map((p) => {
              const expiraHoje = (p.fim || '').slice(0, 10) <= hojeISO()
              return (
                <button
                  key={p.id}
                  type="button"
                  className="rounded-lg border border-slate-700 bg-slate-900/60 p-3 text-left hover:border-sky-600"
                  onClick={() => setPtExec(p)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-sky-300">
                      {p.numero || p.id.slice(0, 6)}
                    </span>
                    <span className="font-medium text-slate-100">{p.tipo}</span>
                    {expiraHoje && (
                      <Badge className="border-red-700 bg-red-900/60 text-red-200">
                        Expira hoje
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {p.atividade} · {nomeObra(p.obra)} · até {dataBR(p.fim)}
                  </p>
                </button>
              )
            })}
          </div>
        )}
      </CartaoSst>

      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={abrirModalPt}>
          Emitir PT
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Input
            placeholder="Filtrar por atividade/emitente…"
            className={cn(inputSst, 'w-56')}
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
          />
          <Select value={filtroObra} onValueChange={setFiltroObra}>
            <SelectTrigger className={cn(inputSst, 'w-56')}>
              <SelectValue placeholder="Todas as obras" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as obras</SelectItem>
              {obras.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <CartaoSst titulo={`Todas as PTs (${ptsFiltradas.length})`}>
        {ptsFiltradas.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma PT encontrada com esse filtro.</p>
        ) : (
          <div className="space-y-2">
            {ptsFiltradas.map((p) => (
              <div key={p.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-sky-300">
                    {p.numero || p.id.slice(0, 6)}
                  </span>
                  <span className="font-medium text-slate-100">{p.tipo}</span>
                  <SeloPt p={p} />
                  {(p.fim || '').slice(0, 10) <= hojeISO() && p.status === 'Aberta' && (
                    <Badge className="border-red-700 bg-red-900/60 text-red-200">Expirada</Badge>
                  )}
                  <span className="ml-auto text-xs text-slate-400">
                    {nomeObra(p.obra)} · {dataHoraBR(p.created)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {p.atividade} · APR {aprs.find((a) => a.id === p.apr)?.codigo || '—'} · emitente{' '}
                  {p.emitente || '—'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-600"
                    onClick={() => setPtExec(p)}
                  >
                    Detalhes
                  </Button>
                  {p.status === 'Aberta' && (
                    <>
                      <Button
                        size="sm"
                        className="bg-sky-700 hover:bg-sky-600"
                        onClick={() => {
                          setPtFechar(p)
                          setFechStatus('Fechada')
                          setFechMotivo('')
                          setFechIrr('')
                          setFechResp('')
                        }}
                      >
                        Fechar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-800 text-red-300 hover:bg-red-950"
                        onClick={() => {
                          setPtFechar(p)
                          setFechStatus('Cancelada')
                          setFechMotivo('')
                          setFechIrr('')
                          setFechResp('')
                        }}
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CartaoSst>

      {/* -------- modal nova PT -------- */}
      <Dialog open={modalPt} onOpenChange={setModalPt}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Emitir PT</DialogTitle>
            <DialogDescription>
              A APR vinculada precisa estar aprovada e dentro da validade.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="pt-apr">APR vinculada *</RotuloSst>
                <Select value={aprId} onValueChange={escolherApr}>
                  <SelectTrigger id="pt-apr" className={inputSst}>
                    <SelectValue placeholder="Selecione a APR aprovada…" />
                  </SelectTrigger>
                  <SelectContent>
                    {aprsAprovadas.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.codigo} — {a.atividade}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {aprId && (
                  <p className="mt-1 text-xs text-slate-400">
                    {aprValida(aprs.find((a) => a.id === aprId)).ok
                      ? 'APR válida ✓'
                      : aprValida(aprs.find((a) => a.id === aprId)).motivo}
                  </p>
                )}
              </div>
              <div>
                <RotuloSst htmlFor="pt-tipo">Tipo de PT *</RotuloSst>
                <Select value={tipo} onValueChange={(v) => escolherTipo(v as TipoPt)}>
                  <SelectTrigger id="pt-tipo" className={inputSst}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_PT.map((t) => (
                      <SelectItem key={t.v} value={t.v}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="pt-obra">Obra *</RotuloSst>
                <Select value={obraId} onValueChange={setObraId}>
                  <SelectTrigger id="pt-obra" className={inputSst}>
                    <SelectValue placeholder="Selecione…" />
                  </SelectTrigger>
                  <SelectContent>
                    {obras.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="pt-emit">Emitente</RotuloSst>
                <Input
                  id="pt-emit"
                  className={inputSst}
                  value={emitente}
                  onChange={(e) => setEmitente(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-ativ">Atividade *</RotuloSst>
                <Input
                  id="pt-ativ"
                  className={inputSst}
                  value={atividade}
                  onChange={(e) => setAtividade(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-local">Local</RotuloSst>
                <Input
                  id="pt-local"
                  className={inputSst}
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-inicio">Início</RotuloSst>
                <Input
                  id="pt-inicio"
                  type="date"
                  className={inputSst}
                  value={inicio}
                  onChange={(e) => setInicio(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-fim">Fim (expira)</RotuloSst>
                <Input
                  id="pt-fim"
                  type="date"
                  className={inputSst}
                  value={fim}
                  onChange={(e) => setFim(e.target.value)}
                />
              </div>
            </div>

            {/* executantes */}
            <div>
              <RotuloSst>Executantes (só aptos entram)</RotuloSst>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-700 p-2">
                {colabs.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum colaborador SST cadastrado.</p>
                )}
                {colabs.map((c) => {
                  const apt = statusAptidao(c)
                  return (
                    <label
                      key={c.id}
                      className={cn(
                        'flex items-center gap-2 text-sm',
                        apt.apto ? 'text-slate-200' : 'text-red-300',
                      )}
                    >
                      <Checkbox
                        checked={executantes.includes(c.id)}
                        disabled={!apt.apto}
                        onCheckedChange={() =>
                          setExecutantes((x) =>
                            x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id],
                          )
                        }
                      />
                      <span>{c.nome}</span>
                      {!apt.apto && (
                        <Badge className="border-red-700 bg-red-900/60 text-red-200">Inapto</Badge>
                      )}
                    </label>
                  )
                })}
              </div>
            </div>

            {/* verso */}
            <div>
              <RotuloSst>Checklist do verso (emitente × executante)</RotuloSst>
              <div className="space-y-1 rounded-lg border border-slate-700 p-2">
                {versos.length === 0 && (
                  <p className="text-xs text-slate-400">
                    Escolha a APR e o tipo para carregar o verso.
                  </p>
                )}
                {versos.map((v, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Checkbox
                      id={`verso-${i}`}
                      checked={v.resposta === 'S'}
                      onCheckedChange={(val) =>
                        setVersos((vs) =>
                          vs.map((x, j) => (j === i ? { ...x, resposta: val ? 'S' : 'N' } : x)),
                        )
                      }
                    />
                    <Label htmlFor={`verso-${i}`} className="flex-1 text-sm text-slate-200">
                      <span className="mr-2 text-xs uppercase text-slate-500">{v.grupo}</span>
                      {v.pergunta}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setModalPt(false)}
            >
              Cancelar
            </Button>
            <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={() => void salvarPt()}>
              Emitir PT
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal executantes da PT -------- */}
      <Dialog open={!!ptExec} onOpenChange={(v) => !v && setPtExec(null)}>
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>PT {ptExec?.numero || ptExec?.id.slice(0, 6)}</DialogTitle>
            <DialogDescription>
              {ptExec?.tipo} · {ptExec?.atividade} · até {dataBR(ptExec?.fim)}
            </DialogDescription>
          </DialogHeader>
          {ptExec && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-700 p-3 text-sm text-slate-300">
                <p>
                  <strong>APR:</strong> {aprs.find((a) => a.id === ptExec.apr)?.codigo || '—'}
                </p>
                <p>
                  <strong>Emitente:</strong> {ptExec.emitente || '—'}
                </p>
                <p>
                  <strong>Status:</strong> {ptExec.status} · <strong>Expira:</strong>{' '}
                  {dataBR(ptExec.fim)}
                </p>
                <p className="mt-2 whitespace-pre-line text-xs text-slate-400">
                  {ptExec.observacoes || ''}
                </p>
              </div>
              {ptExec.status === 'Aberta' && (
                <div className="rounded-lg border border-slate-700 p-3">
                  <RotuloSst htmlFor="pt-novo-exec">Incluir executante</RotuloSst>
                  <div className="flex gap-2">
                    <Select value={execIncluir} onValueChange={setExecIncluir}>
                      <SelectTrigger id="pt-novo-exec" className={inputSst}>
                        <SelectValue placeholder="Colaborador…" />
                      </SelectTrigger>
                      <SelectContent>
                        {colabs.map((c) => {
                          const apt = statusAptidao(c)
                          return (
                            <SelectItem key={c.id} value={c.id} disabled={!apt.apto}>
                              {c.nome}
                              {!apt.apto ? ' — inapto' : ''}
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                    <Button
                      className="bg-sky-700 hover:bg-sky-600"
                      onClick={() => void incluirExecutante()}
                    >
                      Incluir
                    </Button>
                  </div>
                </div>
              )}
              <div>
                <RotuloSst>Executantes da PT</RotuloSst>
                <ul className="space-y-1 text-sm text-slate-200">
                  {executantesDe(ptExec).map((id) => (
                    <li key={id}>{colabs.find((c) => c.id === id)?.nome || id.slice(0, 6)}</li>
                  ))}
                  {executantesDe(ptExec).length === 0 && (
                    <li className="text-slate-400">Nenhum.</li>
                  )}
                </ul>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="border-slate-600" onClick={() => setPtExec(null)}>
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal fechamento -------- */}
      <Dialog open={!!ptFechar} onOpenChange={(v) => !v && setPtFechar(null)}>
        <DialogContent className="max-w-lg border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>
              {fechStatus === 'Fechada' ? 'Fechar' : 'Cancelar'} PT {ptFechar?.numero}
            </DialogTitle>
            <DialogDescription>Motivo obrigatório — fica na trilha de auditoria.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="fech-motivo">Motivo *</RotuloSst>
              <Textarea
                id="fech-motivo"
                className={inputSst}
                rows={2}
                value={fechMotivo}
                onChange={(e) => setFechMotivo(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="fech-irr">Irregularidades observadas</RotuloSst>
              <Textarea
                id="fech-irr"
                className={inputSst}
                rows={2}
                value={fechIrr}
                onChange={(e) => setFechIrr(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="fech-resp">Responsável pelo fechamento *</RotuloSst>
              <Input
                id="fech-resp"
                className={inputSst}
                value={fechResp}
                onChange={(e) => setFechResp(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setPtFechar(null)}
            >
              Voltar
            </Button>
            <Button
              className={
                fechStatus === 'Fechada'
                  ? 'bg-emerald-700 hover:bg-emerald-600'
                  : 'bg-red-800 hover:bg-red-700'
              }
              onClick={() => void fechar()}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
