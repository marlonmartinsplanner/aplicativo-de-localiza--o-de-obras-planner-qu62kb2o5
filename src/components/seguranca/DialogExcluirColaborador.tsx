// Confirmação de EXCLUSÃO de colaborador do SST — usa window.confirm (padrão já
// adotado nas abas SST/Terceirizados) e informa quantos registros (EPI, termos,
// ASO, atestados, PT) ficarão órfãos, contados antes via contarVinculosColaborador.
import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { contarVinculosColaborador, excluirColaboradorSst } from '@/services/seguranca'
import type { ColaboradorSst } from '@/types/seguranca'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  colaborador: ColaboradorSst | null
  onExcluido: () => void
}

export function DialogExcluirColaborador({ open, onOpenChange, colaborador, onExcluido }: Props) {
  const { toast } = useToast()
  const [vinculos, setVinculos] = useState<number | null>(null)
  const [excluindo, setExcluindo] = useState(false)

  useEffect(() => {
    setVinculos(null)
    if (!open || !colaborador) return
    let ativo = true
    contarVinculosColaborador(colaborador.id)
      .then((n) => {
        if (ativo) setVinculos(n)
      })
      .catch(() => {
        if (ativo) setVinculos(0)
      })
    return () => {
      ativo = false
    }
  }, [open, colaborador])

  async function confirmar() {
    if (!colaborador) return
    setExcluindo(true)
    try {
      await excluirColaboradorSst(colaborador.id)
      toast({ title: `${colaborador.nome} excluído.` })
      onExcluido()
      onOpenChange(false)
    } catch {
      toast({
        title: 'Erro ao excluir',
        description:
          'Não foi possível excluir o colaborador. Verifique sua alçada em Segurança do Trabalho.',
        variant: 'destructive',
      })
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle>Excluir colaborador</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-slate-700">
          Excluir <strong>{colaborador?.nome}</strong> do cadastro de colaboradores?
        </p>
        {vinculos !== null && vinculos > 0 && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Este colaborador tem <strong>{vinculos}</strong> registro(s) vinculado(s) — entregas de
            EPI, termos, ASO, atestados e PTs. Eles ficarão sem o colaborador de origem e podem
            deixar de ser exibidos nas respectivas telas.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={excluindo}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={confirmar}
            disabled={excluindo || vinculos === null}
          >
            {excluindo ? 'Excluindo…' : 'Excluir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
