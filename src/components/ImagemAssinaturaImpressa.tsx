// Assinatura manuscrita ("risco") da ficha, para a FOLHA IMPRESSA — versão
// clara (folha branca, texto escuro), abaixo do bloco de assinaturas existente.

import { assinaturaDe } from '@/services/assinaturas'

export function ImagemAssinaturaImpressa({
  registro,
  rotulo = 'Assinatura (risco)',
  legenda,
}: {
  registro: unknown
  rotulo?: string
  legenda?: string
}) {
  const dataUrl = assinaturaDe(registro)
  if (!dataUrl.startsWith('data:image')) return null
  return (
    <figure className="mt-3 inline-block border border-slate-300 bg-white p-2 print:bg-white">
      <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500 print:text-slate-500">
        {rotulo}
      </span>
      <img
        src={dataUrl}
        alt={legenda || rotulo}
        width={240}
        height={72}
        className="h-[72px] w-[240px] object-contain"
      />
      {legenda ? (
        <figcaption className="border-t border-slate-300 pt-0.5 text-[8px] text-slate-500">
          {legenda}
        </figcaption>
      ) : null}
    </figure>
  )
}

export default ImagemAssinaturaImpressa
