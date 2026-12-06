// Aba APR — Fase 2 SST: biblioteca de modelos por serviço + emissão de APR.
// Formulário FOR-SST rev.00. Bloqueios NR-12 (equipamento Inapto) e aprovação
// dupla (Segurança + Líder) com validade. Regras duras também no hook sst.pb.js.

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
  aprovarApr,
  ativosComStatusNr12,
  cancelarApr,
  criarApr,
  criarModeloApr,
  atualizarModeloApr,
  etapasDe,
  listarAprs,
  listarModelosApr,
  riscosDe,
  type StatusNr12Ativo,
} from '@/services/seguranca2'
import type { Apr, AprModelo, EtapaApr, RiscoCheck } from '@/types/seguranca2'
import {
  CabecalhoSst,
  CartaoSst,
  RotuloSst,
  AZUL_SST,
  VERMELHO_SST,
  VERDE_SST,
  AMBAR_SST,
  inputSst,
} from './uiSst'
import AssinaturaSst from './AssinaturaSst'
import CabecalhoImpressao from '@/components/CabecalhoImpressao'

const RISCOS_PADRAO: string[] = [
  'Queda de altura',
  'Choque elétrico',
  'Soterramento',
  'Atropelamento / tráfego',
  'Prensamento / aprisionamento',
  'Projeção de partículas',
  'Corte / perfuração',
  'Queimadura',
  'Exposição a ruído',
  'Exposição a poeira',
  'Espaço confinado',
  'Içamento de cargas',
]

const EPI_SUGERIDOS: string[] = [
  'Capacete com jugular',
  'Óculos de segurança',
  'Protetor auricular',
  'Respirador PFF2',
  'Luvas de raspa',
  'Cinto paraquedista + talabarte',
  'Trava-quedas',
  'Bota com biqueira de aço',
  'Colete refletivo',
]

const EPC_SUGERIDOS: string[] = [
  'Linha de vida',
  'Guarda-corpo e rodapé',
  'Sinalização / fita zebrada',
  'Ventilação forçada',
  'Extintor de incêndio',
  'Isolamento de área',
  'Aterramento provisório',
]

function vaziaEtapa(): EtapaApr {
  return { descricao: '', perigos: '', medidas: '' }
}
function vaziosRiscos(): RiscoCheck[] {
  return RISCOS_PADRAO.map((risco) => ({ risco, existe: false, controle: '' }))
}

function dataBR(v?: string): string {
  if (!v) return '—'
  const [a, m, d] = v.slice(0, 10).split('-')
  return d ? `${d}/${m}/${a}` : v
}

function SeloStatus({ status }: { status: string }) {
  const cls =
    status === 'Aprovada'
      ? 'bg-green-900/60 text-green-200 border-green-700'
      : status === 'Cancelada'
        ? 'bg-red-900/60 text-red-200 border-red-700'
        : 'bg-amber-900/60 text-amber-200 border-amber-700'
  return <Badge className={cls}>{status}</Badge>
}

export default function AbaApr() {
  const [obras, setObras] = useState<Obra[]>([])
  const [modelos, setModelos] = useState<AprModelo[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [ativos, setAtivos] = useState<StatusNr12Ativo[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('')
  const [filtroTexto, setFiltroTexto] = useState('')

  // ----- modal de modelo
  const [modalModelo, setModalModelo] = useState(false)
  const [servicoModelo, setServicoModelo] = useState('')
  const [etapasModelo, setEtapasModelo] = useState<EtapaApr[]>([vaziaEtapa()])
  const [editandoModelo, setEditandoModelo] = useState<string | null>(null)

  // ----- modal de APR
  const [modalApr, setModalApr] = useState(false)
  const [modeloEscolhido, setModeloEscolhido] = useState<string>('')
  const [obraId, setObraId] = useState('')
  const [atividade, setAtividade] = useState('')
  const [local, setLocal] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [lider, setLider] = useState('')
  const [equipamentosSel, setEquipamentosSel] = useState<string[]>([])
  const [etapas, setEtapas] = useState<EtapaApr[]>([vaziaEtapa()])
  const [riscos, setRiscos] = useState<RiscoCheck[]>(vaziosRiscos())
  const [epis, setEpis] = useState<string[]>([])
  const [epcs, setEpcs] = useState<string[]>([])
  const [participantes, setParticipantes] = useState('')
  const [assinaturaCiencia, setAssinaturaCiencia] = useState('')
  const [validaAte, setValidaAte] = useState('')

  // ----- aprovação
  const [aprAprovar, setAprAprovar] = useState<Apr | null>(null)
  const [aprovSeg, setAprovSeg] = useState('')
  const [aprovLider, setAprovLider] = useState('')
  const [validadeAprov, setValidadeAprov] = useState('')
  const [assinaturaSeg, setAssinaturaSeg] = useState('')

  const [aprImprimir, setAprImprimir] = useState<Apr | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, m, a, at] = await Promise.all([
        listarObras(),
        listarModelosApr(),
        listarAprs(),
        ativosComStatusNr12(),
      ])
      setObras(o)
      setModelos(m)
      setAprs(a)
      setAtivos(at)
    } catch (e) {
      toast({
        title: 'Erro ao carregar APRs',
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

  const aprsFiltradas = useMemo(() => {
    const t = filtroTexto.trim().toLowerCase()
    return aprs.filter(
      (a) =>
        (!filtroObra || a.obra === filtroObra) &&
        (!t ||
          (a.atividade || '').toLowerCase().includes(t) ||
          (a.codigo || '').toLowerCase().includes(t) ||
          (a.local || '').toLowerCase().includes(t)),
    )
  }, [aprs, filtroObra, filtroTexto])

  const equipamentosBloqueados = useMemo(() => ativos.filter((a) => a.bloqueado), [ativos])

  const nomeObra = (id?: string) => obras.find((o) => o.id === id)?.nome || '—'

  function abrirModalModelo() {
    setEditandoModelo(null)
    setServicoModelo('')
    setEtapasModelo([vaziaEtapa()])
    setModalModelo(true)
  }

  function abrirEdicaoModelo(m: AprModelo) {
    setEditandoModelo(m.id)
    setServicoModelo(m.servico)
    setEtapasModelo(etapasDe(m).length ? etapasDe(m) : [vaziaEtapa()])
    setModalModelo(true)
  }

  async function salvarModelo() {
    if (!servicoModelo.trim()) {
      toast({ title: 'Informe o serviço do modelo', variant: 'destructive' })
      return
    }
    try {
      const dados = {
        servico: servicoModelo.trim(),
        etapas: JSON.stringify(etapasModelo.filter((e) => e.descricao.trim())),
      }
      if (editandoModelo) await atualizarModeloApr(editandoModelo, dados)
      else await criarModeloApr(dados)
      toast({ title: editandoModelo ? 'Modelo atualizado' : 'Modelo criado' })
      setModalModelo(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar modelo',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  function abrirNovaApr(modelo?: AprModelo) {
    setModeloEscolhido(modelo?.id || '')
    setObraId('')
    setAtividade(modelo?.servico || '')
    setLocal('')
    setResponsavel('')
    setLider('')
    setEquipamentosSel([])
    setEtapas(
      modelo ? (etapasDe(modelo).length ? etapasDe(modelo) : [vaziaEtapa()]) : [vaziaEtapa()],
    )
    setRiscos(vaziosRiscos())
    setEpis([])
    setEpcs([])
    setParticipantes('')
    setAssinaturaCiencia('')
    // validade padrão sugerida: 30 dias (validar com responsável técnico)
    const d = new Date()
    d.setDate(d.getDate() + 30)
    setValidaAte(d.toISOString().slice(0, 10))
    setModalApr(true)
  }

  function alternarEquipamento(id: string) {
    setEquipamentosSel((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id],
    )
  }

  async function salvarApr() {
    if (!obraId || !atividade.trim()) {
      toast({ title: 'Obra e atividade são obrigatórias', variant: 'destructive' })
      return
    }
    const riscosAtivos = riscos.filter((r) => r.existe && r.controle.trim())
    if (!riscosAtivos.length) {
      toast({
        title: 'Nenhum risco com controle',
        description: 'Marque os riscos existentes e descreva o controle de cada um.',
        variant: 'destructive',
      })
      return
    }
    const bloq = equipamentosSel
      .map((id) => ativos.find((a) => a.ativo.id === id))
      .filter((x) => x?.bloqueado)
    if (bloq.length) {
      toast({
        title: 'Equipamento bloqueado (NR-12)',
        description: bloq[0]!.motivo,
        variant: 'destructive',
      })
      return
    }
    try {
      await criarApr({
        obra: obraId,
        modelo: modeloEscolhido || undefined,
        atividade: atividade.trim(),
        local: local.trim(),
        responsavel: responsavel.trim(),
        lider: lider.trim(),
        equipamentos: JSON.stringify(equipamentosSel),
        etapas: JSON.stringify(etapas.filter((e) => e.descricao.trim())),
        riscos_check: JSON.stringify(riscosAtivos),
        epis: JSON.stringify(epis),
        epcs: JSON.stringify(epcs),
        participantes: participantes.trim(),
        assinatura_ciencia: assinaturaCiencia || undefined,
        valida_ate: validaAte,
        status: 'Em elaboração',
      })
      toast({
        title: 'APR emitida',
        description: 'Encaminhe para aprovação da Segurança e do Líder.',
      })
      setModalApr(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao emitir APR',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function confirmarAprovacao() {
    if (!aprAprovar) return
    if (!aprovSeg.trim() || !aprovLider.trim() || !validadeAprov || !assinaturaSeg) {
      toast({
        title: 'Aprovação incompleta',
        description: 'Informe os dois aprovadores, a validade e a assinatura da Segurança.',
        variant: 'destructive',
      })
      return
    }
    try {
      await aprovarApr(aprAprovar.id, {
        aprovado_por_seg: aprovSeg.trim(),
        aprovado_por_lider: aprovLider.trim(),
        valida_ate: validadeAprov,
      })
      toast({
        title: `APR ${aprAprovar.codigo} aprovada`,
        description: `Válida até ${dataBR(validadeAprov)}.`,
      })
      setAprAprovar(null)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao aprovar',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function cancelar(apr: Apr) {
    const just = window.prompt(`Justificativa do cancelamento da APR ${apr.codigo}:`)
    if (!just) return
    try {
      await cancelarApr(apr.id, just)
      toast({ title: 'APR cancelada' })
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao cancelar',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  if (carregando) {
    return <p className="text-sm text-slate-400">Carregando APRs…</p>
  }

  return (
    <div className="space-y-4">
      <CabecalhoSst
        codigo="FOR-SST-04"
        revisao="rev.00"
        titulo="Análise Preliminar de Risco (APR)"
        subtitulo="Biblioteca de modelos por serviço e APRs emitidas — aprovação dupla com validade"
      />

      {/* barra de ações */}
      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-sky-700 hover:bg-sky-600" onClick={abrirModalModelo}>
          Novo modelo de APR
        </Button>
        <Button
          className="bg-emerald-700 hover:bg-emerald-600"
          onClick={() => abrirNovaApr(modelos.find((m) => m.id === modeloEscolhido))}
        >
          Emitir APR
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Input
            placeholder="Filtrar por atividade/código…"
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

      {equipamentosBloqueados.length > 0 && (
        <div className="rounded-lg border border-red-700 bg-red-950/50 p-3 text-sm text-red-200">
          <strong>NR-12:</strong> {equipamentosBloqueados.length} equipamento(s) com inspeção INAPTO
          estão bloqueados para APR/OS:{' '}
          {equipamentosBloqueados.map((b) => b.ativo.codigo_caf || b.ativo.descricao).join(', ')}.
        </div>
      )}

      {/* modelos */}
      <CartaoSst titulo={`Biblioteca de modelos (${modelos.length})`}>
        {modelos.length === 0 ? (
          <p className="text-sm text-slate-400">
            Nenhum modelo cadastrado — crie modelos por serviço para agilizar a emissão.
          </p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {modelos.map((m) => (
              <li key={m.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-100">{m.servico}</p>
                    <p className="text-xs text-slate-400">{etapasDe(m).length} etapa(s)</p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-600"
                      onClick={() => abrirEdicaoModelo(m)}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      className="bg-emerald-700 hover:bg-emerald-600"
                      onClick={() => abrirNovaApr(m)}
                    >
                      Usar
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CartaoSst>

      {/* APRs emitidas */}
      <CartaoSst titulo={`APRs emitidas (${aprsFiltradas.length})`}>
        {aprsFiltradas.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma APR encontrada com esse filtro.</p>
        ) : (
          <div className="space-y-2">
            {aprsFiltradas.map((a) => {
              const et = etapasDe(a)
              const rc = riscosDe(a)
              const venceEm = (a.valida_ate || '').slice(0, 10)
              const vencida = venceEm && venceEm < hojeISO()
              return (
                <div key={a.id} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-sky-300">
                      {a.codigo || a.id.slice(0, 6)}
                    </span>
                    <span className="font-medium text-slate-100">{a.atividade}</span>
                    <SeloStatus status={a.status} />
                    {vencida && a.status !== 'Cancelada' && (
                      <Badge className="border-red-700 bg-red-900/60 text-red-200">
                        Vencida em {dataBR(venceEm)}
                      </Badge>
                    )}
                    {!vencida && venceEm && (
                      <span className="text-xs text-slate-400">Válida até {dataBR(venceEm)}</span>
                    )}
                    <span className="ml-auto text-xs text-slate-400">
                      {nomeObra(a.obra)}
                      {a.local ? ` · ${a.local}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs text-slate-400">
                    <span>{et.length} etapa(s)</span>
                    <span>·</span>
                    <span>{rc.filter((r) => r.existe).length} risco(s) com controle</span>
                    {a.aprovado_por_seg && <span>· Seg: {a.aprovado_por_seg}</span>}
                    {a.aprovado_por_lider && <span>· Líder: {a.aprovado_por_lider}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.status !== 'Aprovada' && a.status !== 'Cancelada' && (
                      <Button
                        size="sm"
                        className="bg-sky-700 hover:bg-sky-600"
                        onClick={() => {
                          setAprAprovar(a)
                          setAprovSeg('')
                          setAprovLider('')
                          setValidadeApreDefault(a)
                        }}
                      >
                        Aprovar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-600"
                      onClick={() => setAprImprimir(a)}
                    >
                      Imprimir
                    </Button>
                    {a.status !== 'Cancelada' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-800 text-red-300 hover:bg-red-950"
                        onClick={() => void cancelar(a)}
                      >
                        Cancelar
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CartaoSst>

      {/* -------- modal modelo -------- */}
      <Dialog open={modalModelo} onOpenChange={setModalModelo}>
        <DialogContent className="max-w-2xl border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>{editandoModelo ? 'Editar modelo' : 'Novo modelo de APR'}</DialogTitle>
            <DialogDescription>Modelo por serviço com etapas, perigos e medidas.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="mod-servico">Serviço</RotuloSst>
              <Input
                id="mod-servico"
                className={inputSst}
                value={servicoModelo}
                onChange={(e) => setServicoModelo(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <RotuloSst>Etapas do serviço</RotuloSst>
              {etapasModelo.map((et, i) => (
                <div
                  key={i}
                  className="grid gap-2 rounded-lg border border-slate-700 p-2 md:grid-cols-3"
                >
                  <Input
                    placeholder={`Etapa ${i + 1}`}
                    className={inputSst}
                    value={et.descricao}
                    onChange={(e) =>
                      setEtapasModelo((ats) =>
                        ats.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Perigos"
                    className={inputSst}
                    value={et.perigos}
                    onChange={(e) =>
                      setEtapasModelo((ats) =>
                        ats.map((x, j) => (j === i ? { ...x, perigos: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Medidas de controle"
                    className={inputSst}
                    value={et.medidas}
                    onChange={(e) =>
                      setEtapasModelo((ats) =>
                        ats.map((x, j) => (j === i ? { ...x, medidas: e.target.value } : x)),
                      )
                    }
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                className="border-slate-600"
                onClick={() => setEtapasModelo((e) => [...e, vaziaEtapa()])}
              >
                + etapa
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setModalModelo(false)}
            >
              Cancelar
            </Button>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => void salvarModelo()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal APR -------- */}
      <Dialog open={modalApr} onOpenChange={setModalApr}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Emitir APR</DialogTitle>
            <DialogDescription>
              {modelos.find((m) => m.id === modeloEscolhido)?.servico
                ? `Baseado no modelo: ${modelos.find((m) => m.id === modeloEscolhido)!.servico}`
                : 'Sem modelo base — preencha manualmente.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="apr-obra">Obra *</RotuloSst>
                <Select value={obraId} onValueChange={setObraId}>
                  <SelectTrigger id="apr-obra" className={inputSst}>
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
                <RotuloSst htmlFor="apr-ativ">Atividade *</RotuloSst>
                <Input
                  id="apr-ativ"
                  className={inputSst}
                  value={atividade}
                  onChange={(e) => setAtividade(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-local">Local</RotuloSst>
                <Input
                  id="apr-local"
                  className={inputSst}
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-resp">Responsável técnico</RotuloSst>
                <Input
                  id="apr-resp"
                  className={inputSst}
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-lider">Líder da equipe</RotuloSst>
                <Input
                  id="apr-lider"
                  className={inputSst}
                  value={lider}
                  onChange={(e) => setLider(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-valida">Válida até</RotuloSst>
                <Input
                  id="apr-valida"
                  type="date"
                  className={inputSst}
                  value={validaAte}
                  onChange={(e) => setValidaAte(e.target.value)}
                />
              </div>
            </div>

            {/* equipamentos NR-12 */}
            <div>
              <RotuloSst>Equipamentos envolvidos (NR-12)</RotuloSst>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-700 p-2">
                {ativos.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum equipamento cadastrado.</p>
                )}
                {ativos.map((s) => (
                  <label
                    key={s.ativo.id}
                    className={cn(
                      'flex items-center gap-2 rounded px-1 py-0.5 text-sm',
                      s.bloqueado ? 'text-red-300' : 'text-slate-200',
                    )}
                  >
                    <Checkbox
                      checked={equipamentosSel.includes(s.ativo.id)}
                      disabled={s.bloqueado}
                      onCheckedChange={() => alternarEquipamento(s.ativo.id)}
                    />
                    <span>{s.ativo.codigo_caf || s.ativo.descricao}</span>
                    {s.bloqueado && (
                      <Badge className="border-red-700 bg-red-900/60 text-red-200">
                        Inapto (NR-12)
                      </Badge>
                    )}
                  </label>
                ))}
              </div>
            </div>

            {/* riscos S/N */}
            <div>
              <RotuloSst>Checklist de riscos (S/N) com controle</RotuloSst>
              <div className="space-y-1 rounded-lg border border-slate-700 p-2">
                {riscos.map((r, i) => (
                  <div key={r.risco} className="flex items-center gap-2">
                    <Checkbox
                      id={`risco-${i}`}
                      checked={r.existe}
                      onCheckedChange={(v) =>
                        setRiscos((rs) =>
                          rs.map((x, j) => (j === i ? { ...x, existe: Boolean(v) } : x)),
                        )
                      }
                    />
                    <Label htmlFor={`risco-${i}`} className="w-48 text-sm text-slate-200">
                      {r.risco}
                    </Label>
                    {r.existe && (
                      <Input
                        placeholder="Medida de controle *"
                        className={cn(inputSst, 'flex-1')}
                        value={r.controle}
                        onChange={(e) =>
                          setRiscos((rs) =>
                            rs.map((x, j) => (j === i ? { ...x, controle: e.target.value } : x)),
                          )
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* etapas */}
            <div>
              <RotuloSst>Etapas / sequência</RotuloSst>
              <div className="space-y-2">
                {etapas.map((et, i) => (
                  <div
                    key={i}
                    className="grid gap-2 rounded-lg border border-slate-700 p-2 md:grid-cols-3"
                  >
                    <Input
                      placeholder={`Etapa ${i + 1}`}
                      className={inputSst}
                      value={et.descricao}
                      onChange={(e) =>
                        setEtapas((es) =>
                          es.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)),
                        )
                      }
                    />
                    <Input
                      placeholder="Perigos"
                      className={inputSst}
                      value={et.perigos}
                      onChange={(e) =>
                        setEtapas((es) =>
                          es.map((x, j) => (j === i ? { ...x, perigos: e.target.value } : x)),
                        )
                      }
                    />
                    <Input
                      placeholder="Medidas"
                      className={inputSst}
                      value={et.medidas}
                      onChange={(e) =>
                        setEtapas((es) =>
                          es.map((x, j) => (j === i ? { ...x, medidas: e.target.value } : x)),
                        )
                      }
                    />
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-600"
                  onClick={() => setEtapas((e) => [...e, vaziaEtapa()])}
                >
                  + etapa
                </Button>
              </div>
            </div>

            {/* EPI / EPC */}
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst>EPIs requeridos</RotuloSst>
                <div className="space-y-1 rounded-lg border border-slate-700 p-2">
                  {EPI_SUGERIDOS.map((epi) => (
                    <label key={epi} className="flex items-center gap-2 text-sm text-slate-200">
                      <Checkbox
                        checked={epis.includes(epi)}
                        onCheckedChange={() =>
                          setEpis((x) =>
                            x.includes(epi) ? x.filter((y) => y !== epi) : [...x, epi],
                          )
                        }
                      />
                      {epi}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <RotuloSst>EPCs requeridos</RotuloSst>
                <div className="space-y-1 rounded-lg border border-slate-700 p-2">
                  {EPC_SUGERIDOS.map((epc) => (
                    <label key={epc} className="flex items-center gap-2 text-sm text-slate-200">
                      <Checkbox
                        checked={epcs.includes(epc)}
                        onCheckedChange={() =>
                          setEpcs((x) =>
                            x.includes(epc) ? x.filter((y) => y !== epc) : [...x, epc],
                          )
                        }
                      />
                      {epc}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* participantes + assinatura de ciência */}
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="apr-part">Participantes (nomes)</RotuloSst>
                <Textarea
                  id="apr-part"
                  className={inputSst}
                  rows={3}
                  placeholder="Um por linha"
                  value={participantes}
                  onChange={(e) => setParticipantes(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst>Assinatura de ciência do líder</RotuloSst>
                <AssinaturaSst aoAssinar={(r) => setAssinaturaCiencia(r.hash || '')} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setModalApr(false)}
            >
              Cancelar
            </Button>
            <Button
              className="bg-emerald-700 hover:bg-emerald-600"
              onClick={() => void salvarApr()}
            >
              Emitir APR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal aprovação -------- */}
      <Dialog open={!!aprAprovar} onOpenChange={(v) => !v && setAprAprovar(null)}>
        <DialogContent className="max-w-lg border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Aprovar APR {aprAprovar?.codigo}</DialogTitle>
            <DialogDescription>Aprovação dupla: Segurança e Líder, com validade.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <RotuloSst htmlFor="ap-seg">Aprovado pela Segurança</RotuloSst>
              <Input
                id="ap-seg"
                className={inputSst}
                value={aprovSeg}
                onChange={(e) => setAprovSeg(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="ap-lider">Aprovado pelo Líder</RotuloSst>
              <Input
                id="ap-lider"
                className={inputSst}
                value={aprovLider}
                onChange={(e) => setAprovLider(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst htmlFor="ap-valida">Válida até</RotuloSst>
              <Input
                id="ap-valida"
                type="date"
                className={inputSst}
                value={validadeAprov}
                onChange={(e) => setValidadeAprov(e.target.value)}
              />
            </div>
            <div>
              <RotuloSst>Assinatura da Segurança</RotuloSst>
              <AssinaturaSst aoAssinar={(r) => setAssinaturaSeg(r.hash || '')} />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-600"
              onClick={() => setAprAprovar(null)}
            >
              Voltar
            </Button>
            <Button
              className="bg-emerald-700 hover:bg-emerald-600"
              onClick={() => void confirmarAprovacao()}
            >
              Confirmar aprovação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- impressão -------- */}
      <Dialog open={!!aprImprimir} onOpenChange={(v) => !v && setAprImprimir(null)}>
        <DialogContent className="max-w-3xl border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Imprimir APR {aprImprimir?.codigo}</DialogTitle>
            <DialogDescription>FOR-SST-04 rev.00</DialogDescription>
          </DialogHeader>
          {aprImprimir && <TextoApr apr={aprImprimir} nomeObra={nomeObra(aprImprimir.obra)} />}
          <DialogFooter>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => window.print()}>
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function setValidadeApreDefault(_a: Apr) {
  // mantém validade em branco para o usuário definir na aprovação
}

function TextoApr({ apr, nomeObra }: { apr: Apr; nomeObra: string }) {
  const et = etapasDe(apr)
  const rc = riscosDe(apr)
  const epis = JSON.parse(apr.epis || '[]') as string[]
  const epcs = JSON.parse(apr.epcs || '[]') as string[]
  return (
    <div className="max-h-[55dvh] overflow-y-auto rounded-lg bg-white p-6 text-sm text-slate-900">
      <CabecalhoImpressao titulo="Análise Preliminar de Risco — FOR-SST-04 rev.00" />
      <div className="mt-3 space-y-1">
        <p>
          <strong>Código:</strong> {apr.codigo || '—'}
        </p>
        <p>
          <strong>Obra:</strong> {nomeObra}
        </p>
        <p>
          <strong>Atividade:</strong> {apr.atividade}
        </p>
        <p>
          <strong>Local:</strong> {apr.local || '—'}
        </p>
        <p>
          <strong>Responsável técnico:</strong> {apr.responsavel || '—'} · <strong>Líder:</strong>{' '}
          {apr.lider || '—'}
        </p>
        <p>
          <strong>Válida até:</strong> {dataBR(apr.valida_ate)} · <strong>Status:</strong>{' '}
          {apr.status}
        </p>
      </div>
      <h4 className="mt-3 font-bold">Etapas</h4>
      <ol className="list-decimal pl-5">
        {et.map((e, i) => (
          <li key={i}>
            {e.descricao} — <em>{e.perigos}</em> → {e.medidas}
          </li>
        ))}
      </ol>
      <h4 className="mt-3 font-bold">Riscos</h4>
      <ul className="list-disc pl-5">
        {rc.map((r) => (
          <li key={r.risco} className={r.existe ? '' : 'text-slate-400 line-through'}>
            {r.risco}: {r.existe ? r.controle : 'não se aplica'}
          </li>
        ))}
      </ul>
      <h4 className="mt-3 font-bold">EPIs / EPCs</h4>
      <p>{epis.join(', ') || '—'}</p>
      <p>{epcs.join(', ') || '—'}</p>
      <h4 className="mt-3 font-bold">Participantes</h4>
      <p className="whitespace-pre-line">{apr.participantes || '—'}</p>
      <div className="mt-6 grid grid-cols-2 gap-6 text-center text-xs">
        <div className="border-t border-slate-800 pt-1">Segurança</div>
        <div className="border-t border-slate-800 pt-1">Líder</div>
      </div>
    </div>
  )
}
