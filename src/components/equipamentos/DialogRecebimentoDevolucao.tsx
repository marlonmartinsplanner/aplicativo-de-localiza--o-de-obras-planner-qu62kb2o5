// Diálogo de recebimento e devolução de locação: foto do horímetro, estado
// (checklist), documento assinado e observações — grava via atualizarContrato
// (FormData) e registrarDevolucaoLocacao.
import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ALTURA_CAMPO, inputCls, Rotulo } from './uiEquip'
import {
  EditorChecklistLoc,
  itensRecebimentoPadrao,
  itensDevolucaoPadrao,
  type ItemCheckLoc,
} from './EditorChecklistLoc'
import type { ContratoLocacao } from '@/types/equipamentos'

export interface ResultMovto {
  foto_horimetro: File | null
  documento: File | null
  checklist: ItemCheckLoc[]
  observacoes: string
}

export function DialogRecebimentoDevolucao({
  aberto,
  onOpenChange,
  tipo, // 'recebimento' | 'devolucao'
  contrato,
  aoConfirmar,
  salvando,
  erro,
}: {
  aberto: boolean
  onOpenChange: (a: boolean) => void
  tipo: 'recebimento' | 'devolucao'
  contrato: ContratoLocacao | null
  aoConfirmar: (r: ResultMovto) => void
  salvando?: boolean
  erro?: string | null
}) {
  const [foto, setFoto] = useState<File | null>(null)
  const [doc, setDoc] = useState<File | null>(null)
  const [obs, setObs] = useState('')
  const [itens, setItens] = useState<ItemCheckLoc[]>([])
  const refInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (aberto) {
      setFoto(null)
      setDoc(null)
      setObs('')
      setItens(tipo === 'recebimento' ? itensRecebimentoPadrao() : itensDevolucaoPadrao())
      // foco no primeiro campo (acessibilidade)
      setTimeout(() => refInput.current?.focus(), 80)
    }
  }, [aberto, tipo])

  const isDev = tipo === 'devolucao'
  const titulo = isDev ? 'Devolução ao locador' : 'Recebimento do equipamento'
  const desc = isDev
    ? 'Registre foto do horímetro, estado do equipamento e documento assinado de devolução.'
    : 'Registre foto do horímetro, estado do equipamento e documento assinado de recebimento.'

  const confirmar = () => {
    if (!contrato) return
    aoConfirmar({ foto_horimetro: foto, documento: doc, checklist: itens, observacoes: obs })
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <span className="font-medium">{contrato?.numero || 'Contrato'}</span> —{' '}
            {contrato?.locador || '—'} · {contrato?.descricao_equipamento || '—'}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor={`mv-foto-${tipo}`}>Foto do horímetro (obrigatória)</Rotulo>
              <input
                ref={refInput}
                id={`mv-foto-${tipo}`}
                type="file"
                accept="image/*"
                capture="environment"
                className={`${inputCls} ${ALTURA_CAMPO} py-1.5`}
                onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
              />
            </div>
            <div>
              <Rotulo htmlFor={`mv-doc-${tipo}`}>Documento assinado (PDF/imagem)</Rotulo>
              <input
                id={`mv-doc-${tipo}`}
                type="file"
                accept="application/pdf,image/*"
                className={`${inputCls} ${ALTURA_CAMPO} py-1.5`}
                onChange={(e) => setDoc(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          <EditorChecklistLoc
            titulo={isDev ? 'Checklist de devolução' : 'Checklist de recebimento'}
            itens={itens}
            aoMudar={setItens}
          />

          <div>
            <Rotulo htmlFor={`mv-obs-${tipo}`}>Observações</Rotulo>
            <textarea
              id={`mv-obs-${tipo}`}
              className={`${inputCls} ${ALTURA_CAMPO}`}
              rows={3}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder={
                isDev
                  ? 'Danos, combustível na devolução, pendências…'
                  : 'Avarias, acessórios que faltam, condições na entrega…'
              }
            />
          </div>

          {erro && (
            <p
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
              role="alert"
            >
              {erro}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={confirmar}
            disabled={salvando || !foto}
            className="bg-[#2196d3] text-white hover:bg-[#1b83bb]"
          >
            {salvando ? 'Gravando…' : isDev ? 'Confirmar devolução' : 'Confirmar recebimento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
