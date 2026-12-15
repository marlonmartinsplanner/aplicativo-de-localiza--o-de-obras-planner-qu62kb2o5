// Diálogo de importação de materiais via planilha (mesmo padrão do catálogo de Terceirizados).
import { useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { CATEGORIAS_MATERIAL } from '@/types/almoxarifado'
import { criarMaterial } from '@/services/almoxarifado'
import {
  baixarModeloMateriais,
  lerPlanilhaMateriais,
  processarLinhasMateriais,
  type MaterialValido,
} from './importacaoMateriais'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  onImportados: () => void
}

export function DialogImportacaoMateriais({ open, onOpenChange, onImportados }: Props) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [processando, setProcessando] = useState(false)
  const [validos, setValidos] = useState<MaterialValido[] | null>(null)
  const [erros, setErros] = useState<{ linha: number; motivo: string }[]>([])
  const [importados, setImportados] = useState(0)
  const [pulados, setPulados] = useState(0)

  function resetar() {
    setArquivo(null)
    setValidos(null)
    setErros([])
    setImportados(0)
    setPulados(0)
  }

  async function selecionar(f: File | null) {
    setArquivo(f)
    setValidos(null)
    setErros([])
    setImportados(0)
    setPulados(0)
    if (!f) return
    try {
      const linhas = await lerPlanilhaMateriais(f)
      const res = processarLinhasMateriais(linhas)
      setValidos(res.validos)
      setErros(res.erros)
    } catch (e) {
      toast({
        title: 'Erro ao ler a planilha.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  async function confirmar() {
    if (!validos?.length) return
    setProcessando(true)
    let ok = 0
    let pul = 0
    for (const v of validos) {
      try {
        await criarMaterial({
          codigo: v.codigo,
          descricao: v.descricao,
          categoria: v.categoria || 'Outro',
          unidade: v.unidade,
          estoque_minimo: v.estoque_minimo,
          ativo: true,
        })
        ok++
      } catch {
        pul++
      }
    }
    setProcessando(false)
    setImportados(ok)
    setPulados(pul)
    if (ok > 0) {
      toast({ title: `${ok} material(is) importado(s).` })
      onImportados()
    }
    if (ok === 0 && pul === 0) {
      toast({ title: 'Nada importado — verifique os erros listados.', variant: 'destructive' })
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v)
        if (!v) resetar()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar materiais por planilha</DialogTitle>
          <DialogDescription>
            Baixe o modelo, preencha e envie um arquivo Excel (.xlsx) ou CSV.
            <br />
            Categorias aceitas: {CATEGORIAS_MATERIAL.join(', ')}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Button type="button" variant="outline" className="h-11" onClick={baixarModeloMateriais}>
            Modelo de planilha
          </Button>

          <div>
            <Label htmlFor="imp-mat-arquivo">Arquivo da planilha</Label>
            <Input
              id="imp-mat-arquivo"
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="mt-1"
              onChange={(e) => void selecionar(e.target.files?.[0] ?? null)}
            />
          </div>

          {validos && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium text-slate-900">
                {validos.length} linha(s) prontas para importar
              </p>
              {erros.length > 0 && (
                <div className="mt-2 max-h-40 overflow-y-auto">
                  <p className="font-medium text-red-700">Erros ({erros.length}):</p>
                  <ul className="list-disc pl-5 text-red-700">
                    {erros.map((e, i) => (
                      <li key={i}>
                        Linha {e.linha}: {e.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {importados > 0 && (
                <p className="mt-2 text-green-700">
                  {importados} criado(s)
                  {pulados > 0 && `, ${pulados} pulado(s) (erro)`}.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
          <Button
            type="button"
            className="h-11"
            disabled={!validos?.length || processando}
            onClick={() => void confirmar()}
          >
            {processando ? 'Importando…' : 'Importar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
