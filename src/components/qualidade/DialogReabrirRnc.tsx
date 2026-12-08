// Diálogo de reabertura de RNC — justificativa obrigatória.
// A data (reaberta_em), o autor (reaberta_por) e o histórico acumulado
// (reaberturas) são gravados SÓ no SERVIDOR, pelo hook qualidade.pb.js.
import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Rotulo, inputCls } from '@/components/equipamentos/uiEquip'
import { AZUL_QUAL, VERMELHO_NC } from '@/components/qualidade/uiQual'

export function DialogReabrirRnc({
  numero,
  aberto,
  onOpenChange,
  aoConfirmar,
}: {
  numero: string
  aberto: boolean
  onOpenChange: (v: boolean) => void
  aoConfirmar: (justificativa: string) => Promise<void>
}) {
  const [justificativa, setJustificativa] = useState('')
  const [salvando, setSalvando] = useState(false)

  const fechar = (v: boolean) => {
    if (!v) setJustificativa('')
    onOpenChange(v)
  }

  const confirmar = async () => {
    const j = justificativa.trim()
    if (!j) return
    setSalvando(true)
    try {
      await aoConfirmar(j)
      setJustificativa('')
      onOpenChange(false)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reabrir RNC {numero}</DialogTitle>
          <DialogDescription>
            A RNC voltará para o status “Em tratamento”. A justificativa fica registrada no
            histórico da ficha.
          </DialogDescription>
        </DialogHeader>
        <div>
          <Rotulo htmlFor="rnc-reab-just">Justificativa (obrigatória)</Rotulo>
          <textarea
            id="rnc-reab-just"
            className={inputCls}
            rows={4}
            autoFocus
            value={justificativa}
            onChange={(e) => setJustificativa(e.target.value)}
            placeholder="Explique por que a RNC precisa ser reaberta…"
          />
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => fechar(false)}
            disabled={salvando}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!justificativa.trim() || salvando}
            onClick={confirmar}
            className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
            style={{ backgroundColor: salvando ? AZUL_QUAL : VERMELHO_NC }}
          >
            {salvando ? 'Reabrindo…' : 'Confirmar reabertura'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
