// Aba Contratos — módulo 2.3 (Fase 1): contrato por obra + empreiteiro,
// planilha de serviços do catálogo, retenção técnica, forma de medição.
// Regras de bloqueio de empreiteiro aplicadas na criação.
import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  BadgeStatus,
  Campo,
  TabelaResponsiva,
  type Coluna,
} from '@/components/terceirizados/uiComum'
import {
  listarContratos,
  criarContrato,
  atualizarContrato,
  removerContrato,
  listarItensContrato,
  criarItemContrato,
  removerItemContrato,
  totalItensContrato,
  listarEmpreiteiros,
  listarServicos,
  listarDocumentos,
} from '@/services/terceirizados'
import { listarObras } from '@/services/obras'
import type {
  Contrato,
  ItemContrato,
  Empreiteiro,
  ServicoCatalogo,
  DocumentoEmpreiteiro,
} from '@/types/terceirizados'
import type { Obra } from '@/types'
import { baixarCSV, dataBR, hojeISO, moeda } from '@/utils/terceirizados'
import { podeContratar } from '@/utils/regrasTerceirizados'
import {
  baixarModeloContratos,
  importarContratosXLSX,
  relatorioEmTexto,
  type ResultadoImportacao,
} from '@/components/terceirizados/importacaoContratos'
import { DialogImportacaoServicos } from '@/components/terceirizados/importacaoServicos'

interface LinhaItem {
  servicoId: string
  item: string
  descricao: string
  unidade: string
  quantidade: string
  preco_unitario: string
}

const ITEM_VAZIO: LinhaItem = {
  servicoId: '',
  item: '',
  descricao: '',
  unidade: 'm²',
  quantidade: '',
  preco_unitario: '',
}

interface FormContrato {
  numero: string
  obra: string
  empreiteiro: string
  data_assinatura: string
  vigencia_inicio: string
  vigencia_fim: string
  objeto: string
  forma_medicao: Contrato['forma_medicao']
  retencao_tecnica: string
}

const VAZIO: FormContrato = {
  numero: '',
  obra: '',
  empreiteiro: '',
  data_assinatura: '',
  vigencia_inicio: '',
  vigencia_fim: '',
  objeto: '',
  forma_medicao: 'Mensal',
  retencao_tecnica: '5',
}

const isoLocal = (d: string) => (d ? new Date(d + 'T12:00:00').toISOString() : '')

export function AbaContratos() {
  const { toast } = useToast()
  const [contratos, setContratos] = useState<Contrato[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [empreiteiros, setEmpreiteiros] = useState<Empreiteiro[]>([])
  const [servicos, setServicos] = useState<ServicoCatalogo[]>([])
  const [docsEmp, setDocsEmp] = useState<Record<string, DocumentoEmpreiteiro[]>>({})
  const [busca, setBusca] = useState('')

  // importação XLSX
  const [importAberto, setImportAberto] = useState(false)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [copiado, setCopiado] = useState(false)
  const inputArquivoRef = useRef<HTMLInputElement>(null)
  const [importServAberto, setImportServAberto] = useState(false)

  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<Contrato | null>(null)
  const [form, setForm] = useState<FormContrato>(VAZIO)
  const [itens, setItens] = useState<LinhaItem[]>([])
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  const [itensAberto, setItensAberto] = useState<Contrato | null>(null)
  const [itensSalvos, setItensSalvos] = useState<ItemContrato[]>([])

  async function carregar() {
    try {
      const [cs, os, es, ss] = await Promise.all([
        listarContratos(),
        listarObras(),
        listarEmpreiteiros(),
        listarServicos(),
      ])
      setContratos(cs)
      setObras(os)
      setEmpreiteiros(es)
      setServicos(ss)
      const map: Record<string, DocumentoEmpreiteiro[]> = {}
      for (const e of es) map[e.id] = await listarDocumentos(e.id)
      setDocsEmp(map)
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar contratos', variant: 'destructive' })
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return contratos
    return contratos.filter(
      (c) =>
        c.numero.toLowerCase().includes(q) ||
        (c.expand?.empreiteiro?.nome_razao || '').toLowerCase().includes(q) ||
        (c.expand?.obra?.nome || '').toLowerCase().includes(q),
    )
  }, [contratos, busca])

  function abrirNovo() {
    setEditando(null)
    setForm({ ...VAZIO, data_assinatura: hojeISO(), vigencia_inicio: hojeISO() })
    setItens([{ ...ITEM_VAZIO }])
    setErros({})
    setFormAberto(true)
  }

  async function abrirEdicao(c: Contrato) {
    setEditando(c)
    setForm({
      numero: c.numero,
      obra: typeof c.obra === 'string' ? c.obra : c.obra,
      empreiteiro: c.empreiteiro,
      data_assinatura: c.data_assinatura ? c.data_assinatura.slice(0, 10) : '',
      vigencia_inicio: c.vigencia_inicio ? c.vigencia_inicio.slice(0, 10) : '',
      vigencia_fim: c.vigencia_fim ? c.vigencia_fim.slice(0, 10) : '',
      objeto: c.objeto || '',
      forma_medicao: c.forma_medicao,
      retencao_tecnica: String(c.retencao_tecnica ?? ''),
    })
    try {
      const itensSalvos = await listarItensContrato(c.id)
      setItens(
        itensSalvos.map((i) => ({
          servicoId: i.servico || '',
          item: i.item,
          descricao: i.descricao,
          unidade: i.unidade,
          quantidade: String(i.quantidade || ''),
          preco_unitario: String(i.preco_unitario || ''),
        })),
      )
    } catch (err) {
      console.error(err)
      setItens([{ ...ITEM_VAZIO }])
    }
    setErros({})
    setFormAberto(true)
  }

  function atualizarLinha(idx: number, patch: Partial<LinhaItem>) {
    setItens((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l
        const nova = { ...l, ...patch }
        if (patch.servicoId !== undefined) {
          const s = servicos.find((sv) => sv.id === patch.servicoId)
          if (s) {
            nova.descricao = s.descricao
            nova.unidade = s.unidade
            nova.preco_unitario = s.preco_referencia
              ? String(s.preco_referencia)
              : nova.preco_unitario
          }
        }
        return nova
      }),
    )
  }

  const totalItensForm = itens.reduce(
    (acc, l) =>
      acc +
      (parseFloat(l.quantidade.replace(',', '.')) || 0) *
        (parseFloat(l.preco_unitario.replace(',', '.')) || 0),
    0,
  )

  async function salvar() {
    const errosNovos: Record<string, string> = {}
    if (!form.numero.trim()) errosNovos.numero = 'Informe o número do contrato.'
    if (!form.obra) errosNovos.obra = 'Selecione a obra.'
    if (!form.empreiteiro) errosNovos.empreiteiro = 'Selecione o empreiteiro.'
    const emp = empreiteiros.find((e) => e.id === form.empreiteiro)
    if (emp && !podeContratar(emp, docsEmp[emp.id] || [])) {
      errosNovos.empreiteiro =
        'Empreiteiro BLOQUEADO — não pode assinar novo contrato até regularizar a documentação.'
    }
    if (itens.length === 0) errosNovos.itens = 'Adicione ao menos um item à planilha.'
    setErros(errosNovos)
    if (Object.keys(errosNovos).length > 0) return
    setSalvando(true)
    try {
      const dados = {
        numero: form.numero.trim(),
        obra: form.obra,
        empreiteiro: form.empreiteiro,
        data_assinatura: isoLocal(form.data_assinatura),
        vigencia_inicio: isoLocal(form.vigencia_inicio),
        vigencia_fim: isoLocal(form.vigencia_fim),
        objeto: form.objeto,
        forma_medicao: form.forma_medicao,
        retencao_tecnica: parseFloat(form.retencao_tecnica.replace(',', '.')) || 0,
        valor_total: totalItensForm,
        ativo: true,
      }
      let contratoId = editando?.id
      if (editando) {
        await atualizarContrato(editando.id, dados)
      } else {
        const criado = await criarContrato(dados)
        contratoId = criado.id
      }
      // Planilha: recria os itens do contrato
      if (contratoId) {
        const antigos = await listarItensContrato(contratoId)
        for (const a of antigos) await removerItemContrato(a.id)
        for (const l of itens) {
          const s = servicos.find((sv) => sv.id === l.servicoId)
          await criarItemContrato({
            contrato: contratoId,
            servico: l.servicoId || '',
            item: l.item || (antigos.length + 1).toString(),
            codigo_servico: s?.codigo || '',
            descricao: l.descricao,
            unidade: l.unidade,
            quantidade: parseFloat(l.quantidade.replace(',', '.')) || 0,
            preco_unitario: parseFloat(l.preco_unitario.replace(',', '.')) || 0,
          })
        }
      }
      toast({
        title: editando ? 'Contrato atualizado.' : 'Contrato criado.',
        description: `Valor total: ${moeda(totalItensForm)}`,
      })
      setFormAberto(false)
      await carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar contrato (número pode já existir).', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(c: Contrato) {
    if (
      !window.confirm(
        `Excluir contrato ${c.numero}? Itens, FVS e medições vinculadas serão removidos.`,
      )
    )
      return
    try {
      await removerContrato(c.id)
      toast({ title: 'Contrato excluído.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao excluir contrato.', variant: 'destructive' })
    }
  }

  async function abrirItens(c: Contrato) {
    setItensAberto(c)
    try {
      setItensSalvos(await listarItensContrato(c.id))
    } catch (err) {
      console.error(err)
      setItensSalvos([])
    }
  }

  function exportarCSV() {
    baixarCSV(
      'contratos.csv',
      listaFiltrada.map((c) => ({
        Numero: c.numero,
        Obra: c.expand?.obra?.nome || '',
        Empreiteiro: c.expand?.empreiteiro?.nome_razao || '',
        Assinatura: dataBR(c.data_assinatura),
        Vigencia: `${dataBR(c.vigencia_inicio)} a ${dataBR(c.vigencia_fim)}`,
        'Forma de medicao': c.forma_medicao,
        'Retencao tecnica (%)': c.retencao_tecnica || 0,
        'Valor total (R$)': c.valor_total || 0,
      })),
    )
  }

  const colunas: Coluna<Contrato>[] = [
    {
      chave: 'numero',
      titulo: 'Nº',
      render: (c) => (
        <span className="font-mono text-xs font-medium text-slate-900">{c.numero}</span>
      ),
    },
    {
      chave: 'obra',
      titulo: 'Obra',
      render: (c) => <span className="text-slate-900">{c.expand?.obra?.nome || '—'}</span>,
    },
    {
      chave: 'empreiteiro',
      titulo: 'Empreiteiro',
      render: (c) => (
        <span className="text-slate-900">{c.expand?.empreiteiro?.nome_razao || '—'}</span>
      ),
    },
    {
      chave: 'vigencia',
      titulo: 'Vigência',
      render: (c) => (
        <span className="text-xs">
          {dataBR(c.vigencia_inicio)} — {dataBR(c.vigencia_fim)}
        </span>
      ),
    },
    {
      chave: 'forma',
      titulo: 'Medição',
      render: (c) => <span className="text-xs">{c.forma_medicao}</span>,
    },
    {
      chave: 'retencao',
      titulo: 'Retenção',
      render: (c) => <span className="text-xs">{c.retencao_tecnica || 0}%</span>,
    },
    {
      chave: 'valor',
      titulo: 'Valor total',
      render: (c) => (
        <span className="font-medium text-slate-900">{moeda(c.valor_total || 0)}</span>
      ),
    },
  ]

  const nomeEmpreiteiro = (id: string) => empreiteiros.find((e) => e.id === id)?.nome_razao || ''

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar por número, obra ou empreiteiro…"
          className="max-w-md bg-white"
          aria-label="Buscar contratos"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => baixarModeloContratos(obras, empreiteiros)}
            className="bg-white"
            disabled={obras.length === 0 && empreiteiros.length === 0}
          >
            Baixar modelo
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setResultado(null)
              setCopiado(false)
              setImportAberto(true)
            }}
            className="bg-white"
          >
            Importar planilha
          </Button>
          <Button variant="outline" onClick={() => setImportServAberto(true)} className="bg-white">
            Importar serviços
          </Button>
          <Button variant="outline" onClick={exportarCSV} className="bg-white">
            Exportar CSV
          </Button>
          <Button onClick={abrirNovo} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
            Novo contrato
          </Button>
        </div>
      </div>

      <TabelaResponsiva
        colunas={colunas}
        linhas={listaFiltrada}
        vazio="Nenhum contrato cadastrado."
        acoes={(c) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={() => abrirItens(c)} className="bg-white">
              Itens
            </Button>
            <Button size="sm" variant="outline" onClick={() => abrirEdicao(c)} className="bg-white">
              Editar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => excluir(c)}
              className="bg-white text-red-700 hover:bg-red-50"
            >
              Excluir
            </Button>
          </div>
        )}
      />

      {/* Importação de serviços do empreiteiro */}
      <DialogImportacaoServicos
        aberto={importServAberto}
        onOpenChange={setImportServAberto}
        contratos={contratos}
        servicos={servicos}
        onImportado={async () => {
          await carregar()
          toast({
            title: 'Serviços importados.',
            description: 'Valor total dos contratos atualizado.',
          })
        }}
      />

      {/* Importação XLSX */}
      <Dialog open={importAberto} onOpenChange={setImportAberto}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar contratos de planilha</DialogTitle>
            <DialogDescription>
              Baixe o modelo, preencha e importe. O empreiteiro e a obra devem já estar cadastrados
              (vínculo pelo nome). Cada linha vira um contrato novo; números já existentes são
              pulados.
            </DialogDescription>
          </DialogHeader>

          {!resultado && (
            <div className="space-y-3">
              <input
                ref={inputArquivoRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                aria-label="Selecionar planilha de contratos"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0]
                  if (!f) return
                  setImportando(true)
                  try {
                    setResultado(await importarContratosXLSX(f, obras, empreiteiros))
                    await carregar()
                  } catch (e) {
                    console.error(e)
                    toast({
                      title: 'Erro ao ler a planilha.',
                      description: 'Verifique se o arquivo é um XLSX válido.',
                      variant: 'destructive',
                    })
                  } finally {
                    setImportando(false)
                    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
                  }
                }}
              />
              <Button
                onClick={() => inputArquivoRef.current?.click()}
                disabled={importando}
                className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
              >
                {importando ? 'Importando…' : 'Selecionar arquivo XLSX…'}
              </Button>
              <p className="text-xs text-slate-500">
                Colunas esperadas: Empreiteiro, Obra, Número, Objeto, Tipo, Valor, Retenção %,
                Início, Fim, Status. Datas dd/mm/aaaa; valores aceitam vírgula decimal.
              </p>
            </div>
          )}

          {resultado && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <BadgeStatus
                  status={`${resultado.ok} criado(s)`}
                  className="bg-emerald-100 text-emerald-800 border-emerald-300"
                />
                <BadgeStatus
                  status={`${resultado.erro} erro(s)`}
                  className="bg-red-100 text-red-800 border-red-300"
                />
                <BadgeStatus
                  status={`${resultado.puladas} pulada(s)`}
                  className="bg-slate-100 text-slate-700 border-slate-300"
                />
              </div>
              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
                      <th className="px-3 py-2 font-semibold">Linha</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.linhas.map((l) => (
                      <tr key={l.linha} className="border-b border-slate-100 last:border-0">
                        <td className="px-3 py-2 font-mono text-xs text-slate-700">{l.linha}</td>
                        <td className="px-3 py-2">
                          {l.status === 'ok' ? (
                            <span className="font-medium text-emerald-700">OK</span>
                          ) : l.status === 'erro' ? (
                            <span className="font-medium text-red-700">ERRO</span>
                          ) : (
                            <span className="font-medium text-slate-500">PULADA</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-800">{l.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="bg-white"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(relatorioEmTexto(resultado))
                      setCopiado(true)
                    } catch {
                      setCopiado(false)
                    }
                  }}
                >
                  {copiado ? 'Copiado!' : 'Copiar relatório'}
                </Button>
                <Button
                  variant="outline"
                  className="bg-white"
                  onClick={() => {
                    setResultado(null)
                    setCopiado(false)
                  }}
                >
                  Importar outra planilha
                </Button>
                <Button
                  onClick={() => setImportAberto(false)}
                  className="ml-auto bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
                >
                  Concluir
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Formulário de contrato */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editando ? `Editar contrato ${editando.numero}` : 'Novo contrato de empreitada'}
            </DialogTitle>
            <DialogDescription>
              O valor total é a soma da planilha de serviços. Empreiteiro Bloqueado não pode assinar
              novo contrato.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo label="Nº do contrato" erro={erros.numero}>
              <Input
                value={form.numero}
                onChange={(ev) => setForm((f) => ({ ...f, numero: ev.target.value }))}
                placeholder="CT-002/2025"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Obra" erro={erros.obra}>
              <Select value={form.obra} onValueChange={(v) => setForm((f) => ({ ...f, obra: v }))}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {obras.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Empreiteiro" erro={erros.empreiteiro}>
              <Select
                value={form.empreiteiro}
                onValueChange={(v) => setForm((f) => ({ ...f, empreiteiro: v }))}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue
                    placeholder={form.empreiteiro ? nomeEmpreiteiro(form.empreiteiro) : 'Selecione'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {empreiteiros.map((e) => (
                    <SelectItem
                      key={e.id}
                      value={e.id}
                      disabled={!podeContratar(e, docsEmp[e.id] || [])}
                    >
                      {e.nome_razao}
                      {!podeContratar(e, docsEmp[e.id] || []) ? ' (bloqueado)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Forma de medição">
              <Select
                value={form.forma_medicao}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, forma_medicao: v as Contrato['forma_medicao'] }))
                }
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mensal">Mensal</SelectItem>
                  <SelectItem value="Quinzenal">Quinzenal</SelectItem>
                  <SelectItem value="Por etapa">Por etapa</SelectItem>
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Data de assinatura">
              <Input
                type="date"
                value={form.data_assinatura}
                onChange={(ev) => setForm((f) => ({ ...f, data_assinatura: ev.target.value }))}
                className="bg-white"
              />
            </Campo>
            <div className="grid grid-cols-2 gap-2">
              <Campo label="Vigência início">
                <Input
                  type="date"
                  value={form.vigencia_inicio}
                  onChange={(ev) => setForm((f) => ({ ...f, vigencia_inicio: ev.target.value }))}
                  className="bg-white"
                />
              </Campo>
              <Campo label="Vigência fim">
                <Input
                  type="date"
                  value={form.vigencia_fim}
                  onChange={(ev) => setForm((f) => ({ ...f, vigencia_fim: ev.target.value }))}
                  className="bg-white"
                />
              </Campo>
            </div>
            <Campo
              label="Retenção técnica contratual (%)"
              hint="Somente retenção técnica — retenções fiscais (INSS/ISS) não são calculadas aqui; validação pelo contador."
            >
              <Input
                value={form.retencao_tecnica}
                onChange={(ev) => setForm((f) => ({ ...f, retencao_tecnica: ev.target.value }))}
                inputMode="decimal"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Objeto / escopo" className="sm:col-span-2">
              <Input
                value={form.objeto}
                onChange={(ev) => setForm((f) => ({ ...f, objeto: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
          </div>

          {/* Planilha contratual */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">
                Planilha contratual de serviços
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setItens((p) => [...p, { ...ITEM_VAZIO }])}
                className="bg-white"
              >
                + Adicionar item
              </Button>
            </div>
            {erros.itens && <p className="text-xs font-medium text-red-700">{erros.itens}</p>}
            <div className="space-y-2">
              {itens.map((l, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 sm:grid-cols-12"
                >
                  <div className="col-span-2 sm:col-span-3">
                    <label className="text-xs font-medium text-slate-600">
                      Serviço do catálogo
                    </label>
                    <Select
                      value={l.servicoId}
                      onValueChange={(v) => atualizarLinha(idx, { servicoId: v })}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        {servicos.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.codigo} — {s.descricao}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-1">
                    <label className="text-xs font-medium text-slate-600">Item</label>
                    <Input
                      value={l.item}
                      onChange={(ev) => atualizarLinha(idx, { item: ev.target.value })}
                      autoComplete="off"
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <label className="text-xs font-medium text-slate-600">Descrição</label>
                    <Input
                      value={l.descricao}
                      onChange={(ev) => atualizarLinha(idx, { descricao: ev.target.value })}
                      autoComplete="off"
                      className="bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="text-xs font-medium text-slate-600">Un.</label>
                    <Input value={l.unidade} disabled className="bg-slate-100" />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="text-xs font-medium text-slate-600">Qtd.</label>
                    <Input
                      value={l.quantidade}
                      onChange={(ev) => atualizarLinha(idx, { quantidade: ev.target.value })}
                      inputMode="decimal"
                      autoComplete="off"
                      className="bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">Preço unit. (R$)</label>
                    <Input
                      value={l.preco_unitario}
                      onChange={(ev) => atualizarLinha(idx, { preco_unitario: ev.target.value })}
                      inputMode="decimal"
                      autoComplete="off"
                      className="bg-white"
                    />
                  </div>
                  <div className="flex items-end justify-between sm:col-span-1">
                    <span className="text-xs font-medium text-slate-700">
                      {moeda(
                        (parseFloat(l.quantidade.replace(',', '.')) || 0) *
                          (parseFloat(l.preco_unitario.replace(',', '.')) || 0),
                      )}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setItens((p) => p.filter((_, i) => i !== idx))}
                      aria-label="Remover item"
                      className="bg-white px-2 text-red-700"
                    >
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end rounded-lg border border-slate-200 bg-white px-3 py-2">
              <p className="text-sm font-semibold text-slate-900">
                Valor total do contrato:{' '}
                <span className="text-[#2196d3]">{moeda(totalItensForm)}</span>
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={salvando}
              className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
            >
              {salvando ? 'Salvando…' : 'Salvar contrato'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Itens salvos do contrato */}
      <Dialog open={!!itensAberto} onOpenChange={(aberto) => !aberto && setItensAberto(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Planilha contratual — {itensAberto?.numero}</DialogTitle>
            <DialogDescription>
              {itensAberto?.expand?.obra?.nome} · {itensAberto?.expand?.empreiteiro?.nome_razao}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            {itensSalvos.map((i) => (
              <div
                key={i.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    <span className="font-mono text-xs">{i.item}</span> · {i.descricao}
                  </p>
                  <p className="text-xs text-slate-500">
                    {i.quantidade.toLocaleString('pt-BR')} {i.unidade} × {moeda(i.preco_unitario)}
                  </p>
                </div>
                <span className="font-medium text-slate-900">
                  {moeda(i.quantidade * i.preco_unitario)}
                </span>
              </div>
            ))}
            <div className="flex justify-end px-3 pt-2">
              <p className="text-sm font-semibold text-slate-900">
                Total: {moeda(totalItensContrato(itensSalvos))}
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
