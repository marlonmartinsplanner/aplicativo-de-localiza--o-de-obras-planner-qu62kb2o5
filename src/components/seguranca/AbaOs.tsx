// Aba OS — Fase 2 SST: OS por função (NR-1, assinada por colaborador) e OS
// operacional (por obra, com equipe, equipamentos e APR/PT vinculados).
// Equipamentos passam pelo crivo NR-12: ativo com inspeção INAPTO → recusa
// (mesma fonte que a AbaApr: ativosComStatusNr12).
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
import { hojeISO } from '@/services/seguranca'
import {
  aprValida,
  assinarOsFuncao,
  ativosComStatusNr12,
  criarOsFuncao,
  criarOsOperacional,
  atualizarOsOperacional,
  listarAprs,
  listarOsFuncao,
  listarOsOperacional,
  listarPts,
  type StatusNr12Ativo,
} from '@/services/seguranca2'
import type { Apr, EquipOs, OsFuncao, OsOperacional, Pt, StatusOs } from '@/types/seguranca2'
import { listarColaboradoresSst } from '@/services/seguranca'
import type { ColaboradorSst } from '@/types/seguranca'
import { CabecalhoSst } from './CabecalhoSst'
import { CartaoEquip as CartaoSst, Rotulo as RotuloSst, inputCls as inputSst } from './uiSst'
import { AssinaturaSst } from './AssinaturaSst'

const STATUS_OS: StatusOs[] = ['Aberta', 'Em execução', 'Suspensa', 'Concluída', 'Cancelada']

function SeloOs({ s }: { s: StatusOs }) {
  const cls =
    s === 'Concluída'
      ? 'bg-green-900/60 text-green-200 border-green-700'
      : s === 'Cancelada'
        ? 'bg-red-900/60 text-red-200 border-red-700'
        : s === 'Aberta'
          ? 'bg-sky-900/60 text-sky-200 border-sky-700'
          : s === 'Suspensa'
            ? 'bg-red-900/60 text-red-200 border-red-700'
            : 'bg-amber-900/60 text-amber-200 border-amber-700'
  return <Badge className={cls}>{s}</Badge>
}

function riscosDeTexto(r: OsFuncao['riscos']): string[] {
  if (!r) return []
  if (Array.isArray(r)) return r
  try {
    const p = JSON.parse(r)
    return Array.isArray(p) ? p : []
  } catch {
    return []
  }
}

export default function AbaOs() {
  const [obras, setObras] = useState<Obra[]>([])
  const [osFuncao, setOsFuncao] = useState<OsFuncao[]>([])
  const [osOp, setOsOp] = useState<OsOperacional[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [pts, setPts] = useState<Pt[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [ativosNr12, setAtivosNr12] = useState<StatusNr12Ativo[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('')
  const [filtroTexto, setFiltroTexto] = useState('')

  // ----- modal OS por função
  const [modalFuncao, setModalFuncao] = useState(false)
  const [funObra, setFunObra] = useState('')
  const [funNome, setFunNome] = useState('')
  const [funRiscos, setFunRiscos] = useState('')
  const [funMedidas, setFunMedidas] = useState('')
  const [funEpis, setFunEpis] = useState('')
  const [funProced, setFunProced] = useState('')

  // ----- modal OS operacional
  const [modalOp, setModalOp] = useState(false)
  const [opObra, setOpObra] = useState('')
  const [opApr, setOpApr] = useState('')
  const [opPt, setOpPt] = useState('')
  const [opSolic, setOpSolic] = useState('')
  const [opLocal, setOpLocal] = useState('')
  const [opDesc, setOpDesc] = useState('')
  const [opData, setOpData] = useState('')
  const [opHoraIni, setOpHoraIni] = useState('07:00')
  const [opHoraFim, setOpHoraFim] = useState('17:00')
  const [opMateriais, setOpMateriais] = useState('')
  const [opEquipe, setOpEquipe] = useState<string[]>([])
  const [opEquip, setOpEquip] = useState<string[]>([])

  // ----- assinatura OS por função
  const [osAssinar, setOsAssinar] = useState<OsFuncao | null>(null)

  // ----- detalhes OS operacional / mudança de status
  const [osDetalhe, setOsDetalhe] = useState<OsOperacional | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, of, oo, a, p, c, at] = await Promise.all([
        listarObras(),
        listarOsFuncao(),
        listarOsOperacional(),
        listarAprs(),
        listarPts(),
        listarColaboradoresSst(),
        ativosComStatusNr12(),
      ])
      setObras(o)
      setOsFuncao(of)
      setOsOp(oo)
      setAprs(a)
      setPts(p)
      setColabs(c)
      setAtivosNr12(at)
    } catch (e) {
      toast({
        title: 'Erro ao carregar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const nomeObra = (id?: string) => obras.find((o) => o.id === id)?.nome || '—'

  const osFuncaoFiltradas = useMemo(
    () =>
      osFuncao.filter(
        (f) =>
          (!filtroObra ||
            filtroObra === 'all' ||
            (typeof f.obra === 'string' ? f.obra : f.obra?.id) === filtroObra) &&
          (!filtroTexto ||
            (typeof f.funcao === 'string' ? f.funcao : f.funcao?.nome || '')
              .toLowerCase()
              .includes(filtroTexto.toLowerCase())),
      ),
    [osFuncao, filtroObra, filtroTexto],
  )

  const osOpFiltradas = useMemo(() => {
    const t = filtroTexto.trim().toLowerCase()
    return osOp.filter(
      (o) =>
        (!filtroObra ||
          filtroObra === 'all' ||
          (typeof o.obra === 'string' ? o.obra : o.obra?.id) === filtroObra) &&
        (!t ||
          (o.descricao_servico || '').toLowerCase().includes(t) ||
          (o.codigo || '').toLowerCase().includes(t)),
    )
  }, [osOp, filtroObra, filtroTexto])

  const aprsAprovadas = useMemo(() => aprs.filter((a) => aprValida(a).ok), [aprs])

  const equipamentosBloqueados = useMemo(() => ativosNr12.filter((a) => a.bloqueado), [ativosNr12])

  function abrirModalFuncao() {
    setFunObra('')
    setFunNome('')
    setFunRiscos('')
    setFunMedidas('')
    setFunEpis('')
    setFunProced('')
    setModalFuncao(true)
  }

  async function salvarOsFuncao() {
    if (!funObra || !funNome.trim() || !funRiscos.trim() || !funEpis.trim()) {
      toast({ title: 'Preencha obra, função, riscos e EPIs obrigatórios', variant: 'destructive' })
      return
    }
    try {
      await criarOsFuncao({
        obra: funObra,
        funcao: funNome.trim(),
        versao: 1,
        revisao: 'rev.00',
        riscos: JSON.stringify(
          funRiscos
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        ),
        medidas_prevencao: JSON.stringify(
          funMedidas
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        ),
        epis_obrigatorios: JSON.stringify(
          funEpis
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((descricao) => ({ descricao, ca: '' })),
        ),
        procedimentos: JSON.stringify(
          funProced
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        ),
        proibicoes: JSON.stringify([]),
        emergencia: '',
        consequencias: '',
        assinada: false,
        criado_por: '',
      })
      toast({ title: 'OS por função criada', description: 'Ficará pendente de assinatura.' })
      setModalFuncao(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao criar OS por função',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  function abrirModalOp() {
    setOpObra('')
    setOpApr('')
    setOpPt('')
    setOpSolic('')
    setOpLocal('')
    setOpDesc('')
    setOpData(hojeISO())
    setOpHoraIni('07:00')
    setOpHoraFim('17:00')
    setOpMateriais('')
    setOpEquipe([])
    setOpEquip([])
    setModalOp(true)
  }

  async function salvarOsOp() {
    if (!opObra || !opDesc.trim()) {
      toast({ title: 'Obra e descrição do serviço são obrigatórias', variant: 'destructive' })
      return
    }
    try {
      const equips: EquipOs[] = opEquip.map((id) => {
        const a = ativosNr12.find((x) => x.ativo.id === id)
        return { ativo: id, descricao: a?.ativo.descricao || a?.ativo.codigo_caf || '' }
      })
      await criarOsOperacional({
        obra: opObra,
        apr: opApr || undefined,
        pt: opPt || undefined,
        solicitante: opSolic.trim(),
        local_frente: opLocal.trim(),
        descricao_servico: opDesc.trim(),
        data_prevista: opData || hojeISO(),
        hora_inicio: opHoraIni,
        hora_fim: opHoraFim,
        equipe: JSON.stringify(
          opEquipe.map((id) => {
            const c = colabs.find((x) => x.id === id)
            return { nome: c?.nome || id, funcao: '' }
          }),
        ),
        equipamentos: JSON.stringify(equips),
        materiais: opMateriais.trim(),
        status: 'Aberta',
        fotos_antes: [],
        fotos_depois: [],
      })
      toast({ title: 'OS operacional aberta' })
      setModalOp(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao abrir OS operacional',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  function alternarEquip(id: string, marcado: boolean) {
    if (marcado) {
      const st = ativosNr12.find((x) => x.ativo.id === id)
      if (st?.bloqueado) {
        toast({
          title: 'Equipamento recusado (NR-12)',
          description: st.motivo,
          variant: 'destructive',
        })
        return
      }
      setOpEquip((x) => [...x, id])
    } else {
      setOpEquip((x) => x.filter((y) => y !== id))
    }
  }

  async function confirmarAssinaturaOsFuncao(hash: string, quandoISO: string) {
    if (!osAssinar) return
    try {
      await assinarOsFuncao(osAssinar.id, {
        assinada: true,
        assinada_em: quandoISO,
        assinatura_hash: hash,
      })
      toast({ title: 'OS por função assinada' })
      setOsAssinar(null)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao assinar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function mudarStatus(os: OsOperacional, status: StatusOs) {
    try {
      await atualizarOsOperacional(os.id, {
        status,
        encerrada_em: status === 'Concluída' ? new Date().toISOString() : os.encerrada_em,
      })
      toast({ title: `OS ${os.codigo || ''} → ${status}` })
      setOsDetalhe(null)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao atualizar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  if (carregando) {
    return <p className="text-sm text-slate-400">Carregando OS…</p>
  }

  return (
    <div className="space-y-4">
      <CabecalhoSst
        codigo="FOR-SST-05"
        revisao="rev.00"
        titulo="Ordem de Serviço (OS)"
        subtitulo="OS por função (NR-1) e OS operacional por obra — equipamentos sujeitos ao NR-12"
      />

      {equipamentosBloqueados.length > 0 && (
        <div className="rounded-lg border border-red-700 bg-red-950/50 p-3 text-sm text-red-200">
          <strong>NR-12:</strong> {equipamentosBloqueados.length} equipamento(s) bloqueado(s) por
          inspeção INAPTO — não podem entrar em OS:{' '}
          {equipamentosBloqueados.map((b) => b.ativo.codigo_caf || b.ativo.descricao).join(', ')}.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-sky-700 hover:bg-sky-600" onClick={abrirModalFuncao}>
          OS por função
        </Button>
        <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={abrirModalOp}>
          OS operacional
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Input
            placeholder="Filtrar por função/serviço/código…"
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

      {/* -------- OS por função -------- */}
      <CartaoSst titulo={`OS por função (${osFuncaoFiltradas.length})`}>
        {osFuncaoFiltradas.length === 0 ? (
          <p className="text-sm text-slate-400">
            Nenhuma OS por função — crie uma por função/frente de trabalho (NR-1).
          </p>
        ) : (
          <div className="space-y-2">
            {osFuncaoFiltradas.map((f) => (
              <div key={f.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-100">
                    {typeof f.funcao === 'string' ? f.funcao : f.funcao?.nome || '—'}
                  </span>
                  <Badge
                    className={
                      f.assinada
                        ? 'border-green-700 bg-green-900/60 text-green-200'
                        : 'border-amber-700 bg-amber-900/60 text-amber-200'
                    }
                  >
                    {f.assinada ? 'Assinada' : 'Pendente de assinatura'}
                  </Badge>
                  <span className="ml-auto text-xs text-slate-400">
                    {nomeObra(typeof f.obra === 'string' ? f.obra : f.obra?.id)} · v{f.versao} ·{' '}
                    {f.revisao}
                  </span>
                </div>
                <ul className="mt-1 list-disc pl-5 text-xs text-slate-400">
                  {riscosDeTexto(f.riscos)
                    .slice(0, 4)
                    .map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                </ul>
                {!f.assinada && (
                  <Button
                    size="sm"
                    className="mt-2 bg-sky-700 hover:bg-sky-600"
                    onClick={() => setOsAssinar(f)}
                  >
                    Assinar
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CartaoSst>

      {/* -------- OS operacional -------- */}
      <CartaoSst titulo={`OS operacional (${osOpFiltradas.length})`}>
        {osOpFiltradas.length === 0 ? (
          <p className="text-sm text-slate-400">
            Nenhuma OS operacional com esse filtro — abra uma por obra/serviço.
          </p>
        ) : (
          <div className="space-y-2">
            {osOpFiltradas.map((o) => (
              <div key={o.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-sky-300">
                    {o.codigo || o.id.slice(0, 6)}
                  </span>
                  <span className="font-medium text-slate-100">{o.descricao_servico}</span>
                  <SeloOs s={o.status} />
                  <span className="ml-auto text-xs text-slate-400">
                    {nomeObra(typeof o.obra === 'string' ? o.obra : o.obra?.id)} ·{' '}
                    {o.data_prevista
                      ? o.data_prevista.slice(0, 10).split('-').reverse().join('/')
                      : '—'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {o.local_frente || '—'} · equipe{' '}
                  {
                    (typeof o.equipe === 'string' ? JSON.parse(o.equipe || '[]') : o.equipe || [])
                      .length
                  }{' '}
                  · equipamentos{' '}
                  {
                    (typeof o.equipamentos === 'string'
                      ? JSON.parse(o.equipamentos || '[]')
                      : o.equipamentos || []
                    ).length
                  }
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-600"
                    onClick={() => setOsDetalhe(o)}
                  >
                    Detalhes
                  </Button>
                  {o.status !== 'Concluída' && o.status !== 'Cancelada' && (
                    <>
                      <Button
                        size="sm"
                        className="bg-emerald-700 hover:bg-emerald-600"
                        onClick={() => void mudarStatus(o, 'Concluída')}
                      >
                        Concluir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-800 text-red-300 hover:bg-red-950"
                        onClick={() => void mudarStatus(o, 'Cancelada')}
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

      {/* -------- modal OS por função -------- */}
      <Dialog open={modalFuncao} onOpenChange={setModalFuncao}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>OS por função (NR-1)</DialogTitle>
            <DialogDescription>
              Um por função — riscos, medidas, EPIs obrigatórios e procedimentos.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="osf-obra">Obra *</RotuloSst>
                <Select value={funObra} onValueChange={setFunObra}>
                  <SelectTrigger id="osf-obra" className={inputSst}>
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
                <RotuloSst htmlFor="osf-nome">Função *</RotuloSst>
                <Input
                  id="osf-nome"
                  className={inputSst}
                  value={funNome}
                  onChange={(e) => setFunNome(e.target.value)}
                  placeholder="Ex.: Eletricista de obra"
                />
              </div>
            </div>
            <div>
              <RotuloSst htmlFor="osf-riscos">Riscos da função *</RotuloSst>
              <Textarea
                id="osf-riscos"
                className={inputSst}
                rows={3}
                placeholder="Um por linha"
                value={funRiscos}
                onChange={(e) => setFunRiscos(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="osf-medidas">Medidas de prevenção</RotuloSst>
              <Textarea
                id="osf-medidas"
                className={inputSst}
                rows={3}
                placeholder="Uma por linha"
                value={funMedidas}
                onChange={(e) => setFunMedidas(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="osf-epis">EPIs obrigatórios *</RotuloSst>
              <Textarea
                id="osf-epis"
                className={inputSst}
                rows={3}
                placeholder="Um por linha (descrição)"
                value={funEpis}
                onChange={(e) => setFunEpis(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="osf-proced">Procedimentos</RotuloSst>
              <Textarea
                id="osf-proced"
                className={inputSst}
                rows={2}
                placeholder="Um por linha"
                value={funProced}
                onChange={(e) => setFunProced(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setModalFuncao(false)}
            >
              Cancelar
            </Button>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => void salvarOsFuncao()}>
              Salvar OS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal OS operacional -------- */}
      <Dialog open={modalOp} onOpenChange={setModalOp}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>OS operacional</DialogTitle>
            <DialogDescription>
              Por obra/serviço, com APR/PT vinculados, equipe e equipamentos (NR-12).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="osp-obra">Obra *</RotuloSst>
                <Select
                  value={opObra}
                  onValueChange={(v) => {
                    setOpObra(v)
                    setOpApr('')
                    setOpPt('')
                  }}
                >
                  <SelectTrigger id="osp-obra" className={inputSst}>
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
                <RotuloSst htmlFor="osp-apr">APR vinculada</RotuloSst>
                <Select value={opApr} onValueChange={setOpApr}>
                  <SelectTrigger id="osp-apr" className={inputSst}>
                    <SelectValue placeholder="Opcional…" />
                  </SelectTrigger>
                  <SelectContent>
                    {aprsAprovadas
                      .filter(
                        (a) =>
                          !opObra || (typeof a.obra === 'string' ? a.obra : a.obra?.id) === opObra,
                      )
                      .map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.codigo} — {a.descricao_atividade}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="osp-pt">PT vinculada</RotuloSst>
                <Select value={opPt} onValueChange={setOpPt}>
                  <SelectTrigger id="osp-pt" className={inputSst}>
                    <SelectValue placeholder="Opcional…" />
                  </SelectTrigger>
                  <SelectContent>
                    {pts
                      .filter(
                        (p) =>
                          p.status === 'Aberta' &&
                          (!opObra ||
                            (typeof p.obra === 'string' ? p.obra : p.obra?.id) === opObra),
                      )
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.numero || p.id.slice(0, 6)} — {p.tipo}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="osp-solic">Solicitante</RotuloSst>
                <Input
                  id="osp-solic"
                  className={inputSst}
                  value={opSolic}
                  onChange={(e) => setOpSolic(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="osp-local">Local / frente</RotuloSst>
                <Input
                  id="osp-local"
                  className={inputSst}
                  value={opLocal}
                  onChange={(e) => setOpLocal(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="osp-data">Data prevista</RotuloSst>
                <Input
                  id="osp-data"
                  type="date"
                  className={inputSst}
                  value={opData}
                  onChange={(e) => setOpData(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="osp-hi">Hora início</RotuloSst>
                <Input
                  id="osp-hi"
                  type="time"
                  className={inputSst}
                  value={opHoraIni}
                  onChange={(e) => setOpHoraIni(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="osp-hf">Hora fim</RotuloSst>
                <Input
                  id="osp-hf"
                  type="time"
                  className={inputSst}
                  value={opHoraFim}
                  onChange={(e) => setOpHoraFim(e.target.value)}
                />
              </div>
            </div>

            <div>
              <RotuloSst htmlFor="osp-desc">Descrição do serviço *</RotuloSst>
              <Textarea
                id="osp-desc"
                className={inputSst}
                rows={2}
                value={opDesc}
                onChange={(e) => setOpDesc(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="osp-mat">Materiais</RotuloSst>
              <Textarea
                id="osp-mat"
                className={inputSst}
                rows={2}
                value={opMateriais}
                onChange={(e) => setOpMateriais(e.target.value)}
              />
            </div>

            {/* equipe */}
            <div>
              <RotuloSst>Equipe</RotuloSst>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-slate-700 p-2">
                {colabs.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum colaborador SST cadastrado.</p>
                )}
                {colabs.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-slate-200">
                    <Checkbox
                      checked={opEquipe.includes(c.id)}
                      onCheckedChange={() =>
                        setOpEquipe((x) =>
                          x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id],
                        )
                      }
                    />
                    <span>{c.nome}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* equipamentos — NR-12 */}
            <div>
              <RotuloSst>Equipamentos (bloqueados por NR-12 são recusados)</RotuloSst>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-slate-700 p-2">
                {ativosNr12.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum equipamento cadastrado.</p>
                )}
                {ativosNr12.map((s) => (
                  <label
                    key={s.ativo.id}
                    className={cn(
                      'flex items-center gap-2 text-sm',
                      s.bloqueado ? 'text-red-300' : 'text-slate-200',
                    )}
                  >
                    <Checkbox
                      checked={opEquip.includes(s.ativo.id)}
                      disabled={s.bloqueado}
                      onCheckedChange={(v) => alternarEquip(s.ativo.id, !!v)}
                    />
                    <span>
                      {s.ativo.codigo_caf || '—'} — {s.ativo.descricao}
                    </span>
                    {s.bloqueado && (
                      <Badge className="border-red-700 bg-red-900/60 text-red-200">
                        NR-12 bloqueado
                      </Badge>
                    )}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setModalOp(false)}
            >
              Cancelar
            </Button>
            <Button
              className="bg-emerald-700 hover:bg-emerald-600"
              onClick={() => void salvarOsOp()}
            >
              Abrir OS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- assinatura OS por função -------- */}
      <Dialog open={!!osAssinar} onOpenChange={(v) => !v && setOsAssinar(null)}>
        <DialogContent className="max-w-xl border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>
              Assinar OS —{' '}
              {osAssinar
                ? typeof osAssinar.funcao === 'string'
                  ? osAssinar.funcao
                  : osAssinar.funcao?.nome
                : ''}
            </DialogTitle>
            <DialogDescription>
              O colaborador assina a OS da sua função (hash do documento registrado).
            </DialogDescription>
          </DialogHeader>
          {osAssinar && (
            <AssinaturaSst
              rotulo="Assinatura da OS"
              dono={
                typeof osAssinar.funcao === 'string'
                  ? osAssinar.funcao
                  : osAssinar.funcao?.nome || ''
              }
              resumoDocumento={`OS-FUNCAO|${osAssinar.id}|${osAssinar.funcao}|${osAssinar.versao}|${osAssinar.revisao}`}
              onAssinar={(r) => void confirmarAssinaturaOsFuncao(r.hash, r.quandoISO)}
            />
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setOsAssinar(null)}
            >
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- detalhe OS operacional -------- */}
      <Dialog open={!!osDetalhe} onOpenChange={(v) => !v && setOsDetalhe(null)}>
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>OS {osDetalhe?.codigo || osDetalhe?.id.slice(0, 6)}</DialogTitle>
            <DialogDescription>{osDetalhe?.descricao_servico}</DialogDescription>
          </DialogHeader>
          {osDetalhe && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-700 p-3 text-sm text-slate-300">
                <p>
                  <strong>Obra:</strong>{' '}
                  {nomeObra(
                    typeof osDetalhe.obra === 'string' ? osDetalhe.obra : osDetalhe.obra?.id,
                  )}
                </p>
                <p>
                  <strong>Solicitante:</strong> {osDetalhe.solicitante || '—'} ·{' '}
                  <strong>Local:</strong> {osDetalhe.local_frente || '—'}
                </p>
                <p>
                  <strong>Prevista:</strong> {osDetalhe.data_prevista || '—'} de{' '}
                  {osDetalhe.hora_inicio || '—'} a {osDetalhe.hora_fim || '—'} ·{' '}
                  <strong>Status:</strong> {osDetalhe.status}
                </p>
                <p>
                  <strong>APR:</strong>{' '}
                  {aprs.find(
                    (a) =>
                      a.id ===
                      (typeof osDetalhe.apr === 'string' ? osDetalhe.apr : osDetalhe.apr?.id),
                  )?.codigo || '—'}{' '}
                  · <strong>PT:</strong>{' '}
                  {typeof osDetalhe.pt === 'string'
                    ? pts.find((p) => p.id === osDetalhe.pt)?.numero || '—'
                    : osDetalhe.pt?.codigo || '—'}
                </p>
                {osDetalhe.materiais && (
                  <p className="mt-1 whitespace-pre-line text-xs text-slate-400">
                    {osDetalhe.materiais}
                  </p>
                )}
              </div>
              <div>
                <RotuloSst>Equipe</RotuloSst>
                <ul className="list-disc pl-5 text-sm text-slate-200">
                  {(typeof osDetalhe.equipe === 'string'
                    ? (JSON.parse(osDetalhe.equipe || '[]') as { nome: string }[])
                    : osDetalhe.equipe || []
                  ).map((m, i) => (
                    <li key={i}>{m.nome}</li>
                  ))}
                  {(typeof osDetalhe.equipe === 'string'
                    ? (JSON.parse(osDetalhe.equipe || '[]') as unknown[])
                    : osDetalhe.equipe || []
                  ).length === 0 && <li className="text-slate-400">Nenhum.</li>}
                </ul>
              </div>
              <div>
                <RotuloSst>Equipamentos</RotuloSst>
                <ul className="list-disc pl-5 text-sm text-slate-200">
                  {(typeof osDetalhe.equipamentos === 'string'
                    ? (JSON.parse(osDetalhe.equipamentos || '[]') as EquipOs[])
                    : (osDetalhe.equipamentos as EquipOs[]) || []
                  ).map((e, i) => (
                    <li key={i}>
                      {e.descricao ||
                        ativosNr12.find(
                          (x) =>
                            x.ativo.id === (typeof e.ativo === 'string' ? e.ativo : e.ativo?.id),
                        )?.ativo.descricao ||
                        '—'}
                    </li>
                  ))}
                  {(typeof osDetalhe.equipamentos === 'string'
                    ? (JSON.parse(osDetalhe.equipamentos || '[]') as unknown[])
                    : (osDetalhe.equipamentos as unknown[]) || []
                  ).length === 0 && <li className="text-slate-400">Nenhum.</li>}
                </ul>
              </div>
              <div>
                <RotuloSst>Mudar status</RotuloSst>
                <Select
                  value={osDetalhe.status}
                  onValueChange={(v) => void mudarStatus(osDetalhe, v as StatusOs)}
                >
                  <SelectTrigger className={inputSst}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setOsDetalhe(null)}
            >
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="hidden">
        <Label>OS</Label>
      </p>
    </div>
  )
}
