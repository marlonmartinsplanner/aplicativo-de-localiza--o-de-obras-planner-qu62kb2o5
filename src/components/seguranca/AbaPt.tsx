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
import type { Obra, Usuario } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { dataBR, dataHoraBR, statusAptidao } from '@/services/seguranca'
import { listarColaboradoresSst, listarEntregas } from '@/services/seguranca'
import {
  aprValida,
  criarPt,
  executantesDe,
  fecharPt,
  hojeISO,
  incluirExecutantePt,
  listarAprs,
  listarPts,
  versoDaPt,
} from '@/services/seguranca2'
import type { Apr, ItemVersoPt, Pt, TipoPt } from '@/types/seguranca2'
import { TIPOS_PT } from '@/types/seguranca2'
import type { ColaboradorSst, EntregaEpi } from '@/types/seguranca'
import { CabecalhoSst } from './CabecalhoSst'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { CartaoEquip as CartaoSst, Rotulo as RotuloSst, inputCls as inputSst } from './uiSst'

const idDe = (v: string | { id: string }): string => (typeof v === 'object' ? v.id : v)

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
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  // Alçadas (mesma regra da AbaApr): gravar exige EDITAR/MODIFICAR na aba
  // Segurança (podeGravar); alterar registro existente — fechar, cancelar ou
  // incluir executante — só pelo criador, papel Segurança/RH ou master
  // (Marlon/Carla via ehMaster). Regra permanente do projeto.
  const podeSalvarAba = podeGravar(nivel('Segurança'))
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }
  const [obras, setObras] = useState<Obra[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [pts, setPts] = useState<Pt[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [entregas, setEntregas] = useState<EntregaEpi[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('all')
  const [filtroTexto, setFiltroTexto] = useState('')

  // ----- modal nova PT
  const [modalPt, setModalPt] = useState(false)
  const [obraId, setObraId] = useState('')
  const [tipo, setTipo] = useState<TipoPt>('Altura (NR-35)')
  const [descricao, setDescricao] = useState('')
  const [setor, setSetor] = useState('')
  const [aprId, setAprId] = useState('')
  const [emitente, setEmitente] = useState('')
  const [responsavelEquipe, setResponsavelEquipe] = useState('')
  const [data, setData] = useState(hojeISO())
  const [horaInicio, setHoraInicio] = useState('08:00')
  const [horaFim, setHoraFim] = useState('17:00')
  const [executantes, setExecutantes] = useState<string[]>([])
  const [versos, setVersos] = useState<ItemVersoPt[]>([])

  // ----- detalhes da PT (executantes + verso)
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
      const [o, a, p, c, eg] = await Promise.all([
        listarObras(),
        listarAprs(),
        listarPts(),
        listarColaboradoresSst(),
        listarEntregas(),
      ])
      setObras(o)
      setAprs(a)
      setPts(p)
      setColabs(c)
      setEntregas(eg)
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
          (filtroObra === 'all' || idDe(p.obra) === filtroObra) &&
          (!filtroTexto ||
            p.descricao.toLowerCase().includes(filtroTexto.toLowerCase()) ||
            (p.emitente || '').toLowerCase().includes(filtroTexto.toLowerCase())),
      ),
    [pts, filtroObra, filtroTexto],
  )
  const aprsAprovadas = useMemo(() => aprs.filter((a) => aprValida(a).ok), [aprs])

  const nomeObra = (id?: string) => obras.find((o) => o.id === id)?.nome || '—'
  const codigoApr = (p: Pt) =>
    typeof p.apr === 'object' ? p.apr?.codigo : (aprs.find((a) => a.id === p.apr)?.codigo ?? '—')

  function abrirModalPt() {
    setObraId('')
    setTipo('Altura (NR-35)')
    setDescricao('')
    setSetor('')
    setAprId('')
    setEmitente('')
    setResponsavelEquipe('')
    setData(hojeISO())
    setHoraInicio('08:00')
    setHoraFim('17:00')
    setExecutantes([])
    setVersos([])
    setModalPt(true)
  }

  function escolherApr(id: string) {
    setAprId(id)
    const apr = aprs.find((a) => a.id === id)
    if (apr) {
      setObraId(idDe(apr.obra))
      setDescricao(apr.descricao_atividade || '')
      setSetor(apr.setor_frente || '')
      if (apr.data_hora_inicio) {
        setData((apr.data_hora_inicio || '').slice(0, 10))
        setHoraInicio((apr.data_hora_inicio || '').slice(11, 16) || '08:00')
      }
    }
    setVersos([...versoDaPt(tipo, 'Emitente'), ...versoDaPt(tipo, 'Executante')])
  }

  function escolherTipo(t: string) {
    const tt = t as TipoPt
    setTipo(tt)
    setVersos([...versoDaPt(tt, 'Emitente'), ...versoDaPt(tt, 'Executante')])
  }

  async function salvarPt() {
    if (!podeSalvarAba) {
      toast({
        title: 'Sem alçada para gravar na aba Segurança',
        description:
          'Emitir PT exige nível EDITAR ou MODIFICAR na aba Segurança — procure o administrador.',
        variant: 'destructive',
      })
      return
    }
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
    if (!obraId || !descricao.trim() || !emitente.trim()) {
      toast({ title: 'Preencha obra, descrição da atividade e emitente', variant: 'destructive' })
      return
    }
    if (versos.length === 0) {
      toast({
        title: 'Escolha o tipo de PT para carregar o checklist do verso',
        variant: 'destructive',
      })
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
        criado_por: usuario?.name || usuario?.email || '',
        obra: obraId,
        apr: aprId,
        tipo,
        descricao: descricao.trim(),
        setor: setor.trim(),
        data: data || hojeISO(),
        hora_inicio: horaInicio || '08:00',
        hora_fim: horaFim || '17:00',
        emitente: emitente.trim(),
        responsavel_equipe: responsavelEquipe.trim(),
        executantes: JSON.stringify(executantes.map((c) => ({ colaborador: c }))),
        versos: JSON.stringify(versos),
        status: 'Aberta',
      })
      toast({ title: 'PT emitida', description: `Válida para ${dataBR(data || hojeISO())}.` })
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
    if (!podeEditarRegistro(ptExec.criado_por)) {
      toast({
        title: 'Sem permissão para alterar esta PT',
        description:
          'Só quem emitiu a PT, o papel Segurança/RH ou o master pode incluir executantes.',
        variant: 'destructive',
      })
      return
    }
    const col = colabs.find((c) => c.id === execIncluir)
    if (!col) return
    const apt = statusAptidao(col, { entregasAtivas: entregas })
    if (apt.nivel !== 'apto') {
      toast({
        title: 'Colaborador inapto',
        description:
          apt.motivos.join(' · ') ||
          apt.faltando.join(' · ') ||
          'Colaborador sem aptidão para inclusão na PT.',
        variant: 'destructive',
      })
      return
    }
    try {
      await incluirExecutantePt({ pt: ptExec.id, colaborador: execIncluir })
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
    if (!podeEditarRegistro(ptFechar.criado_por)) {
      toast({
        title: 'Sem permissão para fechar/cancelar esta PT',
        description:
          'Só quem emitiu a PT, o papel Segurança/RH ou o master pode fechar ou cancelar.',
        variant: 'destructive',
      })
      setPtFechar(null)
      return
    }
    if (!fechMotivo.trim() || !fechResp.trim()) {
      toast({ title: 'Motivo e responsável são obrigatórios', variant: 'destructive' })
      return
    }
    try {
      await fecharPt(ptFechar.id, {
        status: fechStatus,
        fechamento_motivo:
          fechStatus === 'Fechada' && !fechMotivo.trim()
            ? 'Conclusão'
            : (fechMotivo.trim() as 'Conclusão'),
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
            {abertas.map((p) => (
              <button
                key={p.id}
                type="button"
                className="rounded-lg border border-slate-700 bg-slate-900/60 p-3 text-left hover:border-sky-600"
                onClick={() => setPtExec(p)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-sky-300">
                    {p.codigo || p.numero || p.id.slice(0, 6)}
                  </span>
                  <span className="font-medium text-slate-100">{p.tipo}</span>
                  {p.data.slice(0, 10) <= hojeISO() && (
                    <Badge className="border-red-700 bg-red-900/60 text-red-200">Expira hoje</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {p.descricao} · {nomeObra(idDe(p.obra))} · até {dataBR(p.data)}
                </p>
              </button>
            ))}
          </div>
        )}
      </CartaoSst>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="bg-emerald-700 hover:bg-emerald-600"
          onClick={abrirModalPt}
          disabled={!podeSalvarAba}
          title={podeSalvarAba ? undefined : 'Sem alçada para gravar na aba Segurança'}
        >
          Emitir PT
        </Button>
        {!podeSalvarAba && (
          <span className="text-xs text-amber-300">
            Alçada LER na aba Segurança — emissão, fechamento e alterações de PT bloqueados.
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Input
            placeholder="Filtrar por descrição/emitente…"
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
                    {p.codigo || p.numero || p.id.slice(0, 6)}
                  </span>
                  <span className="font-medium text-slate-100">{p.tipo}</span>
                  <SeloPt p={p} />
                  {p.status === 'Aberta' && p.data.slice(0, 10) < hojeISO() && (
                    <Badge className="border-red-700 bg-red-900/60 text-red-200">Expirada</Badge>
                  )}
                  <span className="ml-auto text-xs text-slate-400">
                    {nomeObra(idDe(p.obra))} · {dataHoraBR(p.created)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {p.descricao} · APR {codigoApr(p)} · emitente {p.emitente || '—'}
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
                  {p.status === 'Aberta' && podeEditarRegistro(p.criado_por) && (
                    <>
                      <Button
                        size="sm"
                        className="bg-sky-700 hover:bg-sky-600"
                        onClick={() => {
                          setPtFechar(p)
                          setFechStatus('Fechada')
                          setFechMotivo('Conclusão')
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
                          setFechMotivo('Cancelamento por condições adversas')
                          setFechIrr('')
                          setFechResp('')
                        }}
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                  {p.status === 'Aberta' && !podeEditarRegistro(p.criado_por) && (
                    <span className="self-center text-xs text-slate-500">
                      Fechamento/alteração restrito ao emitente, Segurança/RH ou master
                    </span>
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
                        {a.codigo} — {a.descricao_atividade}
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
                <Select value={tipo} onValueChange={escolherTipo}>
                  <SelectTrigger id="pt-tipo" className={inputSst}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_PT.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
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
                <RotuloSst htmlFor="pt-desc">Descrição da atividade *</RotuloSst>
                <Input
                  id="pt-desc"
                  className={inputSst}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-setor">Setor / frente</RotuloSst>
                <Input
                  id="pt-setor"
                  className={inputSst}
                  value={setor}
                  onChange={(e) => setSetor(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="pt-data">Data *</RotuloSst>
                <Input
                  id="pt-data"
                  type="date"
                  className={inputSst}
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <RotuloSst htmlFor="pt-hi">Hora início</RotuloSst>
                  <Input
                    id="pt-hi"
                    type="time"
                    className={inputSst}
                    value={horaInicio}
                    onChange={(e) => setHoraInicio(e.target.value)}
                  />
                </div>
                <div>
                  <RotuloSst htmlFor="pt-hf">Hora fim (expira)</RotuloSst>
                  <Input
                    id="pt-hf"
                    type="time"
                    className={inputSst}
                    value={horaFim}
                    onChange={(e) => setHoraFim(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <RotuloSst htmlFor="pt-resp">Responsável da equipe</RotuloSst>
                <Input
                  id="pt-resp"
                  className={inputSst}
                  value={responsavelEquipe}
                  onChange={(e) => setResponsavelEquipe(e.target.value)}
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
                  const apt = statusAptidao(c, { entregasAtivas: entregas })
                  const apto = apt.nivel === 'apto'
                  return (
                    <label
                      key={c.id}
                      className={cn(
                        'flex items-center gap-2 text-sm',
                        apto ? 'text-slate-200' : 'text-red-300',
                      )}
                    >
                      <Checkbox
                        checked={executantes.includes(c.id)}
                        disabled={!apto}
                        onCheckedChange={() =>
                          setExecutantes((x) =>
                            x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id],
                          )
                        }
                      />
                      <span>{c.nome}</span>
                      {!apto && (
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
            <DialogTitle>
              PT {ptExec?.codigo || ptExec?.numero || ptExec?.id.slice(0, 6)}
            </DialogTitle>
            <DialogDescription>
              {ptExec?.tipo} · {ptExec?.descricao} · {dataBR(ptExec?.data)}{' '}
              {ptExec?.hora_inicio ? `· ${ptExec.hora_inicio}–${ptExec.hora_fim}` : ''}
            </DialogDescription>
          </DialogHeader>
          {ptExec && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-700 p-3 text-sm text-slate-300">
                <p>
                  <strong>APR:</strong> {codigoApr(ptExec)}
                </p>
                <p>
                  <strong>Emitente:</strong> {ptExec.emitente || '—'} ·{' '}
                  <strong>Resp. equipe:</strong> {ptExec.responsavel_equipe || '—'}
                </p>
                <p>
                  <strong>Status:</strong> {ptExec.status} · <strong>Data:</strong>{' '}
                  {dataBR(ptExec.data)}
                </p>
                {ptExec.fechamento_irregularidades && (
                  <p className="mt-2 whitespace-pre-line text-xs text-amber-300">
                    Irregularidades: {ptExec.fechamento_irregularidades}
                  </p>
                )}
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
                          const apt = statusAptidao(c, { entregasAtivas: entregas })
                          const apto = apt.nivel === 'apto'
                          return (
                            <SelectItem key={c.id} value={c.id} disabled={!apto}>
                              {c.nome}
                              {!apto ? ' — inapto' : ''}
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
              <div className="print:hidden">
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
              <AssinaturaRisco
                colecao="sst_pt"
                fichaId={ptExec.id}
                papel="Emitente da PT"
                assinatura={ptExec.assinatura_risco || ''}
                podeAssinar={podeEditarRegistro(ptExec.criado_por)}
                avisoSemAlcada="Sem alçada de edição nesta PT: você pode consultar a assinatura, mas não assinar."
                aoAssinar={() => void carregar()}
                className="border-slate-700 bg-slate-900/60"
              />
              <div className="print:hidden">
                <RotuloSst>Checklist do verso</RotuloSst>
                <ul className="space-y-1 text-sm">
                  {(ptExec.versos instanceof Array ? ptExec.versos : []).length === 0 && (
                    <li className="text-slate-400">Sem checklist gravado.</li>
                  )}
                  {(ptExec.versos instanceof Array ? ptExec.versos : []).map((v, i) => (
                    <li key={i} className="text-slate-200">
                      <span
                        className={cn(
                          'mr-2 font-mono',
                          v.resposta === 'S' ? 'text-emerald-400' : 'text-red-400',
                        )}
                      >
                        {v.resposta}
                      </span>
                      <span className="mr-2 text-xs uppercase text-slate-500">{v.grupo}</span>
                      {v.pergunta}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="hidden print:block print:text-slate-900">
            <CabecalhoImpressao
              titulo="Permissão de Trabalho (PT)"
              subtitulo="Formulário FOR-SST-07 · rev.00"
            />
            {ptExec && (
              <div>
                <div className="grid grid-cols-2 gap-1 text-xs">
                  <span>
                    <strong>PT:</strong> {ptExec.codigo || ptExec.numero || '—'}
                  </span>
                  <span>
                    <strong>Tipo:</strong> {ptExec.tipo}
                  </span>
                  <span>
                    <strong>Obra:</strong> {nomeObra(idDe(ptExec.obra || ''))}
                  </span>
                  <span>
                    <strong>Data:</strong> {dataBR(ptExec.data)}{' '}
                    {ptExec.hora_inicio ? `${ptExec.hora_inicio}–${ptExec.hora_fim}` : ''}
                  </span>
                  <span>
                    <strong>Emitente:</strong> {ptExec.emitente || '—'}
                  </span>
                  <span>
                    <strong>Resp. equipe:</strong> {ptExec.responsavel_equipe || '—'}
                  </span>
                  <span className="col-span-2">
                    <strong>Atividade:</strong> {ptExec.descricao}
                  </span>
                </div>
                <p className="mt-2 text-xs">
                  <strong>APR vinculada:</strong> {codigoApr(ptExec)} · <strong>Status:</strong>{' '}
                  {ptExec.status}
                </p>
                <p className="mt-1 text-xs">
                  <strong>Executantes:</strong>{' '}
                  {executantesDe(ptExec)
                    .map((id) => colabs.find((c) => c.id === id)?.nome || id)
                    .join(', ') || '—'}
                </p>
                <div className="mt-2">
                  <strong className="text-xs">Checklist do verso:</strong>
                  <ul className="list-inside list-disc text-xs">
                    {((ptExec.versos instanceof Array ? ptExec.versos : []) as ItemVersoPt[]).map(
                      (v, i) => (
                        <li key={i}>
                          <span className="mr-1 font-mono">{v.resposta}</span>
                          <span className="mr-1 text-[10px] uppercase">{v.grupo}</span>
                          {v.pergunta}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
                {ptExec.fechamento_irregularidades && (
                  <p className="mt-1 text-xs">
                    <strong>Irregularidades:</strong> {ptExec.fechamento_irregularidades}
                  </p>
                )}
                <ImagemAssinaturaImpressa
                  registro={ptExec}
                  rotulo="Assinatura do emitente (risco)"
                  legenda={ptExec.emitente || undefined}
                />
              </div>
            )}
          </div>
          <DialogFooter className="print:hidden">
            <Button
              variant="outline"
              className="border-slate-600 print:hidden"
              onClick={() => window.print()}
            >
              Imprimir PT
            </Button>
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
              {fechStatus === 'Fechada' ? 'Fechar' : 'Cancelar'} PT{' '}
              {ptFechar?.codigo || ptFechar?.numero}
            </DialogTitle>
            <DialogDescription>Motivo obrigatório — fica na trilha de auditoria.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="fech-motivo">Motivo *</RotuloSst>
              <Select value={fechMotivo} onValueChange={setFechMotivo}>
                <SelectTrigger id="fech-motivo" className={inputSst}>
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Conclusão">Conclusão</SelectItem>
                  <SelectItem value="Expiração">Expiração</SelectItem>
                  <SelectItem value="Cancelamento por condições adversas">
                    Cancelamento por condições adversas
                  </SelectItem>
                  <SelectItem value="Irregularidades">Irregularidades</SelectItem>
                </SelectContent>
              </Select>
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
