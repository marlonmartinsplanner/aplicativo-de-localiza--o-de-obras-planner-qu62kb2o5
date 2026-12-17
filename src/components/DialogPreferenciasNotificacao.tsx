/** Diálogo "Preferências de notificação" do usuário logado.
 *  Matriz evento × canal (Sino no app / E-mail). Grava na coleção
 *  notificacao_preferencias via services/preferenciasNotificacao. */
import { useEffect, useState } from 'react'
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
import { Switch } from '@/components/ui/switch'
import {
  EVENTOS_NOTIFICACAO,
  carregarPreferencias,
  preferenciasPadrao,
  salvarPreferencias,
  type CampoPreferencia,
  type Preferencias,
} from '@/services/preferenciasNotificacao'

interface Props {
  aberto: boolean
  onOpenChange: (v: boolean) => void
}

export default function DialogPreferenciasNotificacao({ aberto, onOpenChange }: Props) {
  const [valores, setValores] = useState<Preferencias>(preferenciasPadrao())
  const [idLinha, setIdLinha] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    let vivo = true
    setCarregando(true)
    carregarPreferencias()
      .then((r) => {
        if (!vivo) return
        setValores(r.valores)
        setIdLinha(r.id)
      })
      .catch((e) => {
        if (!vivo) return
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar as preferências',
          description: String((e as Error).message || e),
        })
      })
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [aberto])

  const alternar = (campo: CampoPreferencia, ligado: boolean) =>
    setValores((v) => ({ ...v, [campo]: ligado }))

  const salvar = async () => {
    setSalvando(true)
    try {
      const id = await salvarPreferencias(valores, idLinha)
      setIdLinha(id)
      toast({
        title: 'Preferências salvas',
        description: 'Suas preferências de notificação foram atualizadas.',
      })
      onOpenChange(false)
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar as preferências',
        description: String((e as Error).message || e),
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Preferências de notificação</DialogTitle>
          <DialogDescription>
            Vale para o usuário logado. Escolha, para cada evento, se quer receber aviso no sino (no
            app) e/ou por e-mail.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void salvar()
          }}
          className="grid gap-3"
        >
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-3 text-sm">
            <span className="text-xs font-semibold uppercase text-slate-500">Evento</span>
            <span className="text-center text-xs font-semibold uppercase text-slate-500">
              Sino (no app)
            </span>
            <span className="text-center text-xs font-semibold uppercase text-slate-500">
              E-mail
            </span>
            {EVENTOS_NOTIFICACAO.map((ev) => {
              const campoSino = `${ev.chave}_sino` as CampoPreferencia
              const campoEmail = `${ev.chave}_email` as CampoPreferencia
              return (
                <div key={ev.chave} className="contents">
                  <span id={`pref-${ev.chave}`} className="text-slate-800 dark:text-slate-100">
                    {ev.rotulo}
                  </span>
                  <span className="flex justify-center">
                    <Switch
                      aria-labelledby={`pref-${ev.chave}`}
                      aria-label={`${ev.rotulo} — sino (no app)`}
                      checked={valores[campoSino]}
                      disabled={carregando || salvando}
                      onCheckedChange={(v) => alternar(campoSino, v)}
                    />
                  </span>
                  <span className="flex justify-center">
                    <Switch
                      aria-labelledby={`pref-${ev.chave}`}
                      aria-label={`${ev.rotulo} — e-mail`}
                      checked={valores[campoEmail]}
                      disabled={carregando || salvando}
                      onCheckedChange={(v) => alternar(campoEmail, v)}
                    />
                  </span>
                </div>
              )
            })}
          </div>
          <DialogFooter className="mt-2 gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={carregando || salvando}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
