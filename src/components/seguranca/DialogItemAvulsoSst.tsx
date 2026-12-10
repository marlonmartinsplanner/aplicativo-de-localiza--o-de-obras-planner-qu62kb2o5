// Diálogo "Adicionar item avulso" da inspeção de canteiro (FOR-SST-08): cria
// o item NO CATÁLOGO do banco (coleção sst_cat_inspecoes_itens) — o código
// SST-NNN é atribuído pelo hook sst.pb.js no servidor, à prova de duplo
// clique — e devolve o item gravado para a AbaInspecoes inserir no checklist
// da inspeção em edição. Ao menos a descrição é obrigatória; a área vem
// sugerida com a área atual do checklist. Gate de alçada fica no chamador
// (botão desabilitado sem podeGravar('Segurança')).

import { useEffect, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  criarItemAvulsoCatalogoSst,
  type DadosItemAvulsoSst,
  type ItemCatalogoSst,
} from '@/services/catalogoSst'
import { inputCls } from './uiSst'

export default function DialogItemAvulsoSst({
  aberto,
  onAbrirMudou,
  areas,
  areaSugerida,
  criadoPor,
  aoCriar,
}: {
  aberto: boolean
  onAbrirMudou: (aberto: boolean) => void
  /** áreas disponíveis no catálogo (normalizadas, '01'…'24') */
  areas: string[]
  /** área sugerida — a área atual selecionada no checklist */
  areaSugerida?: string
  criadoPor: string
  aoCriar: (dados: DadosItemAvulsoSst) => Promise<ItemCatalogoSst>
}) {
  const [descricao, setDescricao] = useState('')
  const [afericao, setAfericao] = useState('')
  const [criterio, setCriterio] = useState('')
  const [referencia, setReferencia] = useState('')
  const [area, setArea] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Ao abrir, limpa e sugere a área atual do checklist.
  useEffect(() => {
    if (aberto) {
      setDescricao('')
      setAfericao('')
      setCriterio('')
      setReferencia('')
      setArea(areaSugerida || '')
    }
  }, [aberto, areaSugerida])

  async function salvar() {
    if (!descricao.trim()) {
      toast({ title: 'Descreva o requisito do item', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const novo = await aoCriar({
        descricao: descricao.trim(),
        area: area || '',
        afericao: afericao.trim() || undefined,
        criterio: criterio.trim() || undefined,
        referencia: referencia.trim() || undefined,
      })
      toast({
        title: `Item ${novo.codigo} cadastrado no catálogo`,
        description: 'Já aparece no combobox de itens SST.',
      })
      onAbrirMudou(false)
    } catch (e) {
      toast({
        title: 'Erro ao cadastrar o item avulso',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onAbrirMudou}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto border-slate-200 bg-white">
        <DialogHeader>
          <DialogTitle>Adicionar item avulso ao catálogo SST</DialogTitle>
          <DialogDescription>
            O item é gravado no catálogo do banco com o próximo código SST livre da sequência e já
            entra no checklist desta inspeção. Pelo menos a descrição é obrigatória.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label
              htmlFor="avulso-descricao"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Requisito / descrição *
            </label>
            <Textarea
              id="avulso-descricao"
              className={inputCls}
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Extintores com lacre e carga na validade…"
              autoComplete="off"
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label
                htmlFor="avulso-afericao"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Aferição
              </label>
              <Input
                id="avulso-afericao"
                className={inputCls}
                value={afericao}
                onChange={(e) => setAfericao(e.target.value)}
                placeholder="Como verificar (visual, medição…)"
                autoComplete="off"
              />
            </div>
            <div>
              <label
                htmlFor="avulso-criterio"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Critério
              </label>
              <Input
                id="avulso-criterio"
                className={inputCls}
                value={criterio}
                onChange={(e) => setCriterio(e.target.value)}
                placeholder="Padrão / tolerância aceitável"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label
                htmlFor="avulso-area"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Área
              </label>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger id="avulso-area" className={inputCls}>
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {areas.map((a) => (
                    <SelectItem key={a} value={a}>
                      Área {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label
                htmlFor="avulso-referencia"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Referência normativa
              </label>
              <Input
                id="avulso-referencia"
                className={inputCls}
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="Ex.: NR-23"
                autoComplete="off"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbrirMudou(false)} disabled={salvando}>
            Cancelar
          </Button>
          <Button
            className="bg-emerald-700 hover:bg-emerald-600"
            onClick={() => void salvar()}
            disabled={salvando || !descricao.trim()}
          >
            {salvando ? 'Cadastrando…' : 'Cadastrar item'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
