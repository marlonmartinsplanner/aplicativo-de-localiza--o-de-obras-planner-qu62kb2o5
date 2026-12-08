// Diálogo de importação do efetivo diário via planilha
// (mesmo padrão do DialogImportacaoMateriais do Almoxarifado).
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
import {
  baixarModeloEfetivo,
  lerPlanilhaEfetivo,
  processarLinhasEfetivo,
  type ResultadoImportacaoEfetivo,
} from './importacaoEfetivo'
import type { ItemEfetivo } from '@/types/seguranca'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Itens válidos lidos da planilha — a aba decide o que fazer com eles. */
  onImportados: (itens: ItemEfetivo[]) => void
}

export function DialogImportacaoEfetivo({ open, onOpenChange, onImportados }: Props) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [processando, setProcessando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacaoEfetivo | null>(null)
  const [aplicados, setAplicados] = useState(false)

  function resetar() {
    setArquivo(null)
    setResultado(null)
    setAplicados(false)
  }

  async function selecionar(f: File | null) {
    setArquivo(f)
    setResultado(null)
    setAplicados(false)
    if (!f) return
    try {
      const linhas = await lerPlanilhaEfetivo(f)
      const { validos, erros } = processarLinhasEfetivo(linhas)
      setResultado({
        itens: validos,
        erros,
        totalLinhas: linhas.length,
      })
      if (!linhas.length) {
        toast({ title: 'A planilha não tem linhas de dados.', variant: 'destructive' })
      }
    } catch (e) {
      toast({
        title: 'Erro ao ler a planilha.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  async function confirmar() {
    if (!resultado?.itens.length) return
    setProcessando(true)
    try {
      onImportados(resultado.itens)
      setAplicados(true)
      toast({
        title: `${resultado.itens.length} função(ões) carregada(s) no formulário.`,
        description: 'Confira os valores e salve o apontamento.',
      })
      onOpenChange(false)
    } finally {
      setProcessando(false)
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar efetivo por planilha</DialogTitle>
          <DialogDescription>
            Baixe o modelo, preencha função, própria, terceiro e horas, e envie um arquivo Excel
            (.xlsx) ou CSV. Os itens entram no formulário do apontamento aberto — para aplicar,
            salve o apontamento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Button type="button" variant="outline" className="h-11" onClick={baixarModeloEfetivo}>
            Modelo de planilha
          </Button>

          <div>
            <Label htmlFor="imp-efet-arquivo">Arquivo da planilha</Label>
            <Input
              id="imp-efet-arquivo"
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="mt-1"
              onChange={(e) => void selecionar(e.target.files?.[0] ?? null)}
            />
          </div>

          {arquivo && resultado && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium text-slate-900">
                {resultado.itens.length} linha(s) prontas para importar
                {resultado.totalLinhas > 0 &&
                  ` (de ${resultado.totalLinhas} lida(s) em ${arquivo.name})`}
              </p>
              {resultado.erros.length > 0 && (
                <div className="mt-2 max-h-40 overflow-y-auto">
                  <p className="font-medium text-red-700">Erros ({resultado.erros.length}):</p>
                  <ul className="list-disc pl-5 text-red-700">
                    {resultado.erros.map((e, i) => (
                      <li key={i}>
                        Linha {e.linha}: {e.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {aplicados && (
                <p className="mt-2 text-green-700">
                  {resultado.itens.length} item(ns) carregado(s) no formulário.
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
            disabled={!resultado?.itens.length || processando}
            onClick={() => void confirmar()}
          >
            {processando ? 'Importando…' : 'Importar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
