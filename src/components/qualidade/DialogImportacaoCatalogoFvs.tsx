// Diálogo de importação do catálogo mestre FVS: o usuário anexa a planilha
// oficial (XLSX/CSV), vê a prévia com contagem por bloco e erros por linha,
// e confirma para gravar por UPSERT. Alçada: só quem pode gravar no módulo
// (EDITAR/MODIFICAR) vê o botão — masters Marlon/Carla sempre (padrão do app).
import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  baixarModeloCatalogoFvs,
  importarCatalogoFvs,
  lerPlanilhaCatalogoFvs,
  type PreviaCatalogoFvs,
} from './importacaoCatalogoFvs'

const BLOCOS: { chave: keyof Omit<PreviaCatalogoFvs, 'erros'>; rotulo: string }[] = [
  { chave: 'anomalias', rotulo: 'Anomalias (AN)' },
  { chave: 'origens', rotulo: 'Origens da falha (OF)' },
  { chave: 'sstItens', rotulo: 'Itens de inspeção SST' },
  { chave: 'sstOrigens', rotulo: 'Origens de segurança (OFS)' },
]

export default function DialogImportacaoCatalogoFvs({
  aberto,
  onAbrirMudou,
  aoImportar,
}: {
  aberto: boolean
  onAbrirMudou: (aberto: boolean) => void
  aoImportar: () => void
}) {
  const [previa, setPrevia] = useState<PreviaCatalogoFvs | null>(null)
  const [nomeArquivo, setNomeArquivo] = useState('')
  const [lendo, setLendo] = useState(false)
  const [gravando, setGravando] = useState(false)
  const inputArquivo = useRef<HTMLInputElement>(null)

  function limpar() {
    setPrevia(null)
    setNomeArquivo('')
    if (inputArquivo.current) inputArquivo.current.value = ''
  }

  async function escolherArquivo(file: File | undefined) {
    if (!file) return
    setLendo(true)
    try {
      const p = await lerPlanilhaCatalogoFvs(file)
      const total = p.anomalias.length + p.origens.length + p.sstItens.length + p.sstOrigens.length
      setPrevia(p)
      setNomeArquivo(file.name)
      if (total === 0) {
        toast({
          title: 'Nenhum item reconhecido',
          description:
            'Verifique se é a planilha mestra FVS (códigos AN-, OF-, SST- ou OFS- na primeira coluna).',
          variant: 'destructive',
        })
      }
    } catch (e) {
      toast({
        title: 'Erro ao ler a planilha',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setLendo(false)
    }
  }

  async function confirmar() {
    if (!previa) return
    setGravando(true)
    try {
      const res = await importarCatalogoFvs(previa)
      const criados = Object.values(res).reduce((s, r) => s + r.criados, 0)
      const atualizados = Object.values(res).reduce((s, r) => s + r.atualizados, 0)
      const erros = Object.values(res).flatMap((r) => r.erros)
      toast({
        title: 'Catálogo FVS importado',
        description: `${criados} criado(s), ${atualizados} atualizado(s)${
          erros.length ? `, ${erros.length} com erro` : ''
        }.`,
      })
      if (erros.length > 0) {
        toast({
          title: `${erros.length} linha(s) com erro`,
          description: erros
            .slice(0, 5)
            .map((e) => `linha ${e.linha}: ${e.motivo}`)
            .join(' · '),
          variant: 'destructive',
        })
      }
      limpar()
      onAbrirMudou(false)
      aoImportar()
    } catch (e) {
      toast({
        title: 'Erro ao gravar o catálogo',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setGravando(false)
    }
  }

  const totalItens = previa
    ? previa.anomalias.length +
      previa.origens.length +
      previa.sstItens.length +
      previa.sstOrigens.length
    : 0

  return (
    <Dialog open={aberto} onOpenChange={onAbrirMudou}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto border-slate-200 bg-white">
        <DialogHeader>
          <DialogTitle>Importar catálogo FVS</DialogTitle>
          <DialogDescription>
            Anexe a planilha mestra (XLSX/CSV com códigos AN-, OF-, SST- e OFS-). Códigos já
            cadastrados são ATUALIZADOS; novos são CRIADOS — nada é duplicado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => inputArquivo.current?.click()}
              disabled={lendo || gravando}
            >
              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
              {lendo ? 'Lendo…' : 'Escolher planilha'}
            </Button>
            <input
              ref={inputArquivo}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              aria-label="Arquivo da planilha do catálogo FVS"
              onChange={(e) => void escolherArquivo(e.target.files?.[0])}
            />
            <Button type="button" variant="ghost" onClick={baixarModeloCatalogoFvs}>
              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
              Baixar modelo
            </Button>
            {nomeArquivo && (
              <span className="flex items-center gap-1 text-xs text-slate-600">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                {nomeArquivo}
              </span>
            )}
          </div>

          {previa && (
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="mb-2 text-sm font-semibold text-slate-800">
                Prévia — {totalItens} item(ns) reconhecido(s)
              </p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {BLOCOS.map(({ chave, rotulo }) => (
                  <li key={chave} className="text-sm text-slate-700">
                    {rotulo}: <strong>{previa[chave].length}</strong>
                  </li>
                ))}
              </ul>
              {previa.erros.length > 0 && (
                <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2">
                  <p className="text-xs font-semibold text-amber-800">
                    {previa.erros.length} linha(s) com problema:
                  </p>
                  <ul className="mt-1 max-h-24 overflow-y-auto text-xs text-amber-800">
                    {previa.erros.map((e) => (
                      <li key={`${e.linha}-${e.motivo}`}>
                        linha {e.linha}: {e.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="mt-2 text-xs text-slate-500">
                Itens SST levam a categoria da seção como área (01–18); a referência (ex. NR)
                acompanha quando a coluna existir.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onAbrirMudou(false)} disabled={gravando}>
            Cancelar
          </Button>
          <Button
            className="bg-sky-700 hover:bg-sky-600"
            onClick={() => void confirmar()}
            disabled={!previa || totalItens === 0 || gravando}
          >
            {gravando ? 'Gravando…' : 'Importar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
