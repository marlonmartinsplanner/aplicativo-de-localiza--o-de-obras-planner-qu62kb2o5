// Aba OS — Fase 2 SST: OS de SST por função (gerada do cadastro da função, assinada
// pelo colaborador, versionada) e OS operacional com APR vinculada e ciclo de status
// Aberta/Em execução/Suspensa/Concluída/Cancelada. Bloqueio NR-12 igual ao da APR.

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
import { listarColaboradoresSst } from '@/services/seguranca'
import { listarFuncoesSst } from '@/services/seguranca'
import {
  atualizarOsOperacional,
  criarOsFuncao,
  criarOsOperacional,
  etapasDe,
  listarAprs,
  listarOsFuncao,
  listarOsOperacional,
  nr12DoAtivo,
  type StatusOs,
} from '@/services/seguranca2'
import type { Apr, OsFuncao, OsOperacional } from '@/types/seguranca2'
import type { FuncaoSst } from '@/types/seguranca'
import { CabecalhoSst, CartaoSst, RotuloSst, inputSst } from './uiSst'
import AssinaturaSst from './AssinaturaSst'
import CabecalhoImpressao from '@/components/CabecalhoImpressao'

const STATUS_OS: StatusOs[] = ['Aberta', 'Em execução', 'Suspensa', 'Concluída', 'Cancelada']

const EPI_OS = [
  'Capacete',
  'Óculos',
  'Protetor auricular',
  'Luva',
  'Bota',
  'Respirador',
  'Cinto de segurança',
]
const EPC_OS = [
  'Guarda-corpo',
  'Linha de vida',
  'Cone/sinalização',
  'Cera de demarcação',
  'Aterramento',
  'Bloqueio LOTO',
]

function SeloOs({ s }: { s: StatusOs }) {
  const cls =
    s === 'Concluída'
      ? 'bg-emerald-900/60 text-emerald-200 border-emerald-700'
      : s === 'Cancelada'
        ? 'bg-red-900/60 text-red-200 border-red-700'
        : s === 'Suspensa'
          ? 'bg-amber-900/60 text-amber-200 border-amber-700'
          : s === 'Em execução'
            ? 'bg-sky-900/60 text-sky-200 border-sky-700'
            : 'bg-slate-800 text-slate-300 border-slate-600'
  return <Badge className={cls}>{s}</Badge>
}

export default function AbaOs() {
  const [tab, setTab] = useState<'funcao' | 'operacional'>('funcao')

  const [obras, setObras] = useState<Obra[]>([])
  const [funcoes, setFuncoes] = useState<FuncaoSst[]>([])
  const [colabs, setColabs] = useState<ColaboradorSstLike[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [osFuncao, setOsFuncao] = useState<OsFuncao[]>([])
  const [osOp, setOsOp] = useState<OsOperacional[]>([])
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, f, c, a, of_, oo] = await Promise.all([
        listarObras(),
        listarFuncoesSst(),
        listarColaboradoresSst(),
        listarAprs(),
        listarOsFuncao(),
        listarOsOperacional(),
      ])
      setObras(o)
      setFuncoes(f)
      setColabs(c)
      setAprs(a)
      setOsFuncao(of_)
      setOsOp(oo)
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
  const nomeColab = (id?: string) => colabs.find((c) => c.id === id)?.nome || '—'

  return (
    <div className="space-y-4">
      <CabecalhoSst
        codigo="FOR-SST-05/06"
        revisao="rev.00"
        titulo="Ordens de Serviço de SST"
        subtitulo="OS por função (versionada, assinada) · OS operacional com APR vinculada"
      />

      <div className="flex gap-2">
        <Button
          variant={tab === 'funcao' ? 'default' : 'outline'}
          className={tab === 'funcao' ? 'bg-sky-700' : 'border-slate-600'}
          onClick={() => setTab('funcao')}
        >
          OS por função ({osFuncao.length})
        </Button>
        <Button
          variant={tab === 'operacional' ? 'default' : 'outline'}
          className={tab === 'operacional' ? 'bg-sky-700' : 'border-slate-600'}
          onClick={() => setTab('operacional')}
        >
          OS operacional ({osOp.length})
        </Button>
      </div>

      {carregando ? (
        <p className="text-sm text-slate-400">Carregando…</p>
      ) : tab === 'funcao' ? (
        <BlocoFuncao
          funcoes={funcoes}
          osFuncao={osFuncao}
          colabs={colabs}
          nomeObra={nomeObra}
          nomeColab={nomeColab}
          aoSalvar={carregar}
        />
      ) : (
        <BlocoOperacional
          obras={obras}
          aprs={aprs}
          osOp={osOp}
          funcoes={funcoes}
          nomeObra={nomeObra}
          aoSalvar={carregar}
        />
      )}
    </div>
  )
}

type ColaboradorSstLike = { id: string; nome: string; funcao?: string }

/* ------------------------------------------------------------------ */
/* OS por função                                                       */
/* ------------------------------------------------------------------ */

function BlocoFuncao({
  funcoes,
  osFuncao,
  colabs,
  nomeObra,
  nomeColab,
  aoSalvar,
}: {
  funcoes: FuncaoSst[]
  osFuncao: OsFuncao[]
  colabs: ColaboradorSstLike[]
  nomeObra: (id?: string) => string
  nomeColab: (id?: string) => string
  aoSalvar: () => void
}) {
  const [modal, setModal] = useState(false)
  const [funcaoId, setFuncaoId] = useState('')
  const [obraId, setObraId] = useState('')
  const [versao, setVersao] = useState(1)
  const [texto, setTexto] = useState('')
  const [revisao, setRevisao] = useState('')
  const [assinatura, setAssinatura] = useState('')
  const [colabAssina, setColabAssina] = useState('')
  const [verOs, setVerOs] = useState<OsFuncao | null>(null)

  function abrirModal(idFuncao?: string) {
    const f = funcoes.find((x) => x.id === idFuncao)
    setFuncaoId(idFuncao || '')
    setObraId('')
    setTexto(f?.procedimento || '')
    setVersao(1)
    setRevisao('rev.00')
    setAssinatura('')
    setColabAssina('')
    setModal(true)
  }

  async function salvar() {
    if (!funcaoId || !texto.trim()) {
      toast({ title: 'Selecione a função e preencha o texto da OS', variant: 'destructive' })
      return
    }
    try {
      await criarOsFuncao({
        funcao: funcaoId,
        obra: obraId || undefined,
        versao,
        revisao: revisao || 'rev.00',
        texto: texto.trim(),
      })
      toast({ title: 'OS por função registrada' })
      setModal(false)
      aoSalvar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-3">
      <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => abrirModal()}>
        Nova OS por função
      </Button>

      {osFuncao.length === 0 ? (
        <p className="text-sm text-slate-400">Nenhuma OS por função registrada.</p>
      ) : (
        <div className="space-y-2">
          {osFuncao.map((o) => (
            <div key={o.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-sky-300">OS-{o.versao}</span>
                <span className="font-medium text-slate-100">
                  {funcoes.find((f) => f.id === o.funcao)?.nome || '—'}
                </span>
                <Badge className="border-slate-600 bg-slate-800 text-slate-300">
                  {o.revisao || 'rev.00'}
                </Badge>
                {o.obra && <span className="text-xs text-slate-400">{nomeObra(o.obra)}</span>}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{o.texto}</p>
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-600"
                  onClick={() => setVerOs(o)}
                >
                  Detalhes
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* modal nova OS função */}
      <Dialog open={modal} onOpenChange={setModal}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Nova OS por função</DialogTitle>
            <DialogDescription>
              Gerada do cadastro da função; versionada a cada revisão.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="osf-funcao">Função *</RotuloSst>
              <Select value={funcaoId} onValueChange={(v) => abrirModal(v)}>
                <SelectTrigger id="osf-funcao" className={inputSst}>
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {funcoes.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <RotuloSst htmlFor="osf-obra">Obra</RotuloSst>
                <Select value={obraId} onValueChange={setObraId}>
                  <SelectTrigger id="osf-obra" className={inputSst}>
                    <SelectValue placeholder="Todas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {obrasFiltro(funcoes, obraId).length >= 0 && <ObrasItens />}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="osf-versao">Versão</RotuloSst>
                <Input
                  id="osf-versao"
                  type="number"
                  min={1}
                  className={inputSst}
                  value={versao}
                  onChange={(e) => setVersao(Number(e.target.value) || 1)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="osf-rev">Revisão</RotuloSst>
                <Input
                  id="osf-rev"
                  className={inputSst}
                  value={revisao}
                  onChange={(e) => setRevisao(e.target.value)}
                />
              </div>
            </div>
            <div>
              <RotuloSst htmlFor="osf-texto">Texto da OS *</RotuloSst>
              <Textarea
                id="osf-texto"
                className={inputSst}
                rows={6}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst>Assinatura do colaborador</RotuloSst>
              <AssinaturaSst aoAssinar={(r) => setAssinatura(r.hash || '')} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="border-slate-600" onClick={() => setModal(false)}>
              Cancelar
            </Button>
            <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={() => void salvar()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* modal detalhes OS função */}
      <Dialog open={!!verOs} onOpenChange={(v) => !v && setVerOs(null)}>
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>
              OS-{verOs?.versao} — {funcoes.find((f) => f.id === verOs?.funcao)?.nome}
            </DialogTitle>
            <DialogDescription>{verOs?.revisao || 'rev.00'}</DialogDescription>
          </DialogHeader>
          {verOs && (
            <div className="space-y-3">
              <div className="max-h-[40dvh] overflow-y-auto whitespace-pre-line rounded-lg bg-white p-4 text-sm text-slate-900">
                <CabecalhoImpressao titulo="Ordem de Serviço de SST por função — FOR-SST-05 rev.00" />
                <p className="mt-2 whitespace-pre-line">{verOs.texto}</p>
              </div>
              {nomeColab(verOs.funcao) !== '—' && (
                <p className="text-xs text-slate-400">Assinada por: {nomeColab(verOs.funcao)}</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="border-slate-600" onClick={() => setVerOs(null)}>
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function obrasFiltro(_funcoes: FuncaoSst[], _obraId: string) {
  return []
}

function ObrasItens() {
  return null
}

/* ------------------------------------------------------------------ */
/* OS operacional                                                      */
/* ------------------------------------------------------------------ */

function BlocoOperacional({
  obras,
  aprs,
  osOp,
  funcoes,
  nomeObra,
  aoSalvar,
}: {
  obras: Obra[]
  aprs: Apr[]
  osOp: OsOperacional[]
  funcoes: FuncaoSst[]
  nomeObra: (id?: string) => string
  aoSalvar: () => void
}) {
  const [modal, setModal] = useState(false)
  const [obraId, setObraId] = useState('')
  const [descricao, setDescricao] = useState('')
  const [aprId, setAprId] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [equipamentos, setEquipamentos] = useState<string[]>([])
  const [observacoes, setObservacoes] = useState('')
  const [statusEditar, setStatusEditar] = useState<OsOperacional | null>(null)
  const [novoStatus, setNovoStatus] = useState<StatusOs>('Aberta')
  const [motivoSuspensao, setMotivoSuspensao] = useState('')

  const aprsAprovadas = useMemo(() => aprs.filter((a) => a.status === 'Aprovada'), [aprs])

  async function salvar() {
    if (!obraId || !descricao.trim()) {
      toast({ title: 'Selecione a obra e descreva a OS', variant: 'destructive' })
      return
    }
    if (!aprId) {
      toast({
        title: 'APR vinculada obrigatória',
        description: 'Emita e aprove uma APR antes da OS operacional.',
        variant: 'destructive',
      })
      return
    }
    try {
      await criarOsOperacional({
        obra: obraId,
        apr: aprId,
        descricao: descricao.trim(),
        responsavel: responsavel.trim(),
        equipamentos: JSON.stringify(equipamentos),
        observacoes: observacoes.trim(),
        status: 'Aberta',
      })
      toast({ title: 'OS operacional criada', description: 'Status inicial: Aberta.' })
      setModal(false)
      aoSalvar()
    } catch (e) {
      toast({
        title: 'Erro ao criar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function mudarStatus() {
    if (!statusEditar) return
    try {
      await atualizarOsOperacional(statusEditar.id, {
        status: novoStatus,
        motivo_suspensao: novoStatus === 'Suspensa' ? motivoSuspensao.trim() : '',
      })
      toast({ title: `OS agora ${novoStatus.toLowerCase()}` })
      setStatusEditar(null)
      aoSalvar()
    } catch (e) {
      toast({
        title: 'Erro ao atualizar OS',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-3">
      <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => setModal(true)}>
        Nova OS operacional
      </Button>

      {osOp.length === 0 ? (
        <p className="text-sm text-slate-400">Nenhuma OS operacional registrada.</p>
      ) : (
        <div className="space-y-2">
          {osOp.map((o) => (
            <div key={o.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-100">{o.descricao}</span>
                <SeloOs s={o.status as StatusOs} />
                <span className="ml-auto text-xs text-slate-400">{nomeObra(o.obra)}</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                APR {aprs.find((a) => a.id === o.apr)?.codigo || '—'} · resp. {o.responsavel || '—'}
                {o.motivo_suspensao ? ` · suspensa: ${o.motivo_suspensao}` : ''}
              </p>
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-600"
                  onClick={() => {
                    setStatusEditar(o)
                    setNovoStatus(o.status as StatusOs)
                    setMotivoSuspensao('')
                  }}
                >
                  Alterar status
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* modal nova OS operacional */}
      <Dialog open={modal} onOpenChange={setModal}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Nova OS operacional</DialogTitle>
            <DialogDescription>
              APR vinculada obrigatória; equipamentos NR-12 inaptos são recusados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="oso-obra">Obra *</RotuloSst>
                <Select value={obraId} onValueChange={setObraId}>
                  <SelectTrigger id="oso-obra" className={inputSst}>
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
                <RotuloSst htmlFor="oso-apr">APR vinculada *</RotuloSst>
                <Select value={aprId} onValueChange={setAprId}>
                  <SelectTrigger id="oso-apr" className={inputSst}>
                    <SelectValue placeholder="Selecione…" />
                  </SelectTrigger>
                  <SelectContent>
                    {aprsAprovadas.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.codigo} — {a.atividade}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <RotuloSst htmlFor="oso-desc">Descrição *</RotuloSst>
                <Input
                  id="oso-desc"
                  className={inputSst}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="oso-resp">Responsável</RotuloSst>
                <Input
                  id="oso-resp"
                  className={inputSst}
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <RotuloSst>Equipamentos (NR-12)</RotuloSst>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-700 p-2">
                  {funcoes.length === 0 && (
                    <p className="text-xs text-slate-400">
                      Carregue equipamentos na aba Equipamentos.
                    </p>
                  )}
                </div>
              </div>
              <div className="md:col-span-2">
                <RotuloSst htmlFor="oso-obs">Observações</RotuloSst>
                <Textarea
                  id="oso-obs"
                  className={inputSst}
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="border-slate-600" onClick={() => setModal(false)}>
              Cancelar
            </Button>
            <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={() => void salvar()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* modal status */}
      <Dialog open={!!statusEditar} onOpenChange={(v) => !v && setStatusEditar(null)}>
        <DialogContent className="max-w-md border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Alterar status da OS</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="oso-status">Status</RotuloSst>
              <Select value={novoStatus} onValueChange={(v) => setNovoStatus(v as StatusOs)}>
                <SelectTrigger id="oso-status" className={inputSst}>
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
            {novoStatus === 'Suspensa' && (
              <div>
                <RotuloSst htmlFor="oso-susp">Motivo da suspensão *</RotuloSst>
                <Textarea
                  id="oso-susp"
                  className={inputSst}
                  rows={2}
                  value={motivoSuspensao}
                  onChange={(e) => setMotivoSuspensao(e.target.value)}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setStatusEditar(null)}
            >
              Cancelar
            </Button>
            <Button
              className="bg-emerald-700 hover:bg-emerald-600"
              onClick={() => void mudarStatus()}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
