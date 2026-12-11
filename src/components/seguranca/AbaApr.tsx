// Aba APR — Fase 2 SST: biblioteca de modelos por serviço + emissão de APR.
// FOR-SST-04 rev.00. Aprovação dupla (Segurança + Líder) com validade; aviso
// NR-12 de equipamentos bloqueados (validação dura no hook sst.pb.js).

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
import { dataBR, hojeISO, listarParamNormativos } from '@/services/seguranca'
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
import { CabecalhoSst } from './CabecalhoSst'
import { CartaoEquip as CartaoSst, Rotulo as RotuloSst, inputCls as inputSst } from './uiSst'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import TextoApr from './ImpressaoApr'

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

const DIAS_VALIDADE_PADRAO = 30

/** Risco com a medida de controle (campo extra do JSON riscos_check). */
interface RiscoComControle extends RiscoCheck {
  controle: string
}

function vaziaEtapa(): EtapaApr {
  return { etapa: '', perigos: '', medidas: '' }
}

function vaziosRiscos(): RiscoComControle[] {
  return RISCOS_PADRAO.map((pergunta) => ({ pergunta, resposta: 'N', controle: '' }))
}

const obId = (o: Apr['obra']) => (typeof o === 'string' ? o : o.id)

function SeloStatus({ status }: { status: string }) {
  const cls =
    status === 'Aprovada'
      ? 'bg-green-900/60 text-green-200 border-green-700'
      : status === 'Cancelada' || status === 'Recusada'
        ? 'bg-red-900/60 text-red-200 border-red-700'
        : 'bg-amber-900/60 text-amber-200 border-amber-700'
  return <Badge className={cls}>{status}</Badge>
}

/** Procura na tabela de parâmetros normativos a validade padrão da APR (em dias). */
function diasDeValidadeNosParams(params: unknown[]): { dias: number; achou: boolean } {
  for (const p of params) {
    const txt = Object.values(p as Record<string, unknown>)
      .filter((v) => typeof v === 'string')
      .join(' ')
    if (/APR/i.test(txt) && /validade|valida/i.test(txt)) {
      const m = txt.match(/(\d+)\s*dias?/i)
      if (m) return { dias: parseInt(m[1]!, 10), achou: true }
    }
  }
  return { dias: DIAS_VALIDADE_PADRAO, achou: false }
}

function dataPadrao(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}

export default function AbaApr() {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  // Alçadas: gravar exige EDITAR/MODIFICAR na aba Segurança (podeGravar);
  // a APROVAÇÃO da APR é restrita a Diretoria ou master (Marlon/Carla por e-mail).
  // Alterar registro existente: só criador, papel Segurança/RH ou master.
  const podeSalvarAba = podeGravar(nivel('Segurança'))
  const podeAprovar = !!usuario && (ehMaster(usuario.email) || usuario.papel === 'Diretoria')
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }
  const [obras, setObras] = useState<Obra[]>([])
  const [modelos, setModelos] = useState<AprModelo[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [ativos, setAtivos] = useState<StatusNr12Ativo[]>([])
  const [carregando, setCarregando] = useState(true)

  // validade padrão da APR — lida da tabela de parâmetros normativos
  const [validadeDias, setValidadeDias] = useState(DIAS_VALIDADE_PADRAO)
  const [validadeAviso, setValidadeAviso] = useState(false)

  const [filtroObra, setFiltroObra] = useState('')
  const [filtroTexto, setFiltroTexto] = useState('')

  // ----- modal de modelo
  const [modalModelo, setModalModelo] = useState(false)
  const [servicoModelo, setServicoModelo] = useState('')
  const [etapasModelo, setEtapasModelo] = useState<EtapaApr[]>([vaziaEtapa()])
  const [editandoModelo, setEditandoModelo] = useState<string | null>(null)

  // ----- modal de APR
  const [modalApr, setModalApr] = useState(false)
  const [modeloEscolhido, setModeloEscolhido] = useState('')
  const [obraId, setObraId] = useState('')
  const [tipo, setTipo] = useState<Apr['tipo']>('Planejada')
  const [atividade, setAtividade] = useState('')
  const [ambiente, setAmbiente] = useState('')
  const [setor, setSetor] = useState('')
  const [solicitante, setSolicitante] = useState('')
  const [coordenacao, setCoordenacao] = useState('')
  const [dataHoraInicio, setDataHoraInicio] = useState('')
  const [etapas, setEtapas] = useState<EtapaApr[]>([vaziaEtapa()])
  const [riscos, setRiscos] = useState<RiscoComControle[]>(vaziosRiscos())
  const [epis, setEpis] = useState<string[]>([])
  const [epcs, setEpcs] = useState<string[]>([])
  const [participantes, setParticipantes] = useState('')
  const [validaAte, setValidaAte] = useState('')

  // ----- aprovação
  const [aprAprovar, setAprAprovar] = useState<Apr | null>(null)
  const [aprovSeg, setAprovSeg] = useState('')
  const [aprovLider, setAprovLider] = useState('')
  const [validadeAprov, setValidadeAprov] = useState('')

  const [aprImprimir, setAprImprimir] = useState<Apr | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, m, a, at, params] = await Promise.all([
        listarObras(),
        listarModelosApr(),
        listarAprs(),
        ativosComStatusNr12(),
        listarParamNormativos().catch(() => []),
      ])
      setObras(o)
      setModelos(m)
      setAprs(a)
      setAtivos(at)
      const v = diasDeValidadeNosParams(params)
      setValidadeDias(v.dias)
      setValidadeAviso(!v.achou)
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
        (!filtroObra || filtroObra === 'all' || obId(a.obra) === filtroObra) &&
        (!t ||
          (a.descricao_atividade || '').toLowerCase().includes(t) ||
          (a.codigo || '').toLowerCase().includes(t) ||
          (a.ambiente || '').toLowerCase().includes(t)),
    )
  }, [aprs, filtroObra, filtroTexto])

  const equipamentosBloqueados = useMemo(() => ativos.filter((a) => a.bloqueado), [ativos])

  const nomeObra = (v?: string | { id?: string }) =>
    obras.find((o) => o.id === (typeof v === 'string' ? v : v?.id))?.nome || '—'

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
        etapas: JSON.stringify(etapasModelo.filter((e) => e.etapa.trim())),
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
    setTipo('Planejada')
    setAtividade(modelo?.servico || '')
    setAmbiente(modelo?.ambiente || '')
    setSetor('')
    setSolicitante('')
    setCoordenacao('')
    setDataHoraInicio('')
    setEtapas(
      modelo ? (etapasDe(modelo).length ? etapasDe(modelo) : [vaziaEtapa()]) : [vaziaEtapa()],
    )
    setRiscos(vaziosRiscos())
    setEpis([])
    setEpcs([])
    setParticipantes('')
    // validade padrão: da tabela de parâmetros normativos (ou 30 dias com aviso)
    setValidaAte(dataPadrao(validadeDias))
    setModalApr(true)
  }

  async function salvarApr() {
    if (!podeSalvarAba) {
      toast({ title: 'Sem alçada para gravar na aba Segurança', variant: 'destructive' })
      return
    }
    if (!obraId || !atividade.trim()) {
      toast({ title: 'Obra e atividade são obrigatórias', variant: 'destructive' })
      return
    }
    const riscosAtivos = riscos.filter((r) => r.resposta === 'S' && r.controle.trim())
    if (!riscosAtivos.length) {
      toast({
        title: 'Nenhum risco com controle',
        description: 'Marque os riscos existentes e descreva o controle de cada um.',
        variant: 'destructive',
      })
      return
    }
    try {
      await criarApr({
        obra: obraId,
        modelo: modeloEscolhido || undefined,
        tipo,
        descricao_atividade: atividade.trim(),
        ambiente: ambiente.trim(),
        setor_frente: setor.trim(),
        solicitante: solicitante.trim(),
        coordenacao: coordenacao.trim(),
        data_hora_inicio: dataHoraInicio,
        etapas: JSON.stringify(etapas.filter((e) => e.etapa.trim())),
        riscos_check: JSON.stringify(riscosAtivos),
        epis_requeridos: JSON.stringify(epis),
        epcs_requeridos: JSON.stringify(epcs),
        autorizados: JSON.stringify(
          participantes
            .split('\n')
            .map((n) => n.trim())
            .filter(Boolean)
            .map((nome) => ({ nome, funcao: '' })),
        ),
        valida_ate: validaAte,
        status: 'Pendente',
        criado_por: usuario?.name || usuario?.email || '',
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

  /** Validade sugerida na aprovação: padrão dos parâmetros normativos. */
  function setValidadeApreDefault() {
    setValidadeAprov(dataPadrao(validadeDias))
  }

  async function confirmarAprovacao() {
    if (!aprAprovar) return
    if (!aprovSeg.trim() || !aprovLider.trim() || !validadeAprov) {
      toast({
        title: 'Aprovação incompleta',
        description: 'Informe os dois aprovadores e a validade.',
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
        <Button
          className="bg-sky-700 hover:bg-sky-600"
          onClick={abrirModalModelo}
          disabled={!podeSalvarAba}
          title={podeSalvarAba ? undefined : 'Sem alçada para gravar na aba Segurança'}
        >
          Novo modelo de APR
        </Button>
        <Button
          className="bg-emerald-700 hover:bg-emerald-600"
          onClick={() => abrirNovaApr(modelos.find((m) => m.id === modeloEscolhido))}
          disabled={!podeSalvarAba}
          title={podeSalvarAba ? undefined : 'Sem alçada para gravar na aba Segurança'}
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
                    <span className="font-medium text-slate-100">{a.descricao_atividade}</span>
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
                      {a.ambiente ? ` · ${a.ambiente}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs text-slate-400">
                    <span>{et.length} etapa(s)</span>
                    <span>·</span>
                    <span>{rc.filter((r) => r.resposta === 'S').length} risco(s) com controle</span>
                    {a.aprovado_por_seg && <span>· Seg: {a.aprovado_por_seg}</span>}
                    {a.aprovado_por_lider && <span>· Líder: {a.aprovado_por_lider}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {podeAprovar && a.status !== 'Aprovada' && a.status !== 'Cancelada' && (
                      <Button
                        size="sm"
                        className="bg-sky-700 hover:bg-sky-600"
                        onClick={() => {
                          setAprAprovar(a)
                          setAprovSeg('')
                          setAprovLider('')
                          setValidadeApreDefault()
                        }}
                      >
                        Aprovar
                      </Button>
                    )}
                    {!podeAprovar && a.status === 'Pendente' && (
                      <span className="self-center text-xs text-slate-500">
                        Aprovação restrita à Diretoria
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-600"
                      onClick={() => setAprImprimir(a)}
                    >
                      Imprimir
                    </Button>
                    {a.status !== 'Cancelada' && podeEditarRegistro(a.criado_por) && (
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
                    value={et.etapa}
                    onChange={(e) =>
                      setEtapasModelo((ats) =>
                        ats.map((x, j) => (j === i ? { ...x, etapa: e.target.value } : x)),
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
                <RotuloSst htmlFor="apr-tipo">Tipo *</RotuloSst>
                <Select value={tipo} onValueChange={(v) => setTipo(v as Apr['tipo'])}>
                  <SelectTrigger id="apr-tipo" className={inputSst}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Planejada">Planejada</SelectItem>
                    <SelectItem value="Emergencial">Emergencial</SelectItem>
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
                <RotuloSst htmlFor="apr-amb">Ambiente</RotuloSst>
                <Input
                  id="apr-amb"
                  className={inputSst}
                  value={ambiente}
                  onChange={(e) => setAmbiente(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-setor">Setor / Frente</RotuloSst>
                <Input
                  id="apr-setor"
                  className={inputSst}
                  value={setor}
                  onChange={(e) => setSetor(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-inicio">Data/hora de início</RotuloSst>
                <Input
                  id="apr-inicio"
                  type="datetime-local"
                  className={inputSst}
                  value={dataHoraInicio}
                  onChange={(e) => setDataHoraInicio(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-solic">Solicitante</RotuloSst>
                <Input
                  id="apr-solic"
                  className={inputSst}
                  value={solicitante}
                  onChange={(e) => setSolicitante(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="apr-coord">Coordenação</RotuloSst>
                <Input
                  id="apr-coord"
                  className={inputSst}
                  value={coordenacao}
                  onChange={(e) => setCoordenacao(e.target.value)}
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
                {validadeAviso && (
                  <p className="mt-1 text-xs text-amber-300">
                    Validade padrão de {validadeDias} dias — validar com responsável técnico de SST
                    (sem parâmetro normativo cadastrado).
                  </p>
                )}
              </div>
            </div>

            {/* riscos S/N */}
            <div>
              <RotuloSst>Checklist de riscos (S/N) com controle</RotuloSst>
              <div className="space-y-1 rounded-lg border border-slate-700 p-2">
                {riscos.map((r, i) => (
                  <div key={r.pergunta} className="flex items-center gap-2">
                    <Checkbox
                      id={`risco-${i}`}
                      checked={r.resposta === 'S'}
                      onCheckedChange={(v) =>
                        setRiscos((rs) =>
                          rs.map((x, j) => (j === i ? { ...x, resposta: v ? 'S' : 'N' } : x)),
                        )
                      }
                    />
                    <Label htmlFor={`risco-${i}`} className="w-48 text-sm text-slate-200">
                      {r.pergunta}
                    </Label>
                    {r.resposta === 'S' && (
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
                      value={et.etapa}
                      onChange={(e) =>
                        setEtapas((es) =>
                          es.map((x, j) => (j === i ? { ...x, etapa: e.target.value } : x)),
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

            {/* participantes (autorizados) */}
            <div>
              <RotuloSst htmlFor="apr-part">Participantes / autorizados (nomes)</RotuloSst>
              <Textarea
                id="apr-part"
                className={inputSst}
                rows={3}
                placeholder="Um por linha"
                value={participantes}
                onChange={(e) => setParticipantes(e.target.value)}
              />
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
              <p className="mt-1 text-xs text-slate-400">
                Sugerida pelos parâmetros normativos — ajuste se necessário.
              </p>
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
        {/* Na impressão o modal some e só a folha clara da APR (TextoApr) vai
            para a página — o texto escuro sobre fundo branco vem do CSS
            @media print dentro de ImpressaoApr.tsx. Na tela, o tema escuro
            do diálogo é mantido. */}
        <DialogContent className="max-w-3xl border-slate-700 bg-slate-950">
          <DialogHeader>
            <DialogTitle>Imprimir APR {aprImprimir?.codigo}</DialogTitle>
            <DialogDescription>
              FOR-SST-04 rev.00 — sai em folha branca, texto escuro
            </DialogDescription>
          </DialogHeader>
          {aprImprimir && (
            <TextoApr apr={aprImprimir} nomeObra={nomeObra(aprImprimir.obra)} preview />
          )}
          {aprImprimir && (
            <div className="print:hidden">
              <AssinaturaRisco
                colecao="sst_apr"
                fichaId={aprImprimir.id}
                papel="Responsável técnico"
                assinatura={aprImprimir.assinatura_risco || ''}
                podeAssinar={podeEditarRegistro(aprImprimir.criado_por)}
                avisoSemAlcada="Sem alçada de edição nesta APR: você pode consultar a assinatura, mas não assinar."
                aoAssinar={(dataUrl) => {
                  const nova = { ...aprImprimir, assinatura_risco: dataUrl }
                  setAprImprimir(nova)
                  setAprs((xs) => xs.map((x) => (x.id === nova.id ? nova : x)))
                }}
              />
            </div>
          )}
          <DialogFooter>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => window.print()}>
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Folha de impressão — fora do dialog para não sofrer corte de
          overflow/max-width: na tela fica oculta e, no @media print, o CSS de
          ImpressaoApr esconde tudo e imprime só ela em fundo branco. */}
      {aprImprimir && (
        <div id="folha-apr" className="hidden print:block">
          <TextoApr apr={aprImprimir} nomeObra={nomeObra(aprImprimir.obra)} />
        </div>
      )}
    </div>
  )
}
