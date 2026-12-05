import { Label } from '@/components/ui/label'
import { PALETA_ENGENHEIROS } from '@/utils/corEngenheiro'
import { Palette } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  valor: string
  aoMudar: (cor: string) => void
  /** cor atual aplicada no pin do mapa (hash) — mostrada como "atual" quando não há escolha */
  corAtualHash?: string
  disabled?: boolean
}

/** Paleta de cores para o pin do engenheiro no mapa — mesma paleta usada em corEngenheiro.ts */
export function SeletorCorEngenheiro({ valor, aoMudar, corAtualHash, disabled }: Props) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold flex items-center gap-1">
        <Palette className="w-3.5 h-3.5 text-planner-blue" />
        Cor no Mapa
      </Label>
      <div
        className="flex flex-wrap gap-2"
        role="radiogroup"
        aria-label="Cor do engenheiro no mapa"
      >
        {PALETA_ENGENHEIROS.map((cor) => {
          const selecionada = valor === cor
          return (
            <button
              key={cor}
              type="button"
              role="radio"
              aria-checked={selecionada}
              disabled={disabled}
              title={cor}
              onClick={() => aoMudar(selecionada ? '' : cor)}
              className={cn(
                'w-7 h-7 rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-planner-blue disabled:opacity-50 cursor-pointer',
                selecionada
                  ? 'scale-110 border-slate-900 dark:border-white ring-2 ring-offset-1 ring-slate-400 dark:ring-offset-slate-900'
                  : 'border-transparent hover:scale-105',
              )}
              style={{ backgroundColor: cor }}
              aria-label={`Selecionar cor ${cor}`}
            />
          )
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {valor
          ? 'Cor escolhida — o pin deste engenheiro no mapa usará esta cor.'
          : corAtualHash
            ? 'Sem cor definida — o pin usa a cor automática (hash), mostrada abaixo.'
            : 'Sem cor definida — o pin usa a cor automática (hash do cadastro).'}
      </p>
      {!valor && corAtualHash && (
        <span
          className="inline-block w-4 h-4 rounded-full align-middle border border-white/40"
          style={{ backgroundColor: corAtualHash }}
          aria-hidden="true"
        />
      )}
    </div>
  )
}
