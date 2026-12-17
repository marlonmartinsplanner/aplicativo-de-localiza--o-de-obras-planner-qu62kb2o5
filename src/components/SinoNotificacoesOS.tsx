// Sino de notificações de OS (coleção equip_os_notificacoes): comentários
// (hook equip_os_comentarios.pb.js), conclusão de OS (hook
// equip_os_conclusao.pb.js — campo `tipo`, mig 0051) e atribuição de
// responsável (hook equip_os_atribuicao.pb.js, mig 0052) e PLANO DE
// MANUTENÇÃO alterado (hook planos_notificacao.pb.js, mig 0053 — ícone
// Wrench âmbar; plano não tem OS por trás, clique vai à aba Manutenção).
//
// Mostra no Navbar um sino (ícone lucide Bell) com badge de não lidas do
// usuário logado e um popover com as notificações mais recentes: quem agiu,
// número da OS, equipamento, trecho (comentário/resumo) e quando (pt-BR).
// Clicar na notificação marca como lida e navega até a OS (Equipamentos →
// Manutenção, diálogo da OS aberto via ?os=<id>). Botão "marcar todas como
// lidas".
//
// Nova notificação nasce SÓ no servidor (regras de API null na coleção) — o
// navegador só lê e marca `lida = true` (updateRule exige dono + campo lida).
// Sem alçada de edição em Equipamentos o usuário continua lendo suas
// notificações normalmente.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCircle2, Settings, UserPlus, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import useRealtime from '@/hooks/use-realtime'
import {
  listarNotificacoesOS,
  marcarNotificacaoLida,
  quandoBR,
  zerarNaoLidasOS,
  type NotificacaoOS,
} from '@/services/notificacoesOS'
import DialogPreferenciasNotificacao from '@/components/DialogPreferenciasNotificacao'

/** Trecho do comentário para a lista (máx. 90 caracteres). */
function trecho(texto: string | string): string {
  const t = String(texto || '')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length > 90 ? t.slice(0, 90).trimEnd() + '…' : t
}

export default function SinoNotificacoesOS() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [notificacoes, setNotificacoes] = useState<NotificacaoOS[]>([])
  const [carregando, setCarregando] = useState(true)
  const [aberto, setAberto] = useState(false)
  const [prefAberta, setPrefAberta] = useState(false)
  const marcarAposFechar = useRef<Set<string>>(new Set())

  const naoLidas = notificacoes.filter((n) => !n.lida).length

  const recarregar = useCallback(async () => {
    try {
      setNotificacoes(await listarNotificacoesOS(30))
    } catch {
      // silencioso: sem dado, o sino segue sem badge
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  // realtime: nova notificação aparece no sino no instante do comentário
  useRealtime<NotificacaoOS>('equip_os_notificacoes', () => void recarregar())

  /** Ao fechar o popover, grava no servidor as que o usuário abriu/visitou. */
  const aoAbrirMudou = (v: boolean) => {
    setAberto(v)
    if (!v && marcarAposFechar.current.size > 0) {
      const ids = Array.from(marcarAposFechar.current)
      marcarAposFechar.current.clear()
      void Promise.all(ids.map((id) => marcarNotificacaoLida(id).catch(() => undefined))).then(
        recarregar,
      )
    }
  }

  /** Clique na notificação: marca como lida e vai para a OS. */
  const aoClicar = (n: NotificacaoOS) => {
    if (!n.lida) {
      marcarAposFechar.current.add(n.id)
      setNotificacoes((atual) => atual.map((x) => (x.id === n.id ? { ...x, lida: true } : x)))
    }
    setAberto(false)
    // plano não tem diálogo por id — vai para a aba Manutenção (a OS segue
    // abrindo o diálogo quando a notificação tem ?os=)
    if (n.tipo === 'plano') {
      navigate('/equipamentos?aba=manutencao')
      return
    }
    navigate('/equipamentos?os=' + encodeURIComponent(n.os) + '&aba=manutencao')
  }

  /** Zera TODAS as não lidas do usuário (inclusive as além das 30 listadas):
   *  badge some na hora (estado otimista) e o servidor grava `lida = true` em
   *  cada uma (Promise.allSettled — uma falha não derruba o restante). */
  const marcarTodas = async () => {
    if (!notificacoes.some((n) => !n.lida)) return
    // estado otimista: badge e lista zeram de imediato, enquanto grava
    setNotificacoes((atual) => atual.map((x) => ({ ...x, lida: true })))
    try {
      const { marcadas, falhas } = await zerarNaoLidasOS()
      await recarregar()
      if (falhas > 0) {
        toast({
          description:
            marcadas === 0
              ? 'Não foi possível marcar as notificações como lidas.'
              : `${falhas} notificaç${falhas === 1 ? 'ão' : 'ões'} não pôde ser marcada${falhas === 1 ? '' : 's'} como lida${falhas === 1 ? '' : 's'}.`,
          variant: 'destructive',
        })
      } else {
        toast({ description: 'Todas as notificações foram marcadas como lidas.' })
      }
    } catch {
      // a busca das não lidas falhou: restaura o estado real do servidor
      await recarregar()
      toast({
        description: 'Não foi possível marcar as notificações como lidas.',
        variant: 'destructive',
      })
    }
  }

  /** Abre o diálogo de preferências a partir do popover (fecha o popover antes). */
  const abrirPreferencias = () => {
    setAberto(false)
    setPrefAberta(true)
  }

  return (
    <>
      <Popover open={aberto} onOpenChange={aoAbrirMudou}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative text-slate-200 hover:bg-white/10 hover:text-white"
            aria-label={`Notificações de OS — ${naoLidas} não lida${naoLidas === 1 ? '' : 's'}`}
          >
            <Bell className="h-5 w-5" />
            {naoLidas > 0 && (
              <span
                className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
                aria-hidden
              >
                {naoLidas > 9 ? '9+' : naoLidas}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96 p-0">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-semibold">Notificações de OS</p>
            {naoLidas > 0 && (
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={marcarTodas}>
                Marcar todas como lidas
              </Button>
            )}
          </div>
          <ScrollArea className="max-h-96">
            {carregando ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : notificacoes.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma notificação por aqui.
              </p>
            ) : (
              <ul className="divide-y">
                {notificacoes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => aoClicar(n)}
                      className={cn(
                        'block w-full px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none',
                        !n.lida && 'bg-primary/5',
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {!n.lida && (
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                            aria-hidden
                          />
                        )}
                        {n.tipo === 'conclusao' && (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                            aria-hidden
                          />
                        )}
                        {n.tipo === 'atribuicao' && (
                          <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
                        )}
                        {n.tipo === 'plano' && (
                          <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">
                            <span className="font-semibold">{n.autor_nome}</span>
                            {n.tipo === 'atribuicao'
                              ? ' atribuiu a '
                              : n.tipo === 'conclusao'
                                ? ' concluiu a '
                                : n.tipo === 'plano'
                                  ? ' alterou o '
                                  : ' comentou na '}
                            <span className="font-semibold">{n.os_numero}</span>
                            {n.equipamento ? ` — ${n.equipamento}` : ''}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {n.tipo === 'conclusao' || n.tipo === 'atribuicao' || n.tipo === 'plano'
                              ? trecho(n.comentario)
                              : `“${trecho(n.comentario)}”`}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {quandoBR(n.created)}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
          <div className="border-t px-4 py-2">
            <Button
              variant="link"
              size="sm"
              className="h-auto gap-1.5 p-0 text-xs"
              onClick={abrirPreferencias}
            >
              <Settings className="h-3.5 w-3.5" aria-hidden />
              Preferências de notificação
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <DialogPreferenciasNotificacao aberto={prefAberta} onOpenChange={setPrefAberta} />
    </>
  )
}
