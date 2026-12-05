// Aba Empreiteiros — módulo 2.1: cadastro PF/PJ com validação de CPF/CNPJ,
// documentos com controle de validade (alertas 30/15/0 dias) e status automático.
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
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import {
  BadgeStatus,
  Campo,
  TabelaResponsiva,
  type Coluna,
} from '@/components/terceirizados/uiComum'
import {
  criarEmpreiteiro,
  atualizarEmpreiteiro,
  removerEmpreiteiro,
  listarDocumentos,
  criarDocumento,
  removerDocumento,
} from '@/services/terceirizados'
import type { Empreiteiro, DocumentoEmpreiteiro } from '@/types/terceirizados'
import {
  TIPOS_DOCUMENTO,
  baixarCSV,
  dataBR,
  documentoValido,
  mascaraCpfCnpj,
} from '@/utils/terceirizados'
import { alertaDocumento, statusEfetivo } from '@/utils/regrasTerceirizados'

interface FormEmp {
  tipo: 'PF' | 'PJ'
  cpf_cnpj: string
  nome_razao: string
  responsavel: string
  telefone: string
  email: string
  endereco: string
  chave_pix: string
  banco: string
  agencia: string
  conta: string
  especialidades: string
  status: Empreiteiro['status']
  obs: string
}

const VAZIO: FormEmp = {
  tipo: 'PJ',
  cpf_cnpj: '',
  nome_razao: '',
  responsavel: '',
  telefone: '',
  email: '',
  endereco: '',
  chave_pix: '',
  banco: '',
  agencia: '',
  conta: '',
  especialidades: '',
  status: 'Apto',
  obs: '',
}

export function AbaEmpreiteiros() {
  const { toast } = useToast()
  const [empreiteiros, setEmpreiteiros] = useState<Empreiteiro[]>([])
  const [docs, setDocs] = useState<Record<string, DocumentoEmpreiteiro[]>>({})
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)

  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState<Empreiteiro | null>(null)
  const [form, setForm] = useState<FormEmp>(VAZIO)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  const [docsAberto, setDocsAberto] = useState<Empreiteiro | null>(null)
  const [docsLista, setDocsLista] = useState<DocumentoEmpreiteiro[]>([])
  const [novoDocTipo, setNovoDocTipo] = useState('')
  const [novoDocValidade, setNovoDocValidade] = useState('')

  async function carregar() {
    setCarregando(true)
    try {
      const lista = await (await import('@/services/terceirizados')).listarEmpreiteiros()
      setEmpreiteiros(lista)
      const map: Record<string, DocumentoEmpreiteiro[]> = {}
      for (const e of lista) {
        map[e.id] = await listarDocumentos(e.id)
      }
      setDocs(map)
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao carregar empreiteiros', variant: 'destructive' })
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
    if (!q) return empreiteiros
    return empreiteiros.filter(
      (e) =>
        e.nome_razao.toLowerCase().includes(q) ||
        e.cpf_cnpj.includes(q) ||
        (e.especialidades || '').toLowerCase().includes(q),
    )
  }, [empreiteiros, busca])

  function abrirNovo() {
    setEditando(null)
    setForm(VAZIO)
    setErros({})
    setFormAberto(true)
  }

  function abrirEdicao(e: Empreiteiro) {
    setEditando(e)
    setForm({
      tipo: e.tipo,
      cpf_cnpj: e.cpf_cnpj,
      nome_razao: e.nome_razao,
      responsavel: e.responsavel || '',
      telefone: e.telefone || '',
      email: e.email || '',
      endereco: e.endereco || '',
      chave_pix: e.chave_pix || '',
      banco: e.banco || '',
      agencia: e.agencia || '',
      conta: e.conta || '',
      especialidades: e.especialidades || '',
      status: e.status,
      obs: e.obs || '',
    })
    setErros({})
    setFormAberto(true)
  }

  function validar(): boolean {
    const errosNovos: Record<string, string> = {}
    if (!form.nome_razao.trim()) errosNovos.nome_razao = 'Informe o nome/razão social.'
    if (!form.cpf_cnpj.trim()) {
      errosNovos.cpf_cnpj = form.tipo === 'PF' ? 'Informe o CPF.' : 'Informe o CNPJ.'
    } else if (!documentoValido(form.cpf_cnpj, form.tipo)) {
      errosNovos.cpf_cnpj =
        form.tipo === 'PF'
          ? 'CPF inválido — verifique os dígitos.'
          : 'CNPJ inválido — verifique os dígitos.'
    }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) {
      errosNovos.email = 'E-mail inválido.'
    }
    setErros(errosNovos)
    return Object.keys(errosNovos).length === 0
  }

  async function salvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      if (editando) {
        await atualizarEmpreiteiro(editando.id, form)
        toast({ title: 'Empreiteiro atualizado.' })
      } else {
        await criarEmpreiteiro(form)
        toast({ title: 'Empreiteiro cadastrado.' })
      }
      setFormAberto(false)
      await carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar empreiteiro', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(e: Empreiteiro) {
    if (!window.confirm(`Excluir ${e.nome_razao}? Documentos e vínculos serão afetados.`)) return
    try {
      await removerEmpreiteiro(e.id)
      toast({ title: 'Empreiteiro excluído.' })
      await carregar()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao excluir — verifique se não há contratos/medições vinculados.',
        variant: 'destructive',
      })
    }
  }

  async function abrirDocs(e: Empreiteiro) {
    setDocsAberto(e)
    setNovoDocTipo('')
    setNovoDocValidade('')
    try {
      setDocsLista(await listarDocumentos(e.id))
    } catch (err) {
      console.error(err)
    }
  }

  async function adicionarDoc() {
    if (!docsAberto || !novoDocTipo) {
      toast({ title: 'Selecione o tipo de documento.', variant: 'destructive' })
      return
    }
    try {
      const doc = await criarDocumento({
        empreiteiro: docsAberto.id,
        tipo: novoDocTipo,
        validade: novoDocValidade ? new Date(novoDocValidade + 'T12:00:00').toISOString() : '',
        observacao: '',
      })
      setDocsLista((prev) => [...prev, doc])
      setDocs((prev) => ({ ...prev, [docsAberto.id]: [...(prev[docsAberto.id] || []), doc] }))
      setNovoDocTipo('')
      setNovoDocValidade('')
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao salvar documento.', variant: 'destructive' })
    }
  }

  async function excluirDoc(id: string) {
    try {
      await removerDocumento(id)
      setDocsLista((prev) => prev.filter((d) => d.id !== id))
      if (docsAberto) {
        setDocs((prev) => ({
          ...prev,
          [docsAberto.id]: (prev[docsAberto.id] || []).filter((d) => d.id !== id),
        }))
      }
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao remover documento.', variant: 'destructive' })
    }
  }

  function exportarCSV() {
    baixarCSV(
      'empreiteiros.csv',
      listaFiltrada.map((e) => ({
        Tipo: e.tipo,
        'CPF/CNPJ': e.cpf_cnpj,
        'Nome/Razão': e.nome_razao,
        Responsável: e.responsavel || '',
        Telefone: e.telefone || '',
        Email: e.email || '',
        Especialidades: e.especialidades || '',
        Status: statusEfetivo(e, docs[e.id] || []),
      })),
    )
  }

  const colunas: Coluna<Empreiteiro>[] = [
    {
      chave: 'nome',
      titulo: 'Nome / Razão social',
      render: (e) => (
        <div>
          <p className="font-medium text-slate-900">{e.nome_razao}</p>
          <p className="text-xs text-slate-500">{e.responsavel || '—'}</p>
        </div>
      ),
    },
    {
      chave: 'doc',
      titulo: 'CPF/CNPJ',
      render: (e) => (
        <span className="font-mono text-xs">
          {e.tipo === 'PF' ? 'PF · ' : 'PJ · '}
          {e.cpf_cnpj}
        </span>
      ),
    },
    {
      chave: 'contato',
      titulo: 'Contato',
      render: (e) => (
        <div className="text-xs">
          <p>{e.telefone || '—'}</p>
          <p className="text-slate-500">{e.email || ''}</p>
        </div>
      ),
    },
    {
      chave: 'especialidades',
      titulo: 'Especialidades',
      render: (e) => <span className="text-xs">{e.especialidades || '—'}</span>,
    },
    {
      chave: 'docs',
      titulo: 'Documentos',
      render: (e) => {
        const lista = docs[e.id] || []
        const vencidos = lista.filter((d) => alertaDocumento(d) === 'vencido').length
        const breves = lista.filter((d) => alertaDocumento(d) === 'vence_breve').length
        return (
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300">
              {lista.length} doc(s)
            </Badge>
            {vencidos > 0 && (
              <Badge className="bg-red-100 text-red-800 border border-red-300">
                {vencidos} vencido(s)
              </Badge>
            )}
            {breves > 0 && (
              <Badge className="bg-amber-100 text-amber-900 border border-amber-300">
                {breves} a vencer
              </Badge>
            )}
          </div>
        )
      },
    },
    {
      chave: 'status',
      titulo: 'Status',
      render: (e) => <BadgeStatus status={statusEfetivo(e, docs[e.id] || [])} />,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar por nome, CPF/CNPJ ou especialidade…"
          className="max-w-md bg-white"
          aria-label="Buscar empreiteiros"
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportarCSV} className="bg-white">
            Exportar CSV
          </Button>
          <Button onClick={abrirNovo} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
            Novo empreiteiro
          </Button>
        </div>
      </div>

      {carregando ? (
        <p className="py-8 text-center text-sm text-slate-500">Carregando…</p>
      ) : (
        <TabelaResponsiva
          colunas={colunas}
          linhas={listaFiltrada}
          vazio="Nenhum empreiteiro cadastrado."
          acoes={(e) => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="outline" onClick={() => abrirDocs(e)} className="bg-white">
                Documentos
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => abrirEdicao(e)}
                className="bg-white"
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => excluir(e)}
                className="bg-white text-red-700 hover:bg-red-50"
              >
                Excluir
              </Button>
            </div>
          )}
        />
      )}

      {/* Formulário de empreiteiro */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar empreiteiro' : 'Novo empreiteiro'}</DialogTitle>
            <DialogDescription>
              Tipo PF (CPF) ou PJ (CNPJ) com validação de dígitos. Documentos com validade são
              gerenciados no botão "Documentos".
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo label="Tipo de pessoa" erro={erros.tipo}>
              <Select
                value={form.tipo}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, tipo: v as 'PF' | 'PJ', cpf_cnpj: '' }))
                }
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PF">PF — Pessoa física (CPF)</SelectItem>
                  <SelectItem value="PJ">PJ — Pessoa jurídica (CNPJ)</SelectItem>
                </SelectContent>
              </Select>
            </Campo>
            <Campo label={form.tipo === 'PF' ? 'CPF' : 'CNPJ'} erro={erros.cpf_cnpj}>
              <Input
                value={form.cpf_cnpj}
                onChange={(ev) =>
                  setForm((f) => ({ ...f, cpf_cnpj: mascaraCpfCnpj(ev.target.value, f.tipo) }))
                }
                onBlur={validar}
                placeholder={form.tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
                inputMode="numeric"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo
              label={form.tipo === 'PF' ? 'Nome completo' : 'Razão social'}
              erro={erros.nome_razao}
              className="sm:col-span-2"
            >
              <Input
                value={form.nome_razao}
                onChange={(ev) => setForm((f) => ({ ...f, nome_razao: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Responsável">
              <Input
                value={form.responsavel}
                onChange={(ev) => setForm((f) => ({ ...f, responsavel: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Telefone">
              <Input
                value={form.telefone}
                onChange={(ev) => setForm((f) => ({ ...f, telefone: ev.target.value }))}
                type="tel"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="E-mail" erro={erros.email}>
              <Input
                value={form.email}
                onChange={(ev) => setForm((f) => ({ ...f, email: ev.target.value }))}
                type="email"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Especialidades">
              <Input
                value={form.especialidades}
                onChange={(ev) => setForm((f) => ({ ...f, especialidades: ev.target.value }))}
                placeholder="Ex.: meio-fio, drenagem"
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Endereço" className="sm:col-span-2">
              <Input
                value={form.endereco}
                onChange={(ev) => setForm((f) => ({ ...f, endereco: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Chave PIX">
              <Input
                value={form.chave_pix}
                onChange={(ev) => setForm((f) => ({ ...f, chave_pix: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Banco">
              <Input
                value={form.banco}
                onChange={(ev) => setForm((f) => ({ ...f, banco: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Agência">
              <Input
                value={form.agencia}
                onChange={(ev) => setForm((f) => ({ ...f, agencia: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Conta">
              <Input
                value={form.conta}
                onChange={(ev) => setForm((f) => ({ ...f, conta: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
            <Campo label="Status" hint="Bloqueado impede nova medição e novo contrato.">
              <Select
                value={form.status}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, status: v as Empreiteiro['status'] }))
                }
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Apto">Apto</SelectItem>
                  <SelectItem value="Pendente">Pendente</SelectItem>
                  <SelectItem value="Bloqueado">Bloqueado</SelectItem>
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Observações" className="sm:col-span-2">
              <Input
                value={form.obs}
                onChange={(ev) => setForm((f) => ({ ...f, obs: ev.target.value }))}
                autoComplete="off"
                className="bg-white"
              />
            </Campo>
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
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Documentos */}
      <Dialog open={!!docsAberto} onOpenChange={(aberto) => !aberto && setDocsAberto(null)}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Documentos — {docsAberto?.nome_razao}</DialogTitle>
            <DialogDescription>
              Controle de validade: alertas em 30 e 15 dias; documento vencido deixa o empreiteiro
              Bloqueado.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {docsLista.length === 0 && (
              <p className="py-4 text-center text-sm text-slate-500">
                Nenhum documento registrado.
              </p>
            )}
            {docsLista.map((d) => {
              const estado = alertaDocumento(d)
              const dias = d.validade
                ? Math.round((new Date(d.validade).getTime() - Date.now()) / 86400000)
                : null
              return (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{d.tipo}</p>
                    <p className="text-xs text-slate-500">
                      Validade: {dataBR(d.validade)}
                      {dias !== null && dias <= 30 && (
                        <span
                          className={
                            estado === 'vencido'
                              ? ' font-medium text-red-700'
                              : ' font-medium text-amber-700'
                          }
                        >
                          {' '}
                          (
                          {dias < 0
                            ? `vencido há ${Math.abs(dias)} dia(s)`
                            : `vence em ${dias} dia(s)`}
                          )
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {estado === 'vencido' && (
                      <Badge className="bg-red-100 text-red-800 border border-red-300">
                        Vencido
                      </Badge>
                    )}
                    {estado === 'vence_breve' && (
                      <Badge className="bg-amber-100 text-amber-900 border border-amber-300">
                        A vencer
                      </Badge>
                    )}
                    {estado === 'ok' && d.validade && (
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Vigente
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => excluirDoc(d.id)}
                      className="bg-white"
                    >
                      Remover
                    </Button>
                  </div>
                </div>
              )
            })}
            <div className="flex flex-col gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 sm:flex-row sm:items-end">
              <Campo label="Novo documento" className="flex-1">
                <Select value={novoDocTipo} onValueChange={setNovoDocTipo}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_DOCUMENTO.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
              <Campo label="Validade" className="w-full sm:w-44">
                <Input
                  type="date"
                  value={novoDocValidade}
                  onChange={(ev) => setNovoDocValidade(ev.target.value)}
                  className="bg-white"
                />
              </Campo>
              <Button onClick={adicionarDoc} className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white">
                Adicionar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
