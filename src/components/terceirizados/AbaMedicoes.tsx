// Aba Medições — módulo 2.7 (Fase 1) + alertas do módulo 2.8.
// REGRA-MESTRA: nenhum serviço é medido e pago sem inspeção (FVS) aprovada.
// Bloqueios: medido > aprovado em FVS; empreiteiro Bloqueado ou documento
// vencido; acumulado acima da quantidade contratada.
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import {
  BadgeStatus,
  Campo,
  TabelaResponsiva,
  type Coluna,
} from '@/components/terceirizados/uiComum'
import {
  listarContratos,
  listarItensContrato,
  listarEmpreiteiros,
  listarDocumentos,
  listarFvs,
  listarMedicoesTerc,
  listarItensMedicaoTerc,
  criarMedicaoTerc,
  criarItemMedicaoTerc,
  atualizarMedicaoTerc,
  removerMedicaoTerc,
  listarServicos,
} from '@/services/terceirizados'
import type {
  Contrato,
  Fvs,
  MedicaoTerceirizados,
  Empreiteiro,
  DocumentoEmpreiteiro,
  ServicoCatalogo,
} from '@/types/terceirizados'
import { statusEfetivo } from '@/utils/regrasTerceirizados'
import { baixarCSV, dataBR, hojeISO, moeda } from '@/utils/terceirizados'

interface LinhaMed {
  itemContratoId: string
  codigo: string
  descricao: string
  unidade: string
  qtdContratada: number
  precoUnit: number
  acumuladoAnterior: number
  qtdAprovadaFvs: number
  qtdMedida: string
  servicoId: string
}

const STATUS_FLUXO = ['Rascunho', 'Aguardando aprovação', 'Aprovada', 'Pago'] as const

export function AbaMedicoes() {
  const { toast } = useToast()
  const [contratos, setContratos] = useState<Contrato[]>([])
  const [empMap, setEmpMap] = useState<Record<string, Empreiteiro>>({})
  const [docsMap, setDocsMap] = useState<Record<string, DocumentoEmpreiteiro[]>>({})
  const [medicoes, setMedicoes] = useState<MedicaoTerceirizados[]>([])
  const [fvsLista, setFvsLista] = useState<Fvs[]>([])
  const [busca, setBusca] = useState('')

  const [formAberto, setFormAberto] = useState(false)
  const [contratoId, setContratoId] = useState('')
  const [periodo, setPeriodo] = useState('')
  const [dataMedicao, setDataMedicao] = useState(hojeISO())
  const [dataVencimento, setDataVencimento] = useState('')
  const [linhas, setLinhas] = useState<LinhaMed[]>([])
  const [servicos, setServicos] = useState<ServicoCatalogo[]>([])
  const [servicoFiltro, setServicoFiltro] = useState('todos')
  const [salvando, setSalvando] = useState(false)

  const [detalhe, setDetalhe] = useState<MedicaoTerceirizados | null>(null)
  const [itensDetalhe, setItensDetalhe] = useState<
    { descricao: string; qtd_medida: number; unidade: string; preco_unitario: number }[]
  >([])

  async function carregar() {
    try {
      const [cs, ms, fs, es] = await Promise.all([
        listarContratos(),
        listarMedicoesTerc(),
        listarFvs(),
        listarEmpreiteiros(),
      ])
      setContratos(cs)
      setMedicoes(ms)
      setFvsLista(fs)
      setServicos(await listarServicos())
      const em: Record<string, Empreiteiro> = {}
      const dm: Record<string, DocumentoEmpreiteiro[]> = {}
      for (const e of es) {
        em[e.id] = e
        dm[e.id] = await listarDocumentos(e.id)
      }
      setEmpMap(em)
      setDocsMap(dm)
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar medições', variant: 'destructive' })
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return medicoes
    return medicoes.filter(
      (m) =>
        m.numero.toLowerCase().includes(q) ||
        (m.expand?.contrato?.numero || '').toLowerCase().includes(q) ||
        (m.expand?.empreiteiro?.nome_razao || '').toLowerCase().includes(q),
    )
  }, [medicoes, busca])

  const nomeEmpreiteiro = (id: string) => empMap[id]?.nome_razao || ''

  async function trocarContrato(id: string) {
    setContratoId(id)
    setLinhas([])
    if (!id) return
    try {
      const [itens, todasFvs, anteriores] = await Promise.all([
        listarItensContrato(id),
        listarFvs(`contrato = "${id}"`),
        listarMedicoesTerc(`contrato = "${id}"`),
      ])
      const acumulado: Record<string, number> = {}
      for (const med of anteriores) {
        if (med.status === 'Pago' || med.status === 'Aprovada') {
          const itensMed = await listarItensMedicaoTerc(med.id)
          for (const im of itensMed) {
            const chave = im.item_contrato
            if (chave) acumulado[chave] = (acumulado[chave] || 0) + (im.qtd_medida || 0)
          }
        }
      }
      setLinhas(
        itens.map((ic) => {
          const sid = ic.servico
          const fvsDoServico = todasFvs.filter(
            (f) => f.resultado !== 'Reprovada' && f.servico === sid,
          )
          return {
            itemContratoId: ic.id,
            codigo: ic.codigo_servico || '',
            descricao: ic.descricao,
            unidade: ic.unidade,
            servicoId: sid || '',
            qtdContratada: ic.quantidade || 0,
            precoUnit: ic.preco_unitario || 0,
            acumuladoAnterior: acumulado[ic.id] || 0,
            qtdAprovadaFvs: fvsDoServico.reduce((acc, f) => acc + (f.qtd_aprovada || 0), 0),
            qtdMedida: '',
          }
        }),
      )
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar planilha do contrato.', variant: 'destructive' })
    }
  }

  const bloqueios = useMemo(() => {
    if (!contratoId) return []
    const lista: string[] = []
    const contrato = contratos.find((c) => c.id === contratoId)
    const empId = contrato?.empreiteiro || ''
    const emp = empMap[empId]
    const docs = docsMap[empId] || []
    if (emp && statusEfetivo(emp, docs) === 'Bloqueado') {
      lista.push(
        'Empreiteiro BLOQUEADO — regularize a documentação (documento vencido ou status manual) antes de medir.',
      )
    }
    for (const l of linhas) {
      const qtd = parseFloat(l.qtdMedida.replace(',', '.')) || 0
      if (qtd <= 0) continue
      const disponivelFvs = l.qtdAprovadaFvs - l.acumuladoAnterior
      if (l.qtdAprovadaFvs <= 0) {
        lista.push(
          `Sem FVS aprovada para ${l.descricao} — REGRA-MESTRA: nenhum serviço é medido sem inspeção aprovada.`,
        )
      } else if (qtd > disponivelFvs) {
        lista.push(
          `${l.descricao}: medido (${qtd.toLocaleString('pt-BR')}) maior que aprovado em FVS (${disponivelFvs.toLocaleString('pt-BR')}).`,
        )
      }
      if (l.acumuladoAnterior + qtd > l.qtdContratada) {
        lista.push(
          `${l.descricao}: acumulado excederia a quantidade contratada (${l.qtdContratada.toLocaleString('pt-BR')} ${l.unidade}).`,
        )
      }
    }
    return lista
  }, [contratoId, linhas, contratos, empMap, docsMap])

  const totais = useMemo(() => {
    let bruto = 0
    for (const l of linhas) {
      const qtd = parseFloat(l.qtdMedida.replace(',', '.')) || 0
      bruto += qtd * l.precoUnit
    }
    const contrato = contratos.find((c) => c.id === contratoId)
    const retencao = bruto * ((contrato?.retencao_tecnica || 0) / 100)
    return { bruto, retencao, liquido: bruto - retencao }
  }, [linhas, contratos, contratoId])

  function abrirNovo() {
    setContratoId('')
    setPeriodo('')
    setDataMedicao(hojeISO())
    setDataVencimento('')
    setLinhas([])
    setServicoFiltro('todos')
    setFormAberto(true)
  }

  async function salvar() {
    if (!contratoId) {
      toast({ title: 'Selecione o contrato.', variant: 'destructive' })
      return
    }
    if (bloqueios.length > 0) {
      toast({ title: 'Medição BLOQUEADA', description: bloqueios[0], variant: 'destructive' })
      return
    }
    const comQtd = linhas.filter((l) => (parseFloat(l.qtdMedida.replace(',', '.')) || 0) > 0)
    if (comQtd.length === 0) {
      toast({ title: 'Informe a quantidade medida de ao menos um item.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const contrato = contratos.find((c) => c.id === contratoId)
      const seq = medicoes.filter((m) => m.contrato === contratoId).length + 1
      const numero = `MED-${contrato?.numero || contratoId.slice(0, 4)}-${String(seq).padStart(2, '0')}`
      const med = await criarMedicaoTerc({
        numero,
        contrato: contratoId,
        obra: contrato?.obra || '',
        empreiteiro: contrato?.empreiteiro || '',
        periodo: periodo || '',
        data: dataMedicao ? new Date(dataMedicao + 'T12:00:00').toISOString() : '',
        vencimento: dataVencimento ? new Date(dataVencimento + 'T12:00:00').toISOString() : '',
        status: 'Rascunho',
        retencao_tecnica: totais.retencao,
        valor_total: totais.bruto,
        observacao: '',
        aprovada_por: '',
      })
      for (const l of comQtd) {
        await criarItemMedicaoTerc({
          medicao: med.id,
          item_contrato: l.itemContratoId,
          qtd_medida: parseFloat(l.qtdMedida.replace(',', '.')) || 0,
          preco_unitario: l.precoUnit,
        })
      }
      toast({
        title: `Medição ${numero} salva como rascunho.`,
        description: `Líquido: ${moeda(totais.liquido)}`,
      })
      setFormAberto(false)
      await carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar medição.', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function avancarStatus(m: MedicaoTerceirizados) {
    const idx = STATUS_FLUXO.indexOf(m.status as (typeof STATUS_FLUXO)[number])
    if (idx < 0 || idx === STATUS_FLUXO.length - 1) return
    try {
      await atualizarMedicaoTerc(m.id, { status: STATUS_FLUXO[idx + 1] })
      toast({ title: `Medição ${m.numero}: ${STATUS_FLUXO[idx + 1]}.` })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao atualizar status.', variant: 'destructive' })
    }
  }

  async function excluir(m: MedicaoTerceirizados) {
    if (!window.confirm(`Excluir medição ${m.numero}?`)) return
    try {
      await removerMedicaoTerc(m.id)
      toast({ title: 'Medição excluída.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao excluir.', variant: 'destructive' })
    }
  }

  async function abrirDetalhe(m: MedicaoTerceirizados) {
    setDetalhe(m)
    try {
      const itens = await listarItensMedicaoTerc(m.id)
      setItensDetalhe(
        itens.map((im) => ({
          descricao: im.expand?.item_contrato?.descricao || '',
          qtd_medida: im.qtd_medida,
          unidade: im.expand?.item_contrato?.unidade || '',
          preco_unitario: im.preco_unitario,
        })),
      )
    } catch (err) {
      console.error(err)
      setItensDetalhe([])
    }
  }

  function exportarCSV() {
    baixarCSV(
      'medicoes-terceirizados.csv',
      listaFiltrada.map((m) => ({
        Numero: m.numero,
        Contrato: m.expand?.contrato?.numero || '',
        Empreiteiro: nomeEmpreiteiro(m.empreiteiro),
        Periodo: m.periodo,
        'Valor bruto (R$)': m.valor_total || 0,
        'Retencao tecnica (R$)': m.retencao_tecnica || 0,
        'Valor liquido (R$)': (m.valor_total || 0) - (m.retencao_tecnica || 0),
        Status: m.status,
      })),
    )
  }

  const colunas: Coluna<MedicaoTerceirizados>[] = [
    {
      chave: 'numero',
      titulo: 'Nº',
      render: (m) => <span className="font-mono text-xs font-medium">{m.numero}</span>,
    },
    {
      chave: 'contrato',
      titulo: 'Contrato',
      render: (m) => <span className="text-xs">{m.expand?.contrato?.numero || '—'}</span>,
    },
    {
      chave: 'empreiteiro',
      titulo: 'Empreiteiro',
      render: (m) => <span>{nomeEmpreiteiro(m.empreiteiro)}</span>,
    },
    {
      chave: 'periodo',
      titulo: 'Período',
      render: (m) => <span className="text-xs">{m.periodo || '—'}</span>,
    },
    {
      chave: 'bruto',
      titulo: 'Bruto',
      render: (m) => <span className="font-medium">{moeda(m.valor_total || 0)}</span>,
    },
    {
      chave: 'retencao',
      titulo: 'Retenção',
      render: (m) => <span className="text-xs">{moeda(m.retencao_tecnica || 0)}</span>,
    },
    {
      chave: 'liquido',
      titulo: 'Líquido',
      render: (m) => (
        <span className="font-semibold">
          {moeda((m.valor_total || 0) - (m.retencao_tecnica || 0))}
        </span>
      ),
    },
    { chave: 'status', titulo: 'Status', render: (m) => <BadgeStatus status={m.status} /> },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar por número, contrato ou empreiteiro…"
          className="max-w-md bg-white"
          aria-label="Buscar medições"
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportarCSV} className="bg-white">
            Exportar CSV
          </Button>
          <Button onClick={abrirNovo} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
            Nova medição
          </Button>
        </div>
      </div>

      <TabelaResponsiva
        colunas={colunas}
        linhas={listaFiltrada}
        vazio="Nenhuma medição registrada."
        acoes={(m) => (
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => abrirDetalhe(m)}
              className="bg-white"
            >
              Ver
            </Button>
            {m.status !== 'Pago' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => avancarStatus(m)}
                className="bg-white"
              >
                Avançar
              </Button>
            )}
            {m.status === 'Rascunho' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => excluir(m)}
                className="bg-white text-red-700 hover:bg-red-50"
              >
                Excluir
              </Button>
            )}
          </div>
        )}
      />

      {/* Nova medição */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova medição de serviço terceirizado</DialogTitle>
            <DialogDescription>
              REGRA-MESTRA: nenhum serviço é medido e pago sem FVS aprovada. Preço unitário travado
              no contratado.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo label="Contrato" className="sm:col-span-2">
              <Select value={contratoId} onValueChange={trocarContrato}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Selecione o contrato" />
                </SelectTrigger>
                <SelectContent>
                  {contratos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.numero} — {c.expand?.obra?.nome || ''} · {nomeEmpreiteiro(c.empreiteiro)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Período (ex.: Fevereiro/2026)">
              <Input
                value={periodo}
                onChange={(ev) => setPeriodo(ev.target.value)}
                placeholder="Fevereiro/2026"
                className="bg-white"
              />
            </Campo>
            <div className="grid grid-cols-2 gap-2">
              <Campo label="Data da medição">
                <Input
                  type="date"
                  value={dataMedicao}
                  onChange={(ev) => setDataMedicao(ev.target.value)}
                  className="bg-white"
                />
              </Campo>
              <Campo label="Vencimento">
                <Input
                  type="date"
                  value={dataVencimento}
                  onChange={(ev) => setDataVencimento(ev.target.value)}
                  className="bg-white"
                />
              </Campo>
            </div>
          </div>

          {bloqueios.length > 0 && (
            <div
              className="space-y-1 rounded-lg border-2 border-red-400 bg-red-50 p-3"
              role="alert"
            >
              <p className="text-sm font-bold text-red-800">⛔ Medição bloqueada</p>
              {bloqueios.map((b, i) => (
                <p key={i} className="text-sm text-red-800">
                  {b}
                </p>
              ))}
            </div>
          )}

          {linhas.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-sm font-semibold">Itens da planilha contratual</p>
                <div className="w-full sm:w-72">
                  <label htmlFor="filtro-servico-medicao" className="text-xs text-slate-600">
                    Selecionar serviço do catálogo
                  </label>
                  <Select value={servicoFiltro} onValueChange={setServicoFiltro}>
                    <SelectTrigger id="filtro-servico-medicao" className="h-8 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os serviços</SelectItem>
                      {servicos.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.codigo} — {s.descricao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {linhas
                .filter((l) => servicoFiltro === 'todos' || l.servicoId === servicoFiltro)
                .map((l) => {
                  const idx = linhas.indexOf(l)
                  const qtd = parseFloat(l.qtdMedida.replace(',', '.')) || 0
                  const disponivel = l.qtdAprovadaFvs - l.acumuladoAnterior
                  const semFvs = l.qtdAprovadaFvs <= 0
                  const excedeFvs = qtd > disponivel
                  const excedeContrato = l.acumuladoAnterior + qtd > l.qtdContratada
                  return (
                    <div
                      key={l.itemContratoId}
                      className={`rounded-lg border p-2 ${excedeFvs || semFvs ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-slate-50'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium">
                          <span className="font-mono text-xs">{l.codigo}</span> · {l.descricao}
                        </p>
                        <div className="flex gap-1">
                          {semFvs && (
                            <Badge className="bg-red-100 text-red-800">Sem FVS aprovada</Badge>
                          )}
                          {excedeFvs && (
                            <Badge className="bg-red-100 text-red-800">Excede FVS</Badge>
                          )}
                          {excedeContrato && (
                            <Badge className="bg-red-100 text-red-800">Excede contrato</Badge>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                          <label className="text-xs text-slate-600">
                            Qtd. medida ({l.unidade})
                          </label>
                          <Input
                            value={l.qtdMedida}
                            onChange={(ev) =>
                              setLinhas((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, qtdMedida: ev.target.value } : x,
                                ),
                              )
                            }
                            inputMode="decimal"
                            autoComplete="off"
                            className="h-8 bg-white"
                            aria-label={`Quantidade medida de ${l.descricao}`}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-600">Preço unit. (travado)</label>
                          <Input value={moeda(l.precoUnit)} disabled className="h-8 bg-slate-100" />
                        </div>
                        <div>
                          <label className="text-xs text-slate-600">Aprovado em FVS</label>
                          <Input
                            value={l.qtdAprovadaFvs.toLocaleString('pt-BR')}
                            disabled
                            className="h-8 bg-slate-100"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-600">Acumulado / Contratado</label>
                          <Input
                            value={`${(l.acumuladoAnterior + qtd).toLocaleString('pt-BR')} / ${l.qtdContratada.toLocaleString('pt-BR')}`}
                            disabled
                            className="h-8 bg-slate-100"
                          />
                        </div>
                      </div>
                      <p className="mt-1 text-right text-sm font-semibold">
                        Total do item: {moeda(qtd * l.precoUnit)}
                      </p>
                    </div>
                  )
                })}
              <div className="flex flex-col items-end gap-0.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <p>
                  Bruto: <strong>{moeda(totais.bruto)}</strong>
                </p>
                <p>
                  Retenção técnica: <strong>{moeda(totais.retencao)}</strong>
                  {contratoId
                    ? ` (${contratos.find((c) => c.id === contratoId)?.retencao_tecnica || 0}%)`
                    : ''}
                </p>
                <p className="text-base font-bold text-[#2196d3]">
                  Líquido: {moeda(totais.liquido)}
                </p>
                <p className="text-xs text-slate-500">
                  Retenções fiscais (INSS/ISS) não calculadas — validação pelo contador.
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={salvando || bloqueios.length > 0}
              className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
            >
              {salvando ? 'Salvando…' : 'Salvar medição (rascunho)'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalhe da medição */}
      <Dialog open={!!detalhe} onOpenChange={(aberto) => !aberto && setDetalhe(null)}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {detalhe?.numero} <BadgeStatus status={detalhe?.status || ''} />
            </DialogTitle>
            <DialogDescription>
              {detalhe?.expand?.contrato?.numero} · {nomeEmpreiteiro(detalhe?.empreiteiro || '')} ·{' '}
              {dataBR(detalhe?.data)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            {itensDetalhe.map((i, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <span>{i.descricao}</span>
                <span>
                  {i.qtd_medida.toLocaleString('pt-BR')} {i.unidade} × {moeda(i.preco_unitario)}
                </span>
              </div>
            ))}
            <div className="flex justify-between px-3 pt-2 text-sm">
              <span>Bruto: {moeda(detalhe?.valor_total || 0)}</span>
              <span>Retenção: {moeda(detalhe?.retencao_tecnica || 0)}</span>
              <span className="font-semibold">
                Líquido: {moeda((detalhe?.valor_total || 0) - (detalhe?.retencao_tecnica || 0))}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
