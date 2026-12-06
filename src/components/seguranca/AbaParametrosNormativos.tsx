/** AbaParametrosNormativos — tabela editável de parâmetros com fonte/vigência. */
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { criarParamNormativo, listarParamNormativos } from '@/services/seguranca'
import type { ParamNormativo } from '@/types/seguranca'
import { Carregando, inputCls } from './uiSst'

export default function AbaParametrosNormativos() {
  const [params, setParams] = useState<ParamNormativo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [tema, setTema] = useState('')
  const [parametro, setParametro] = useState('')
  const [valor, setValor] = useState('')
  const [unidade, setUnidade] = useState('')
  const [fonte, setFonte] = useState('')
  const [vigencia, setVigencia] = useState('')

  async function carregar() {
    setCarregando(true)
    try {
      setParams(await listarParamNormativos())
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
  }, [])

  function abrirNovo() {
    setEditando(null)
    setTema('')
    setParametro('')
    setValor('')
    setUnidade('')
    setFonte('')
    setVigencia('')
    setAberto(true)
  }

  function abrirEdicao(p: ParamNormativo) {
    setEditando(p.id)
    setTema(p.norma)
    setParametro(p.item)
    setValor(p.valor)
    setUnidade(p.unidade || '')
    setFonte(p.fonte || '')
    setVigencia(p.vigencia_fim?.slice(0, 10) || '')
    setAberto(true)
  }

  async function salvar() {
    if (!tema.trim() || !parametro.trim() || !valor.trim()) {
      toast({ title: 'Tema, parâmetro e valor são obrigatórios', variant: 'destructive' })
      return
    }
    try {
      await criarParamNormativo(
        {
          tema: tema.trim(),
          parametro: parametro.trim(),
          valor: valor.trim(),
          unidade: unidade.trim(),
          fonte: fonte.trim(),
          vigencia: vigencia || '',
        } as never,
        editando,
      )
      toast({ title: editando ? 'Parâmetro atualizado' : 'Parâmetro criado' })
      setAberto(false)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
        Valores normativos devem ser validados pelo responsável técnico de SST.
      </p>
      <Button onClick={abrirNovo} className="bg-blue-700 hover:bg-blue-800">
        + Novo parâmetro
      </Button>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b bg-slate-100 text-left">
              <th className="px-3 py-2">Tema</th>
              <th className="px-3 py-2">Parâmetro</th>
              <th className="px-3 py-2">Valor</th>
              <th className="px-3 py-2">Fonte</th>
              <th className="px-3 py-2">Vigência</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {params.map((p) => (
              <tr key={p.id} className="border-b">
                <td className="px-3 py-2 font-medium text-slate-800">{p.norma}</td>
                <td className="px-3 py-2 text-slate-700">{p.item}</td>
                <td className="px-3 py-2 font-semibold text-slate-900">
                  {p.valor} {p.unidade}
                </td>
                <td className="px-3 py-2 text-xs text-slate-500">{p.fonte || '—'}</td>
                <td className="px-3 py-2 text-xs text-slate-500">
                  {p.vigencia_fim?.slice(0, 10) || '—'}
                </td>
                <td className="px-3 py-2 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => abrirEdicao(p)}
                    className="border-blue-700 text-blue-700"
                  >
                    Editar
                  </Button>
                </td>
              </tr>
            ))}
            {params.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                  Nenhum parâmetro cadastrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar' : 'Novo'} parâmetro normativo</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pn-tema">Tema *</Label>
                <Input
                  id="pn-tema"
                  value={tema}
                  onChange={(e) => setTema(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="pn-param">Parâmetro *</Label>
                <Input
                  id="pn-param"
                  value={parametro}
                  onChange={(e) => setParametro(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pn-valor">Valor *</Label>
                <Input
                  id="pn-valor"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="pn-unid">Unidade</Label>
                <Input
                  id="pn-unid"
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pn-fonte">Fonte (norma/revisão)</Label>
                <Input
                  id="pn-fonte"
                  value={fonte}
                  onChange={(e) => setFonte(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="pn-vig">Vigência</Label>
                <Input
                  id="pn-vig"
                  type="date"
                  value={vigencia}
                  onChange={(e) => setVigencia(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} className="bg-blue-700 hover:bg-blue-800">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
