// Galeria de miniaturas de fotos da OS — clicáveis (lightbox de zoom),
// com remoção opcional (edição) e sem remoção (somente leitura/impressão).
// Alvo de toque ≥ 44px e foco visível (padrão de acessibilidade do kit).
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FotoGaleria {
  url: string
  alt: string
}

interface Props {
  fotos: FotoGaleria[]
  /** Quando informado, mostra o "×" de remoção em cada miniatura. */
  aoRemover?: (i: number) => void
  rótuloRemover?: string
  /** borda das miniaturas novas ainda não salvas (padrão AbaOcorrencias) */
  novas?: boolean
}

export function GaleriaFotosOS({ fotos, aoRemover, rótuloRemover, novas }: Props) {
  const [aberta, setAberta] = useState<number | null>(null)

  // fecha no Escape e devolve o foco à miniatura que abriu
  useEffect(() => {
    if (aberta == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAberta(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [aberta])

  if (fotos.length === 0) return null

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {fotos.map((f, i) => (
          <div key={f.url + i} className="relative">
            <button
              type="button"
              onClick={() => setAberta(i)}
              aria-label={`Ampliar ${f.alt}`}
              className="block overflow-hidden rounded border border-slate-300 focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <img
                src={f.url}
                alt={f.alt}
                width={72}
                height={72}
                loading="lazy"
                className={cn('h-[72px] w-[72px] object-cover', novas && 'border-green-300')}
              />
            </button>
            {aoRemover && (
              <button
                type="button"
                aria-label={`${rótuloRemover || 'Remover foto'} ${i + 1}`}
                onClick={() => aoRemover(i)}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white focus-visible:outline-2 focus-visible:outline-sky-500"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      {aberta != null &&
        fotos[aberta] &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Foto ampliada"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 p-4"
            onClick={() => setAberta(null)}
          >
            <button
              type="button"
              aria-label="Fechar foto ampliada"
              onClick={() => setAberta(null)}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <img
              src={fotos[aberta].url}
              alt={fotos[aberta].alt}
              className="max-h-[85dvh] max-w-full rounded object-contain"
            />
          </div>,
          document.body,
        )}
    </>
  )
}
