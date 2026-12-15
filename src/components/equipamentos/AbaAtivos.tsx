// Sub-aba Ativos — lista mobile-first (cartões), cadastro/edição, importação XLSX
// e impressão de etiquetas QR em lote.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  CartaoEquip,
  BadgeStatusEquip,
  Rotulo,
  inputCls,
  Carregando,
  Vazio,
} from '@/components/equipamentos/uiEquip'
import { FichaAtivo } from '@/components/equipamentos/FichaAtivo'
import {
  DialogBaixaExclusao,
  type TipoBaixaExclusao,
} from '@/components/equipamentos/DialogBaixaExclusao'
import { podeBaixaExclusao } from '@/lib/setores'
import { usePerfis } from '@/hooks/usePerfis'
import {
  baixarModeloAtivos,
  importarAtivosPlanilha,
  relatorioAtivosTexto,
  type ResultadoImportacaoAtivos,
} from '@/components/equipamentos/importacaoAtivos'
import { imprimirEtiquetas } from '@/components/equipamentos/EtiquetaQR'
import {
  listarAtivos,
  criarAtivo,
  atualizarAtivo,
  listarCategorias,
  listarLotes,
  criarLote,
  atualizarLote,
  registrarEvento,
} from '@/services/equipamentos'
import { listarObras as listarObrasSvc } from '@/services/obras'
import {
  CLASSES_INFO,
  ORIGENS,
  STATUS_ATIVO,
  type Ativo,
  type ClasseAtivo,
  type OrigemAtivo,
  type StatusAtivo,
} from '@/types/equipamentos'
import type { Categoria } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

const CLASSES: ClasseAtivo[] = ['A', 'B', 'C', 'D']

export function AbaAtivos() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { papel } = usePerfis()
  const podeBaixa = podeBaixaExclusao(papel, usuario?.email)
  const [baixaAlvo, setBaixaAlvo] = useState<Ativo | null>(null)
  const [baixaTipo, setBaixaTipo] = useState<TipoBaixaExclusao>('baixa')
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [lotes, setLotes] = useState<import('@/types/equipamentos').AtivoLote[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroClasse, setFiltroClasse] = useState<ClasseAtivo | ''>('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [ficha, setFicha] = useState<Ativo | null>(null)
  const [dialogNovo, setDialogNovo] = useState(false)
  const [dialogLote, setDialogLote] = useState(false)
  const [dialogImportar, setDialogImportar] = useState(false)
  const [importResult, setImportResult] = useState<ResultadoImportacaoAtivos | null>(null)
  const [importando, setImportando] = useState(false)
  const inputArquivo = useRef<HTMLInputElement>(null)

  async function recarregar() {
    setCarregando(true)
    try {
      const [a, l, c, o] = await Promise.all([
        listarAtivos(),
        listarLotes(),
        listarCategorias(),
        listarObrasSvc(),
      ])
      setAtivos(a)
      setLotes(l)
      setCategorias(c)
      setObras(o)
    } catch (e) {
      toast({
        title: 'Erro ao carregar ativos.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    recarregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return ativos.filter((a) => {
      // Baixados/excluídos saem da lista (o histórico permanece na ficha/auditoria)
      if (a.deletado || a.status === 'Baixado') return false
      if (filtroClasse && a.classe !== filtroClasse) return false
      if (!q) return true
      return [
        a.codigo_caf,
        a.descricao,
        a.fabricante,
        a.modelo,
        a.numero_serie,
        a.placa,
        a.responsavel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [ativos, busca, filtroClasse])

  // Ativos visíveis nos botões de classe (mesma regra da lista: sem baixados/excluídos)
  const ativosNaoBaixados = useMemo(
    () => ativos.filter((a) => !a.deletado && a.status !== 'Baixado'),
    [ativos],
  )
  const contagemPorClasse = useMemo(() => {
    const m: Partial<Record<ClasseAtivo, number>> = {}
    for (const a of ativosNaoBaixados) m[a.classe] = (m[a.classe] ?? 0) + 1
    return m
  }, [ativosNaoBaixados])

  function urlFicha(a: Ativo) {
    return `${window.location.origin}/equipamentos?ativo=${a.id}`
  }

  async function aoSalvarAtivo(form: Record<string, unknown>, id?: string) {
    try {
      if (id) {
        await atualizarAtivo(id, form)
      } else {
        const criado = await criarAtivo(form)
        await registrarEvento({
          ativo: criado.id,
          tipo: 'Cadastro',
          para: 'Disponível',
          detalhe: `Cadastrado (${criado.classe} — ${criado.origem})`,
          usuario: usuario?.name || '—',
        })
      }
      toast({ title: id ? 'Ativo atualizado.' : 'Ativo cadastrado.' })
      setDialogNovo(false)
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar ativo.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  async function aoImportarArquivo(file: File) {
    setImportando(true)
    try {
      const r = await importarAtivosPlanilha(file)
      setImportResult(r)
    } catch (e) {
      toast({
        title: 'Não foi possível ler a planilha.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setImportando(false)
    }
  }

  async function confirmarImportacao() {
    if (!importResult) return
    setImportando(true)
    let ok = 0
    try {
      for (const reg of importResult.registros) {
        const corpo: Record<string, unknown> = {
          descricao: reg.descricao,
          codigo_caf: reg.codigo_caf,
          numero_serie: reg.numero_serie,
          chassi: reg.chassi,
          fabricante: reg.fabricante,
          modelo: reg.modelo,
          potencia: reg.potencia,
          tensao: reg.tensao,
          corrente: reg.corrente,
          frequencia: reg.frequencia,
          rotacao: reg.rotacao,
          cilindrada: reg.cilindrada,
          ano: reg.ano ? Number(reg.ano) : null,
          dispositivos_seguranca: reg.dispositivos_seguranca,
          responsavel: reg.responsavel,
          classe: reg.classe as ClasseAtivo,
          origem: 'Próprio' as OrigemAtivo,
          status: 'Disponível' as StatusAtivo,
          criticidade: '',
          bloqueado: false,
          deletado: false,
          horimetro: 0,
          odometro: 0,
        }
        const criado = await criarAtivo(corpo)
        await registrarEvento({
          ativo: criado.id,
          tipo: 'Cadastro',
          para: 'Disponível',
          detalhe: 'Importado da planilha de inventário',
          usuario: usuario?.name || '—',
        })
        ok++
      }
      toast({ title: `${ok} ativo(s) importado(s).` })
      setDialogImportar(false)
      setImportResult(null)
      recarregar()
    } catch (e) {
      toast({
        title: `Erro ao importar (${ok} gravados antes).`,
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setImportando(false)
    }
  }

  async function salvarLote(form: {
    nome: string
    obra: string
    quantidade: number
    unidade: string
    ajuste?: number
    justificativa?: string
    id?: string
  }) {
    try {
      if (form.id) {
        const anterior = lotes.find((l) => l.id === form.id)
        await atualizarLote(form.id, {
          nome: form.nome,
          obra: form.obra,
          quantidade: form.quantidade,
          unidade: form.unidade,
        })
        if (anterior && anterior.quantidade !== form.quantidade) {
          await registrarEvento({
            lote: form.id,
            tipo: 'Ajuste',
            de: String(anterior.quantidade),
            para: String(form.quantidade),
            detalhe: form.justificativa || 'Ajuste de quantidade do lote',
            usuario: usuario?.name || '—',
          })
        }
      } else {
        await criarLote({
          nome: form.nome,
          obra: form.obra,
          quantidade: form.quantidade,
          unidade: form.unidade,
        })
        await registrarEvento({
          lote: '',
          tipo: 'Cadastro',
          para: String(form.quantidade),
          detalhe: `Lote "${form.nome}" criado com ${form.quantidade} ${form.unidade}`,
          usuario: usuario?.name || '—',
        })
      }
      toast({ title: 'Lote salvo.' })
      setDialogLote(false)
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar lote.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-4">
      {/* Barra de ações */}
      <div className="flex flex-wrap items-center gap-2">
        <Button className="min-h-11" onClick={() => setDialogNovo(true)}>
          + Novo ativo
        </Button>
        <Button variant="outline" className="min-h-11" onClick={() => setDialogLote(true)}>
          + Lote (classe A)
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setImportResult(null)
            setDialogImportar(true)
          }}
        >
          Importar planilha
        </Button>
        <Button variant="outline" className="min-h-11" onClick={() => baixarModeloAtivos()}>
          Baixar modelo
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={selecionados.size === 0}
          onClick={() => {
            const esc = ativos.filter((a) => selecionados.has(a.id))
            imprimirEtiquetas(esc, urlFicha, 'Planner Engenharia')
          }}
        >
          Imprimir etiquetas ({selecionados.size})
        </Button>
      </div>

      {/* Busca + filtro */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className={inputCls}
          placeholder="Buscar por CAF, descrição, série, placa…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar ativos"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por classe">
          <button
            type="button"
            aria-pressed={filtroClasse === ''}
            onClick={() => setFiltroClasse('')}
            title="Mostrar equipamentos de todas as classes"
            className={cn(
              'min-h-11 rounded-md border px-3 text-sm font-medium',
              filtroClasse === ''
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-slate-300 bg-white text-slate-700',
            )}
          >
            Todas ({ativosNaoBaixados.length})
          </button>
          {CLASSES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={filtroClasse === c}
              onClick={() => setFiltroClasse(c)}
              title={CLASSES_INFO[c].desc}
              className={cn(
                'min-h-11 rounded-md border px-3 text-sm font-medium',
                filtroClasse === c
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700',
              )}
            >
              {c} ({contagemPorClasse[c] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {carregando ? (
        <Carregando />
      ) : filtrados.length === 0 ? (
        <Vazio>
          Nenhum ativo encontrado. Cadastre o primeiro ou importe a planilha de inventário.
        </Vazio>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtrados.map((a) => (
            <CartaoEquip key={a.id} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="text-left" onClick={() => setFicha(a)}>
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {a.codigo_caf || '(sem CAF)'}
                  </p>
                  <p className="font-semibold leading-tight text-slate-800">{a.descricao}</p>
                </button>
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0 accent-sky-600"
                  aria-label={'Selecionar para etiqueta: ' + a.descricao}
                  checked={selecionados.has(a.id)}
                  onChange={(e) => {
                    const s = new Set(selecionados)
                    if (e.target.checked) s.add(a.id)
                    else s.delete(a.id)
                    setSelecionados(s)
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  Classe {a.classe}
                </span>
                <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-600">
                  {a.origem}
                </span>
                {a.criticidade && (
                  <span className="rounded border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800">
                    Crítico {a.criticidade}
                  </span>
                )}
                <BadgeStatusEquip status={a.status} />
                {a.bloqueado && (
                  <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                    Bloqueado
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {[a.fabricante, a.modelo, a.numero_serie && `S/N ${a.numero_serie}`, a.placa]
                  .filter(Boolean)
                  .join(' · ') || 'Sem detalhes'}
              </p>
              <p className="text-xs text-slate-500">
                {a.obra_expanded ? `Obra: ${a.obra_expanded.nome}` : 'Sem obra'}
                {a.responsavel ? ` · Resp.: ${a.responsavel}` : ''}
              </p>
              <div className="mt-auto flex gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11 flex-1"
                  onClick={() => setFicha(a)}
                >
                  Abrir ficha
                </Button>
                {podeBaixa && a.status !== 'Baixado' && !a.deletado && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      aria-label={'Baixar ativo: ' + a.descricao}
                      onClick={() => {
                        setBaixaAlvo(a)
                        setBaixaTipo('baixa')
                      }}
                    >
                      Baixa
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="min-h-11"
                      aria-label={'Excluir ativo: ' + a.descricao}
                      onClick={() => {
                        setBaixaAlvo(a)
                        setBaixaTipo('exclusao')
                      }}
                    >
                      Excluir
                    </Button>
                  </>
                )}
              </div>
            </CartaoEquip>
          ))}
        </div>
      )}

      {/* Lotes classe A */}
      {lotes.length > 0 && (
        <div>
          <h3 className="mb-2 mt-6 font-semibold text-slate-800">
            Lotes de classe A (controle por quantidade)
          </h3>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {lotes.map((l) => (
              <CartaoEquip key={l.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-800">{l.nome}</p>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-sm font-bold text-white">
                    {l.quantidade} {l.unidade}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Obra: {obras.find((o) => o.id === l.obra)?.nome || '—'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    const ajuste = window.prompt(
                      `Quantidade atual: ${l.quantidade}. Nova quantidade:`,
                    )
                    if (ajuste == null) return
                    const n = parseInt(ajuste, 10)
                    if (isNaN(n) || n < 0) {
                      toast({ title: 'Quantidade inválida.', variant: 'destructive' })
                      return
                    }
                    const just = window.prompt('Justificativa do ajuste (obrigatória):') || ''
                    if (!just.trim()) {
                      toast({ title: 'Ajuste exige justificativa.', variant: 'destructive' })
                      return
                    }
                    salvarLote({
                      id: l.id,
                      nome: l.nome,
                      obra: l.obra,
                      quantidade: n,
                      unidade: l.unidade,
                      justificativa: just,
                    })
                  }}
                >
                  Ajustar quantidade (com justificativa)
                </Button>
              </CartaoEquip>
            ))}
          </div>
        </div>
      )}

      {/* Diálogos */}
      {dialogNovo && (
        <DialogFormAtivo
          categorias={categorias}
          obras={obras}
          onFechar={() => setDialogNovo(false)}
          onSalvar={(f, id) => aoSalvarAtivo(f, id)}
        />
      )}
      {ficha && (
        <FichaAtivo
          ativo={ativos.find((x) => x.id === ficha.id) || ficha}
          aberto={!!ficha}
          onFechar={() => setFicha(null)}
          aoMudar={recarregar}
          urlFicha={urlFicha}
        />
      )}
      {baixaAlvo && (
        <DialogBaixaExclusao
          ativo={baixaAlvo}
          tipo={baixaTipo}
          onFechar={() => setBaixaAlvo(null)}
          aoConcluir={() => {
            setBaixaAlvo(null)
            recarregar()
          }}
        />
      )}

      <Dialog open={dialogLote} onOpenChange={(v) => (!v ? setDialogLote(false) : null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Novo lote (classe A)</DialogTitle>
            <DialogDescription>
              Ferramentas manuais controladas por quantidade por obra.
            </DialogDescription>
          </DialogHeader>
          <FormLote
            obras={obras}
            onCancelar={() => setDialogLote(false)}
            onSalvar={(f) => salvarLote(f)}
          />
        </DialogContent>
      </Dialog>

      {/* Importação */}
      <Dialog open={dialogImportar} onOpenChange={(v) => (!v ? setDialogImportar(false) : null)}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar ativos (XLSX/CSV)</DialogTitle>
            <DialogDescription>
              Planilha "Inventário de Máquinas e Equipamentos" — colunas: nome, nº/chassi, CAF,
              fabricante, modelo, potência, tensão, corrente, frequência, rotação, cilindrada, ano,
              dispositivos de segurança, responsável, classe.
            </DialogDescription>
          </DialogHeader>
          {!importResult ? (
            <div className="space-y-3">
              <Button
                className="min-h-11"
                onClick={() => inputArquivo.current?.click()}
                disabled={importando}
              >
                {importando ? 'Lendo…' : 'Escolher arquivo'}
              </Button>
              <input
                ref={inputArquivo}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                aria-label="Arquivo de planilha de ativos"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) aoImportarArquivo(f)
                  e.target.value = ''
                }}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 text-left">
                    <tr>
                      <th className="p-2">Linha</th>
                      <th className="p-2">Nome</th>
                      <th className="p-2">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.linhas.map((l, i) => (
                      <tr
                        key={i}
                        className={cn(
                          'border-t border-slate-100',
                          l.status === 'erro' && 'bg-red-50',
                          l.status === 'aviso' && 'bg-amber-50',
                        )}
                      >
                        <td className="p-2">{l.linha}</td>
                        <td className="p-2">{l.nome || '—'}</td>
                        <td className="p-2 text-xs">{l.mensagem}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-slate-600">
                {importResult.ok} pronto(s) para gravar · {importResult.erros} com erro ·{' '}
                {importResult.avisos} aviso(s)
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setImportResult(null)}
                >
                  Voltar
                </Button>
                <Button
                  className="min-h-11"
                  disabled={importando || importResult.ok === 0}
                  onClick={confirmarImportacao}
                >
                  {importando ? 'Gravando…' : `Gravar ${importResult.ok} ativo(s)`}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ---------- Formulário de ativo ----------
function DialogFormAtivo({
  categorias,
  obras,
  onFechar,
  onSalvar,
}: {
  categorias: Categoria[]
  obras: Obra[]
  onFechar: () => void
  onSalvar: (form: Record<string, unknown>, id?: string) => void
}) {
  const [f, setF] = useState<Record<string, string>>({
    classe: 'B',
    origem: 'Próprio',
    status: 'Disponível',
    criticidade: '',
  })
  const [erros, setErros] = useState<string[]>([])
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }))

  function salvar() {
    const e: string[] = []
    if (!f.descricao?.trim()) e.push('Descrição é obrigatória.')
    const classe = (f.classe || 'B') as ClasseAtivo
    if (classe !== 'A' && !f.codigo_caf?.trim() && !f.numero_serie?.trim()) {
      e.push('Para classes B, C e D informe o CAF ou o nº de série (serializado).')
    }
    setErros(e)
    if (e.length) return
    const obra = f.obra || ''
    onSalvar(
      {
        ...f,
        ano: f.ano ? Number(f.ano) : null,
        valor_aquisicao: f.valor_aquisicao ? Number(f.valor_aquisicao.replace(',', '.')) : null,
        data_aquisicao: f.data_aquisicao || '',
        obra,
        horimetro: f.horimetro ? Number(f.horimetro) : 0,
        odometro: f.odometro ? Number(f.odometro) : 0,
        criticidade: f.criticidade || '',
        bloqueado: false,
        deletado: false,
        categoria: f.categoria || '',
      },
      f.id,
    )
  }

  return (
    <Dialog open onOpenChange={(v) => (!v ? onFechar() : null)}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{f.id ? 'Editar ativo' : 'Novo ativo'}</DialogTitle>
          <DialogDescription>Campos conforme a ficha de máquinas e equipamentos.</DialogDescription>
        </DialogHeader>
        {erros.length > 0 && (
          <div className="rounded-md bg-red-50 p-2 text-sm text-red-700" role="alert">
            {erros.map((e) => (
              <p key={e}>{e}</p>
            ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Rotulo htmlFor="at-desc">Descrição *</Rotulo>
            <input
              id="at-desc"
              className={inputCls}
              value={f.descricao || ''}
              onChange={(e) => set('descricao', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-classe">Classe *</Rotulo>
            <select
              id="at-classe"
              className={inputCls}
              value={f.classe}
              onChange={(e) => set('classe', e.target.value)}
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  {CLASSES_INFO[c].rotulo}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="at-origem">Origem *</Rotulo>
            <select
              id="at-origem"
              className={inputCls}
              value={f.origem}
              onChange={(e) => set('origem', e.target.value)}
            >
              {ORIGENS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="at-categoria">Categoria</Rotulo>
            <select
              id="at-categoria"
              className={inputCls}
              value={f.categoria || ''}
              onChange={(e) => set('categoria', e.target.value)}
            >
              <option value="">—</option>
              {categorias
                .filter((c) => c.classe === f.classe)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="at-caff">Código patrimonial (CAF)</Rotulo>
            <input
              id="at-caff"
              className={inputCls}
              value={f.codigo_caf || ''}
              onChange={(e) => set('codigo_caf', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-fab">Fabricante</Rotulo>
            <input
              id="at-fab"
              className={inputCls}
              value={f.fabricante || ''}
              onChange={(e) => set('fabricante', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-mod">Modelo</Rotulo>
            <input
              id="at-mod"
              className={inputCls}
              value={f.modelo || ''}
              onChange={(e) => set('modelo', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-serie">Nº série / chassi</Rotulo>
            <input
              id="at-serie"
              className={inputCls}
              value={f.numero_serie || ''}
              onChange={(e) => set('numero_serie', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-placa">Placa</Rotulo>
            <input
              id="at-placa"
              className={inputCls}
              value={f.placa || ''}
              onChange={(e) => set('placa', e.target.value)}
              autoComplete="off"
              maxLength={8}
            />
          </div>
          <div>
            <Rotulo htmlFor="at-ano">Ano</Rotulo>
            <input
              id="at-ano"
              className={inputCls}
              inputMode="numeric"
              value={f.ano || ''}
              onChange={(e) => set('ano', e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-pot">Potência</Rotulo>
            <input
              id="at-pot"
              className={inputCls}
              value={f.potencia || ''}
              onChange={(e) => set('potencia', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-tens">Tensão</Rotulo>
            <input
              id="at-tens"
              className={inputCls}
              value={f.tensao || ''}
              onChange={(e) => set('tensao', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-corr">Corrente</Rotulo>
            <input
              id="at-corr"
              className={inputCls}
              value={f.corrente || ''}
              onChange={(e) => set('corrente', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-freq">Frequência</Rotulo>
            <input
              id="at-freq"
              className={inputCls}
              value={f.frequencia || ''}
              onChange={(e) => set('frequencia', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-rot">Rotação</Rotulo>
            <input
              id="at-rot"
              className={inputCls}
              value={f.rotacao || ''}
              onChange={(e) => set('rotacao', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-cil">Cilindrada</Rotulo>
            <input
              id="at-cil"
              className={inputCls}
              value={f.cilindrada || ''}
              onChange={(e) => set('cilindrada', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2">
            <Rotulo htmlFor="at-disp">Dispositivos de segurança</Rotulo>
            <input
              id="at-disp"
              className={inputCls}
              value={f.dispositivos_seguranca || ''}
              onChange={(e) => set('dispositivos_seguranca', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-valor">Valor de aquisição (R$)</Rotulo>
            <input
              id="at-valor"
              className={inputCls}
              inputMode="decimal"
              value={f.valor_aquisicao || ''}
              onChange={(e) => set('valor_aquisicao', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-data">Data de aquisição</Rotulo>
            <input
              id="at-data"
              type="date"
              className={inputCls}
              value={f.data_aquisicao || ''}
              onChange={(e) => set('data_aquisicao', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-nf">Nota fiscal</Rotulo>
            <input
              id="at-nf"
              className={inputCls}
              value={f.nota_fiscal || ''}
              onChange={(e) => set('nota_fiscal', e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="at-crit">Criticidade</Rotulo>
            <select
              id="at-crit"
              className={inputCls}
              value={f.criticidade || ''}
              onChange={(e) => set('criticidade', e.target.value)}
            >
              <option value="">—</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </div>
          <div>
            <Rotulo htmlFor="at-obra">Localização atual (obra)</Rotulo>
            <select
              id="at-obra"
              className={inputCls}
              value={f.obra || ''}
              onChange={(e) => set('obra', e.target.value)}
            >
              <option value="">—</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo} — {o.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="at-resp">Responsável atual</Rotulo>
            <input
              id="at-resp"
              className={inputCls}
              value={f.responsavel || ''}
              onChange={(e) => set('responsavel', e.target.value)}
              autoComplete="off"
            />
          </div>
          {f.classe === 'D' && (
            <>
              <div>
                <Rotulo htmlFor="at-hor">Horímetro (h)</Rotulo>
                <input
                  id="at-hor"
                  className={inputCls}
                  inputMode="decimal"
                  value={f.horimetro || ''}
                  onChange={(e) => set('horimetro', e.target.value.replace(',', '.'))}
                  autoComplete="off"
                />
              </div>
              <div>
                <Rotulo htmlFor="at-odo">Odômetro (km)</Rotulo>
                <input
                  id="at-odo"
                  className={inputCls}
                  inputMode="decimal"
                  value={f.odometro || ''}
                  onChange={(e) => set('odometro', e.target.value.replace(',', '.'))}
                  autoComplete="off"
                />
              </div>
            </>
          )}
          <div>
            <Rotulo htmlFor="at-status">Status</Rotulo>
            <select
              id="at-status"
              className={inputCls}
              value={f.status}
              onChange={(e) => set('status', e.target.value)}
            >
              {STATUS_ATIVO.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" className="min-h-11" onClick={onFechar}>
            Cancelar
          </Button>
          <Button className="min-h-11" onClick={salvar}>
            Salvar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function FormLote({
  obras,
  onCancelar,
  onSalvar,
}: {
  obras: Obra[]
  onCancelar: () => void
  onSalvar: (f: { nome: string; obra: string; quantidade: number; unidade: string }) => void
}) {
  const [nome, setNome] = useState('')
  const [obra, setObra] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [unidade, setUnidade] = useState('un')
  const erro = !nome.trim() || !(parseInt(quantidade, 10) > 0)
  return (
    <div className="space-y-3">
      <div>
        <Rotulo htmlFor="lt-nome">Nome do lote *</Rotulo>
        <input
          id="lt-nome"
          className={inputCls}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ex.: Pás — obra X"
          autoComplete="off"
        />
      </div>
      <div>
        <Rotulo htmlFor="lt-obra">Obra *</Rotulo>
        <select
          id="lt-obra"
          className={inputCls}
          value={obra}
          onChange={(e) => setObra(e.target.value)}
        >
          <option value="">Selecione…</option>
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.codigo} — {o.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Rotulo htmlFor="lt-qtd">Quantidade *</Rotulo>
          <input
            id="lt-qtd"
            className={inputCls}
            inputMode="numeric"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div>
          <Rotulo htmlFor="lt-un">Unidade</Rotulo>
          <input
            id="lt-un"
            className={inputCls}
            value={unidade}
            onChange={(e) => setUnidade(e.target.value)}
            autoComplete="off"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" className="min-h-11" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button
          className="min-h-11"
          disabled={erro || !obra}
          onClick={() =>
            onSalvar({ nome: nome.trim(), obra, quantidade: parseInt(quantidade, 10), unidade })
          }
        >
          Salvar lote
        </Button>
      </div>
    </div>
  )
}
