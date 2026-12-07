// Diálogo de BAIXA e EXCLUSÃO de ativo (PARTE 1, item 1) — restrito aos setores
// Diretoria / Logística / Gerência / Compras (src/lib/setores.ts). Baixa marca
// status 'Baixado' + motivo; exclusão marca deletado=true (soft delete).

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Rotulo, inputCls } from '@/components/equipamentos/uiEquip'
import { atualizarAtivo, registrarEvento, hojeISO } from '@/services/equipamentos'
import type { Ativo } from '@/types/equipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export type TipoBaixaExclusao = 'baixa' | 'exclusao'

const MOTIVOS_BAIXA = [
  'Fim da vida útil',
  'Dano irreparável',
  'Roubo / furto',
  'Venda / desmobilização',
  'Obsoleto',
  'Perda / sinistro',
]

export function DialogBaixaExclusao({
  ativo,
  tipo,
  onFechar,
  aoConcluir,
}: {
  ativo: Ativo
  tipo: TipoBaixaExclusao
  onFechar: () => void
  aoConcluir: () => void
}) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [motivo, setMotivo] = useState(MOTIVOS_BAIXA[0])
  const [detalhe, setDetalhe] = useState('')
  const [processando, setProcessando] = useState(false)

  async function gravar() {
    if (!detalhe.trim()) {
      toast({ title: 'Informe o detalhe do motivo.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      const agora = new Date().toISOString()
      if (tipo === 'baixa') {
        await atualizarAtivo(ativo.id, {
          status: 'Baixado',
          bloqueado: false,
          responsavel: '',
          baixa_motivo: `${motivo} — ${detalhe.trim()}`,
          baixa_data: hojeISO(),
          baixa_por: usuario?.name || '—',
        })
        await registrarEvento({
          ativo: ativo.id,
          tipo: 'Baixa',
          de: ativo.status,
          para: 'Baixado',
          detalhe: `${motivo} — ${detalhe.trim()}`,
          usuario: usuario?.name || '—',
        })
      } else {
        await atualizarAtivo(ativo.id, {
          deletado: true,
          status: 'Baixado',
          responsavel: '',
          baixa_motivo: `Exclusão: ${motivo} — ${detalhe.trim()}`,
          baixa_data: hojeISO(),
          baixa_por: usuario?.name || '—',
        })
        await registrarEvento({
          ativo: ativo.id,
          tipo: 'Baixa',
          de: ativo.status,
          para: 'Excluído',
          detalhe: `Exclusão lógica: ${motivo} — ${detalhe.trim()}`,
          usuario: usuario?.name || '—',
        })
      }
      toast({
        title:
          tipo === 'baixa' ? 'Ativo baixado.' : 'Ativo excluído (registro mantido em auditoria).',
      })
      aoConcluir()
      onFechar()
    } catch (e) {
      toast({
        title: 'Erro ao gravar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => (!v ? onFechar() : null)}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {tipo === 'baixa' ? 'Baixa de ativo' : 'Exclusão de ativo'} —{' '}
            <span className="font-mono">{ativo.codigo_caf || 'sem CAF'}</span>
          </DialogTitle>
          <DialogDescription>
            {tipo === 'baixa'
              ? 'Marca o ativo como BAIXADO (fora de operação), mantendo o histórico.'
              : 'Exclusão lógica: o ativo sai da lista, mas o registro fica em auditoria.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Rotulo htmlFor="bx-motivo">Motivo *</Rotulo>
            <select
              id="bx-motivo"
              className={inputCls}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            >
              {MOTIVOS_BAIXA.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="bx-detalhe">Detalhe / justificativa *</Rotulo>
            <textarea
              id="bx-detalhe"
              className={inputCls + ' min-h-20'}
              value={detalhe}
              onChange={(e) => setDetalhe(e.target.value)}
            />
          </div>
          <p className="text-xs text-slate-500">
            Registrado por {usuario?.name || '—'} ({new Date(agora).toLocaleString('pt-BR')}).
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              onClick={onFechar}
              disabled={processando}
            >
              Cancelar
            </Button>
            <Button
              variant={tipo === 'exclusao' ? 'destructive' : 'default'}
              className="min-h-11"
              disabled={processando}
              onClick={gravar}
            >
              {processando
                ? 'Gravando…'
                : tipo === 'baixa'
                  ? 'Confirmar baixa'
                  : 'Confirmar exclusão'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
