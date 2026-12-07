// Aba Catálogo — módulo 2.2: serviços com código, unidade, grupo, preço de
// referência e FVS padrão (itens de verificação com método, tolerância e crítico).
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
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import { Campo, TabelaResponsiva, type Coluna } from '@/components/terceirizados/uiComum'
import {
  criarServico,
  atualizarServico,
  removerServico,
  listarItensFvsPadrao,
  criarItemFvsPadrao,
  removerItemFvsPadrao,
} from '@/services/terceirizados'
import type { ServicoCatalogo, ItemFvsPadrao } from '@/types/terceirizados'
import { METODOS_AFERICAO, UNIDADES, baixarCSV, moeda } from '@/utils/terceirizados'
import {
  baixarModeloCatalogo,
  importarCatalogoPlanilha,
} from '@/components/terceirizados/importacaoCatalogo'

interface FormServ {
  codigo: string
  descricao: string
  unidade: string
  grupo: string
  preco_referencia: string
}

const VAZIO: FormServ = {
  codigo: '',
  descricao: '',
  unidade: 'm²',
  grupo: '',
  preco_referencia: '',
}

export function AbaCatalogo() {
  const { toast } = useToast()
  const [servicos, setServicos] = useState<ServicoCatalogo[]>([])
  const [itensFvs, setItensFvs] = useState<ItemFvsPadrao[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)

  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<ServicoCatalogo | null>(null)
  const [form, setForm] = useState<FormServ>(VAZIO)
  const [erros, setErros] = useState<Record<string, string>>({})

  const [fvsAberto, setFvsAberto] = useState<ServicoCatalogo | null>(null)
  const [itensDoServico, setItensDoServico] = useState<ItemFvsPadrao[]>([])
  const [novoItem, setNovoItem] = useState({
    codigo: '',
    requisito: '',
    metodo: 'visual',
    valor_padrao: '',
    tolerancia: '',
    referencia_tecnica: '',
    critico: false,
  })

  async function carregar() {
    setCarregando(true)
    try {
      setServicos(await (await import('@/services/terceirizados')).listarServicos())
      setItensFvs(await listarItensFvsPadrao())
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar catálogo', variant: 'destructive' })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return servicos
    return servicos.filter(
      (s) =>
        s.codigo.toLowerCase().includes(q) ||
        s.descricao.toLowerCase().includes(q) ||
        (s.grupo || '').toLowerCase().includes(q),
    )
  }, [servicos, busca])

  function abrirNovo() {
    setEditando(null)
    setForm(VAZIO)
    setErros({})
    setFormAberto(true)
  }

  function abrirEdicao(s: ServicoCatalogo) {
    setEditando(s)
    setForm({
      codigo: s.codigo,
      descricao: s.descricao,
      unidade: s.unidade,
      grupo: s.grupo || '',
      preco_referencia: s.preco_referencia ? String(s.preco_referencia) : '',
    })
    setErros({})
    setFormAberto(true)
  }

  async function salvar() {
    const errosNovos: Record<string, string> = {}
    if (!form.codigo.trim()) errosNovos.codigo = 'Informe o código.'
    if (!form.descricao.trim()) errosNovos.descricao = 'Informe a descrição.'
    setErros(errosNovos)
    if (Object.keys(errosNovos).length > 0) return
    try {
      const dados = {
        codigo: form.codigo.trim(),
        descricao: form.descricao.trim(),
        unidade: form.unidade,
        grupo: form.grupo,
        preco_referencia: form.preco_referencia
          ? parseFloat(form.preco_referencia.replace(',', '.'))
          : 0,
      }
      if (editando) {
        await atualizarServico(editando.id, dados)
        toast({ title: 'Serviço atualizado.' })
      } else {
        await criarServico(dados)
        toast({ title: 'Serviço criado no catálogo.' })
      }
      setFormAberto(false)
      await carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar serviço (código pode já existir).', variant: 'destructive' })
    }
  }

  async function excluir(s: ServicoCatalogo) {
    if (!window.confirm(`Excluir ${s.codigo} — ${s.descricao}?`)) return
    try {
      await removerServico(s.id)
      toast({ title: 'Serviço excluído.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao excluir — pode haver itens de contrato vinculados.',
        variant: 'destructive',
      })
    }
  }

  async function abrirFvs(s: ServicoCatalogo) {
    setFvsAberto(s)
    try {
      setItensDoServico(await listarItensFvsPadrao(s.id))
    } catch (err) {
      console.error(err)
    }
  }

  async function adicionarItemFvs() {
    if (!fvsAberto || !novoItem.requisito.trim()) {
      toast({ title: 'Informe o requisito de verificação.', variant: 'destructive' })
      return
    }
    try {
      const item = await criarItemFvsPadrao({
        servico: fvsAberto.id,
        codigo: novoItem.codigo || `${fvsAberto.codigo}-${itensDoServico.length + 1}`,
        requisito: novoItem.requisito,
        metodo: novoItem.metodo,
        valor_padrao: novoItem.valor_padrao,
        tolerancia: novoItem.tolerancia,
        referencia_tecnica: novoItem.referencia_tecnica,
        critico: novoItem.critico,
      })
      setItensDoServico((prev) => [...prev, item])
      setItensFvs((prev) => [...prev, item])
      setNovoItem({
        codigo: '',
        requisito: '',
        metodo: 'visual',
        valor_padrao: '',
        tolerancia: '',
        referencia_tecnica: '',
        critico: false,
      })
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao salvar item de FVS.', variant: 'destructive' })
    }
  }

  async function removerItemFvs(id: string) {
    try {
      await removerItemFvsPadrao(id)
      setItensDoServico((prev) => prev.filter((i) => i.id !== id))
      setItensFvs((prev) => prev.filter((i) => i.id !== id))
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao remover item.', variant: 'destructive' })
    }
  }

  async function importarPlanilha(ev: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = ev.target.files?.[0]
    ev.target.value = ''
    if (!arquivo) return
    try {
      const r = await importarCatalogoPlanilha(arquivo)
      const falhas = r.linhas.filter((l) => l.status === 'erro').slice(0, 3)
      toast({
        title: `Importação: ${r.ok} criado(s), ${r.puladas} pulado(s), ${r.erro} com erro.`,
        description: falhas.map((l) => `Linha ${l.linha}: ${l.motivo}`).join(' '),
        variant: r.erro > 0 ? 'destructive' : undefined,
      })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({ title: 'Não foi possível ler a planilha.', variant: 'destructive' })
    }
  }

  function exportarCSV() {
    baixarCSV(
      'catalogo-servicos.csv',
      listaFiltrada.map((s) => ({
        Codigo: s.codigo,
        Descricao: s.descricao,
        Unidade: s.unidade,
        Grupo: s.grupo || '',
        'Preco referencia (R$)': s.preco_referencia || 0,
        'Itens FVS padrao': itensFvs.filter((i) => i.servico === s.id).length,
      })),
    )
  }

  const colunas: Coluna<ServicoCatalogo>[] = [
    {
      chave: 'codigo',
      titulo: 'Código',
      render: (s) => (
        <span className="font-mono text-xs font-medium text-slate-900">{s.codigo}</span>
      ),
    },
    {
      chave: 'descricao',
      titulo: 'Descrição',
      render: (s) => <span className="text-slate-900">{s.descricao}</span>,
    },
    {
      chave: 'unidade',
      titulo: 'Unidade',
      render: (s) => <span className="text-xs">{s.unidade}</span>,
    },
    {
      chave: 'grupo',
      titulo: 'Grupo',
      render: (s) => <span className="text-xs">{s.grupo || '—'}</span>,
    },
    {
      chave: 'preco',
      titulo: 'Preço de referência',
      render: (s) => (
        <span className="font-medium text-slate-900">{moeda(s.preco_referencia || 0)}</span>
      ),
    },
    {
      chave: 'fvs',
      titulo: 'FVS padrão',
      render: (s) => {
        const qtd = itensFvs.filter((i) => i.servico === s.id).length
        const criticos = itensFvs.filter((i) => i.servico === s.id && i.critico).length
        return (
          <div className="flex items-center gap-1">
            <Badge variant="outline" className="bg-slate-100 border-slate-300 text-slate-700">
              {qtd} item(ns)
            </Badge>
            {criticos > 0 && (
              <Badge className="bg-red-100 border border-red-300 text-red-800">
                {criticos} crítico(s)
              </Badge>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar por código, descrição ou grupo…"
          className="max-w-md bg-white"
          aria-label="Buscar serviços do catálogo"
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={baixarModeloCatalogo} className="bg-white">
            Modelo de planilha
          </Button>
          <Button variant="outline" asChild className="bg-white cursor-pointer">
            <label>
              Importar planilha
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                aria-label="Selecionar planilha de serviços (XLSX ou CSV)"
                onChange={importarPlanilha}
              />
            </label>
          </Button>
          <Button variant="outline" onClick={exportarCSV} className="bg-white">
            Exportar CSV
          </Button>
          <Button onClick={abrirNovo} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
            Novo serviço
          </Button>
        </div>
      </div>

      {carregando ? (
        <p className="py-8 text-center text-sm text-slate-500">Carregando…</p>
      ) : (
        <TabelaResponsiva
          colunas={colunas}
          linhas={listaFiltrada}
          vazio="Catálogo vazio — cadastre os serviços terceirizados."
          acoes={(s) => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="outline" onClick={() => abrirFvs(s)} className="bg-white">
                FVS padrão
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => abrirEdicao(s)}
                className="bg-white"
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => excluir(s)}
                className="bg-white text-red-700 hover:bg-red-50"
              >
                Excluir
              </Button>
            </div>
          )}
        />
      )}

      {/* Formulário de serviço */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar serviço' : 'Novo serviço do catálogo'}</DialogTitle>
            <DialogDescription>
              O preço de referência é sugestão para a planilha contratual — o preço travado é o do
              contrato.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo label="Código" erro={erros.codigo}>
              <Input
                value={form.codigo}
                onChange={(ev) => setForm((f) => ({ ...f, codigo: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Unidade">
              <Select
                value={form.unidade}
                onValueChange={(v) => setForm((f) => ({ ...f, unidade: v }))}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UNIDADES.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Descrição" erro={erros.descricao} className="sm:col-span-2">
              <Input
                value={form.descricao}
                onChange={(ev) => setForm((f) => ({ ...f, descricao: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Grupo">
              <Input
                value={form.grupo}
                onChange={(ev) => setForm((f) => ({ ...f, grupo: ev.target.value }))}
                placeholder="Ex.: Pavimentação"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Preço de referência (R$)">
              <Input
                value={form.preco_referencia}
                onChange={(ev) => setForm((f) => ({ ...f, preco_referencia: ev.target.value }))}
                inputMode="decimal"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* FVS padrão do serviço */}
      <Dialog open={!!fvsAberto} onOpenChange={(aberto) => !aberto && setFvsAberto(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>FVS padrão — {fvsAberto?.codigo}</DialogTitle>
            <DialogDescription>
              {fvsAberto?.descricao} — itens puxados automaticamente ao abrir uma inspeção. Item
              crítico não conforme reprova a FVS (RNC completo na Fase 2).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {itensDoServico.map((i) => (
              <div key={i.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      <span className="font-mono text-xs">{i.codigo}</span> — {i.requisito}{' '}
                      {i.critico && (
                        <Badge className="ml-1 bg-red-100 border border-red-300 text-red-800">
                          Crítico
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      Método: {i.metodo} · Padrão: {i.valor_padrao || '—'} · Tolerância:{' '}
                      {i.tolerancia || '—'}
                      {i.referencia_tecnica ? ` · Ref.: ${i.referencia_tecnica}` : ''}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => removerItemFvs(i.id)}
                    className="bg-white"
                  >
                    Remover
                  </Button>
                </div>
              </div>
            ))}
            <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
              <p className="text-sm font-medium text-slate-800">Novo item de verificação</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Campo label="Código">
                  <Input
                    value={novoItem.codigo}
                    onChange={(ev) => setNovoItem((p) => ({ ...p, codigo: ev.target.value }))}
                    autoComplete="off"
                    className="bg-white"
                  />
                </Campo>
                <Campo label="Método de aferição">
                  <Select
                    value={novoItem.metodo}
                    onValueChange={(v) => setNovoItem((p) => ({ ...p, metodo: v }))}
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METODOS_AFERICAO.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo label="Requisito" className="sm:col-span-2">
                  <Input
                    value={novoItem.requisito}
                    onChange={(ev) => setNovoItem((p) => ({ ...p, requisito: ev.target.value }))}
                    autoComplete="off"
                    className="bg-white"
                  />
                </Campo>
                <Campo label="Valor padrão">
                  <Input
                    value={novoItem.valor_padrao}
                    onChange={(ev) => setNovoItem((p) => ({ ...p, valor_padrao: ev.target.value }))}
                    autoComplete="off"
                    className="bg-white"
                  />
                </Campo>
                <Campo label="Tolerância">
                  <Input
                    value={novoItem.tolerancia}
                    onChange={(ev) => setNovoItem((p) => ({ ...p, tolerancia: ev.target.value }))}
                    autoComplete="off"
                    className="bg-white"
                  />
                </Campo>
                <Campo label="Referência técnica">
                  <Input
                    value={novoItem.referencia_tecnica}
                    onChange={(ev) =>
                      setNovoItem((p) => ({ ...p, referencia_tecnica: ev.target.value }))
                    }
                    placeholder="Ex.: ABNT NBR 9781"
                    autoComplete="off"
                    className="bg-white"
                  />
                </Campo>
                <label className="flex items-end gap-2 pb-1 text-sm text-slate-800">
                  <Checkbox
                    checked={novoItem.critico}
                    onCheckedChange={(v) => setNovoItem((p) => ({ ...p, critico: v === true }))}
                  />
                  Item crítico (reprova a FVS)
                </label>
              </div>
              <Button
                onClick={adicionarItemFvs}
                className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
              >
                Adicionar item
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
