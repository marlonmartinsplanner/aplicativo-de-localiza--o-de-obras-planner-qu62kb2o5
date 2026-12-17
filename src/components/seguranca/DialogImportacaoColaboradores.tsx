// Diálogo de importação de COLABORADORES do SST via planilha — espelho do
// DialogImportacaoMateriais do Almoxarifado: modelo baixável, leitura/validação
// no cliente e gravação em loop via criarColaboradorSst. Linhas com problema
// são listadas e NÃO travam o resto da importação.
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
import { criarColaboradorSst } from '@/services/seguranca'
import {
  baixarModeloColaboradores,
  importarColaboradores,
  lerPlanilhaColaboradores,
  processarLinhasColaboradores,
  type ColaboradorValido,
} from './importacaoColaboradores'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  onImportados: () => void
  funcoes: { id: string; nome: string }[]
  empresas: { id: string; nome: string }[]
  obras: { id: string; nome: string }[]
}

export function DialogImportacaoColaboradores({
  open,
  onOpenChange,
  onImportados,
  funcoes,
  empresas,
  obras,
}: Props) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [processando, setProcessando] = useState(false)
  const [validos, setValidos] = useState<ColaboradorValido[] | null>(null)
  const [erros, setErros] = useState<{ linha: number; motivo: string }[]>([])
  const [importados, setImportados] = useState(0)
  const [problemas, setProblemas] = useState<{ linha: number; motivo: string }[]>([])

  function resetar() {
    setArquivo(null)
    setValidos(null)
    setErros([])
    setImportados(0)
    setProblemas([])
    if (inputRef.current) inputRef.current.value = ''
  }

  async function selecionar(f: File | null) {
    setArquivo(f)
    setValidos(null)
    setErros([])
    setImportados(0)
    setProblemas([])
    if (!f) return
    try {
      const linhas = await lerPlanilhaColaboradores(f)
      const res = processarLinhasColaboradores(linhas)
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
    try {
      const res = await importarColaboradores(
        validos,
        { funcoes, empresas, obras },
        async (dados) => criarColaboradorSst(dados as never),
      )
      setImportados(res.importados)
      setProblemas(res.problemas)
      if (res.importados > 0) {
        toast({
          title: `${res.importados} colaborador(es) importado(s).`,
          description:
            res.problemas.length > 0
              ? `${res.problemas.length} linha(s) com problema — veja a lista no diálogo.`
              : undefined,
        })
        onImportados()
      }
      if (res.importados === 0) {
        toast({
          title: 'Nada importado — verifique os problemas listados.',
          variant: 'destructive',
        })
      }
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
          <DialogTitle>Importar colaboradores por planilha</DialogTitle>
          <DialogDescription>
            Baixe o modelo, preencha e envie um arquivo Excel (.xlsx) ou CSV.
            <br />
            Função e Obra devem existir no cadastro (busca pelo nome exato). Situação aceita: Ativo,
            Afastado, Férias, Desligado (vazio = Ativo).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => baixarModeloColaboradores(obras)}
          >
            Modelo de planilha
          </Button>

          <div>
            <Label htmlFor="imp-col-arquivo">Arquivo da planilha</Label>
            <Input
              id="imp-col-arquivo"
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="mt-1"
              onChange={(e) => void selecionar(e.target.files?.[0] ?? null)}
            />
          </div>

          {arquivo && validos && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium text-slate-900">
                {validos.length} linha(s) prontas para importar
              </p>
              {erros.length > 0 && (
                <div className="mt-2 max-h-40 overflow-y-auto">
                  <p className="font-medium text-red-700">Erros na leitura ({erros.length}):</p>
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
                <p className="mt-2 font-medium text-green-700">
                  {importados} colaborador(es) criado(s).
                </p>
              )}
              {problemas.length > 0 && (
                <div className="mt-2 max-h-40 overflow-y-auto">
                  <p className="font-medium text-red-700">
                    Problemas na gravação ({problemas.length}):
                  </p>
                  <ul className="list-disc pl-5 text-red-700">
                    {problemas.map((p, i) => (
                      <li key={i}>
                        Linha {p.linha}: {p.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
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
