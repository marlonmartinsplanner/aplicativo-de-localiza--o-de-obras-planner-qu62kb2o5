// Aba FVS — módulo 2.4: inspeção digital aberta a partir de contrato + serviço
// + local (obra, frente/trecho). Checklist puxado do catálogo; item crítico
// não conforme reprova a FVS. Layout responsivo para uso no canteiro.
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  BadgeStatus,
  Campo,
  TabelaResponsiva,
  type Coluna,
} from '@/components/terceirizados/uiComum'
import {
  listarContratos,
  listarItensContrato,
  listarFvs,
  listarItensFvs,
  criarFvs,
  criarItemFvs,
  removerFvs,
  listarItensFvsPadrao,
} from '@/services/terceirizados'
import type { Contrato, Fvs, ItemFvsPadrao } from '@/types/terceirizados'
import { baixarCSV, dataBR, hojeISO } from '@/utils/terceirizados'

interface LinhaCheck {
  codigo: string
  requisito: string
  metodo: string
  critico: boolean
  valor_padrao: string
  tolerancia: string
  referencia_tecnica: string
  resultado: 'Conforme' | 'Não conforme' | 'N.A.'
  valor_medido: string
  observacao: string
}

export function AbaFvs() {
  const { toast } = useToast()
  const [contratos, setContratos] = useState<Contrato[]>([])
  const [fvsLista, setFvsLista] = useState<Fvs[]>([])
  const [busca, setBusca] = useState('')

  const [formAberto, setFormAberto] = useState(false)
  const [contratoId, setContratoId] = useState('')
  const [servicoId, setServicoId] = useState('')
  const [local, setLocal] = useState('')
  const [data, setData] = useState(hojeISO())
  const [inspetor, setInspetor] = useState('')
  const [qtdInspecionada, setQtdInspecionada] = useState('')
  const [checklist, setChecklist] = useState<LinhaCheck[]>([])
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [detalheAberto, setDetalheAberto] = useState<Fvs | null>(null)
  const [itensDetalhe, setItensDetalhe] = useState<
    {
      requisito: string
      resultado: string
      valor_medido: string
      observacao: string
      critico: boolean
    }[]
  >([])

  async function carregar() {
    try {
      const [cs, fs] = await Promise.all([listarContratos(), listarFvs()])
      setContratos(cs)
      setFvsLista(fs)
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar FVS', variant: 'destructive' })
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // serviços distintos presentes nos itens do contrato selecionado
  const [servicosContrato, setServicosContrato] = useState<
    { id: string; codigo: string; descricao: string }[]
  >([])
  useEffect(() => {
    if (!contratoId) {
      setServicosContrato([])
      return
    }
    listarItensContrato(contratoId)
      .then((itens) => {
        const unicos = new Map<string, { id: string; codigo: string; descricao: string }>()
        for (const i of itens) {
          const sid = typeof i.servico === 'string' ? i.servico : i.servico
          if (sid && !unicos.has(sid)) {
            unicos.set(sid, { id: sid, codigo: i.codigo_servico || '', descricao: i.descricao })
          }
        }
        setServicosContrato([...unicos.values()])
      })
      .catch(console.error)
  }, [contratoId])

  async function selecionarServico(sid: string) {
    setServicoId(sid)
    try {
      const padroes = await listarItensFvsPadrao(sid)
      setChecklist(
        padroes.map((p: ItemFvsPadrao) => ({
          codigo: p.codigo,
          requisito: p.requisito,
          metodo: p.metodo,
          critico: !!p.critico,
          valor_padrao: p.valor_padrao || '',
          tolerancia: p.tolerancia || '',
          referencia_tecnica: p.referencia_tecnica || '',
          resultado: 'Conforme',
          valor_medido: '',
          observacao: '',
        })),
      )
    } catch (err) {
      console.error(err)
      setChecklist([])
      toast({ title: 'Serviço sem FVS padrão cadastrada.', variant: 'destructive' })
    }
  }

  const resultadoCalculado = useMemo(() => {
    if (checklist.length === 0) return ''
    const temCriticoNC = checklist.some((i) => i.critico && i.resultado === 'Não conforme')
    if (temCriticoNC) return 'Reprovada'
    const temNC = checklist.some((i) => i.resultado === 'Não conforme')
    if (temNC) return 'Aprovada com ressalva'
    return 'Aprovada'
  }, [checklist])

  function atualizarItem(idx: number, patch: Partial<LinhaCheck>) {
    setChecklist((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)))
  }

  function abrirNovo() {
    setContratoId('')
    setServicoId('')
    setLocal('')
    setData(hojeISO())
    setInspetor('')
    setQtdInspecionada('')
    setChecklist([])
    setObservacao('')
    setFormAberto(true)
  }

  async function salvar() {
    if (!contratoId || !servicoId || !qtdInspecionada) {
      toast({
        title: 'Preencha contrato, serviço e quantidade inspecionada.',
        variant: 'destructive',
      })
      return
    }
    if (!resultadoCalculado) {
      toast({
        title: 'Checklist vazio — cadastre a FVS padrão do serviço no Catálogo.',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      const qtdIns = parseFloat(qtdInspecionada.replace(',', '.')) || 0
      // quantidade aprovada = inspecionada menos o que foi reprovado (N.C.)
      const qtdAprovada = resultadoCalculado === 'Reprovada' ? 0 : qtdIns
      const fvs = await criarFvs({
        contrato: contratoId,
        servico: servicoId,
        local,
        data: data ? new Date(data + 'T12:00:00').toISOString() : '',
        inspetor,
        resultado: resultadoCalculado as Fvs['resultado'],
        qtd_inspecionada: qtdIns,
        qtd_aprovada: qtdAprovada,
        observacao,
      })
      for (const item of checklist) {
        await criarItemFvs({
          fvs: fvs.id,
          codigo: item.codigo,
          requisito: item.requisito,
          metodo: item.metodo,
          critico: item.critico,
          resultado: item.resultado,
          valor_medido: item.valor_medido,
          observacao: item.observacao,
        })
      }
      toast({
        title: `FVS registrada: ${resultadoCalculado}.`,
        description:
          resultadoCalculado === 'Reprovada'
            ? 'Há item crítico não conforme — quantidade aprovada = 0 (medição bloqueada para este serviço). RNC completo na Fase 2.'
            : 'Quantidade aprovada disponível para medição.',
      })
      setFormAberto(false)
      await carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar FVS.', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(f: Fvs) {
    if (!window.confirm('Excluir esta FVS?')) return
    try {
      await removerFvs(f.id)
      toast({ title: 'FVS excluída.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao excluir FVS.', variant: 'destructive' })
    }
  }

  async function abrirDetalhe(f: Fvs) {
    setDetalheAberto(f)
    try {
      const itens = await listarItensFvs(f.id)
      setItensDetalhe(
        itens.map((i) => ({
          requisito: i.requisito,
          resultado: i.resultado || 'N.A.',
          valor_medido: i.valor_medido || '',
          observacao: i.observacao || '',
          critico: !!i.critico,
        })),
      )
    } catch (err) {
      console.error(err)
      setItensDetalhe([])
    }
  }

  function exportarCSV() {
    baixarCSV(
      'fvs.csv',
      fvsLista.map((f) => ({
        Data: dataBR(f.data),
        Contrato: f.expand?.contrato?.numero || '',
        Servico: f.expand?.servico?.descricao || '',
        Local: f.local || '',
        Inspetor: f.inspetor || '',
        Resultado: f.resultado,
        'Servicos inspecionados': f.qtd_inspecionada || 0,
        'Qtd aprovada': f.qtd_aprovada || 0,
        Observacao: f.observacao || '',
      })),
    )
  }

  const colunas: Coluna<Fvs>[] = [
    {
      chave: 'data',
      titulo: 'Data',
      render: (f) => <span className="text-slate-900">{dataBR(f.data)}</span>,
    },
    {
      chave: 'contrato',
      titulo: 'Contrato',
      render: (f) => <span className="font-mono text-xs">{f.expand?.contrato?.numero || '—'}</span>,
    },
    {
      chave: 'servico',
      titulo: 'Serviço',
      render: (f) => <span className="text-slate-900">{f.expand?.servico?.descricao || '—'}</span>,
    },
    {
      chave: 'local',
      titulo: 'Local',
      render: (f) => <span className="text-xs">{f.local || '—'}</span>,
    },
    {
      chave: 'qtds',
      titulo: 'Serviços inspecionados / aprovados',
      render: (f) => (
        <span className="text-xs">
          {(f.qtd_inspecionada || 0).toLocaleString('pt-BR')} /{' '}
          <strong>{(f.qtd_aprovada || 0).toLocaleString('pt-BR')}</strong>
        </span>
      ),
    },
    {
      chave: 'resultado',
      titulo: 'Resultado',
      render: (f) => <BadgeStatus status={f.resultado} />,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar por contrato, serviço ou local…"
          className="max-w-md bg-white"
          aria-label="Buscar FVS"
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportarCSV} className="bg-white">
            Exportar CSV
          </Button>
          <Button onClick={abrirNovo} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
            Nova FVS
          </Button>
        </div>
      </div>

      <TabelaResponsiva
        colunas={colunas}
        linhas={fvsLista}
        vazio="Nenhuma inspeção registrada — abra a FVS antes de medir."
        acoes={(f) => (
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => abrirDetalhe(f)}
              className="bg-white"
            >
              Ver
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => excluir(f)}
              className="bg-white text-red-700 hover:bg-red-50"
            >
              Excluir
            </Button>
          </div>
        )}
      />

      {/* Nova FVS */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova inspeção FVS</DialogTitle>
            <DialogDescription>
              REGRA-MESTRA: nenhum serviço é medido e pago sem inspeção aprovada. Item crítico não
              conforme reprova a FVS.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo label="Contrato">
              <Select
                value={contratoId}
                onValueChange={(v) => {
                  setContratoId(v)
                  setServicoId('')
                  setChecklist([])
                }}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {contratos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.numero} — {c.expand?.obra?.nome || ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Serviço">
              <Select value={servicoId} onValueChange={selecionarServico} disabled={!contratoId}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder={contratoId ? 'Selecione' : 'Escolha o contrato'} />
                </SelectTrigger>
                <SelectContent>
                  {servicosContrato.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.codigo} — {s.descricao}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Local (frente/trecho)" className="sm:col-span-2">
              <Input
                value={local}
                onChange={(ev) => setLocal(ev.target.value)}
                placeholder="Ex.: Rua das Acácias, trecho 2"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Data da inspeção">
              <Input
                type="date"
                value={data}
                onChange={(ev) => setData(ev.target.value)}
                className="bg-white"
              />
            </Campo>
            <Campo label="Inspetor">
              <Input
                value={inspetor}
                onChange={(ev) => setInspetor(ev.target.value)}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Serviços Inspecionados">
              <Input
                value={qtdInspecionada}
                onChange={(ev) => setQtdInspecionada(ev.target.value)}
                inputMode="decimal"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <div className="flex items-end pb-1">
              {resultadoCalculado && (
                <BadgeStatus status={resultadoCalculado} className="text-sm" />
              )}
            </div>
          </div>

          {/* Checklist do serviço (puxado do catálogo) */}
          {checklist.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-900">Checklist de verificação</p>
              {checklist.map((i, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border p-2 ${i.critico ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50'}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">
                      <span className="font-mono text-xs">{i.codigo}</span> · {i.requisito}
                      {i.critico && (
                        <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-800 border border-red-300">
                          Crítico
                        </span>
                      )}
                    </p>
                    <Select
                      value={i.resultado}
                      onValueChange={(v) =>
                        atualizarItem(idx, { resultado: v as LinhaCheck['resultado'] })
                      }
                    >
                      <SelectTrigger className="h-8 w-40 bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Conforme">Conforme</SelectItem>
                        <SelectItem value="Não conforme">Não conforme</SelectItem>
                        <SelectItem value="N.A.">N.A.</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <Input
                      value={i.valor_medido}
                      onChange={(ev) => atualizarItem(idx, { valor_medido: ev.target.value })}
                      placeholder={`Valor medido (padrão: ${i.valor_padrao || '—'})`}
                      autoComplete="off"
                      className="h-8 bg-white text-sm"
                    />
                    <Input
                      value={i.observacao}
                      onChange={(ev) => atualizarItem(idx, { observacao: ev.target.value })}
                      placeholder="Observação"
                      autoComplete="off"
                      className="h-8 bg-white text-sm"
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Método: {i.metodo} · Tolerância: {i.tolerancia || '—'}
                    {i.referencia_tecnica ? ` · ${i.referencia_tecnica}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
          {contratoId && servicoId && checklist.length === 0 && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Este serviço não tem itens de FVS padrão — cadastre-os no Catálogo (aba Catálogo → FVS
              padrão).
            </p>
          )}

          <Campo label="Observação geral">
            <Textarea
              value={observacao}
              onChange={(ev) => setObservacao(ev.target.value)}
              rows={2}
              className="bg-white"
            />
          </Campo>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={salvando}
              className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
            >
              {salvando ? 'Salvando…' : 'Registrar FVS'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalhe da FVS */}
      <Dialog open={!!detalheAberto} onOpenChange={(aberto) => !aberto && setDetalheAberto(null)}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              FVS — {detalheAberto?.expand?.servico?.descricao || ''}{' '}
              <BadgeStatus status={detalheAberto?.resultado || ''} />
            </DialogTitle>
            <DialogDescription>
              {detalheAberto?.expand?.contrato?.numero} · {detalheAberto?.local || '—'} ·{' '}
              {dataBR(detalheAberto?.data)} · Inspetor: {detalheAberto?.inspetor || '—'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            {itensDetalhe.map((i, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <div>
                  <p className="text-slate-900">
                    {i.requisito}
                    {i.critico ? ' (crítico)' : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    Medido: {i.valor_medido || '—'}
                    {i.observacao ? ` · ${i.observacao}` : ''}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold ${i.resultado === 'Conforme' ? 'text-emerald-700' : i.resultado === 'Não conforme' ? 'text-red-700' : 'text-slate-500'}`}
                >
                  {i.resultado}
                </span>
              </div>
            ))}
            <div className="flex justify-between px-3 pt-2 text-sm">
              <span className="text-slate-700">
                Serviços inspecionados:{' '}
                {(detalheAberto?.qtd_inspecionada || 0).toLocaleString('pt-BR')}
              </span>
              <span className="font-semibold text-slate-900">
                Aprovada: {(detalheAberto?.qtd_aprovada || 0).toLocaleString('pt-BR')}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
