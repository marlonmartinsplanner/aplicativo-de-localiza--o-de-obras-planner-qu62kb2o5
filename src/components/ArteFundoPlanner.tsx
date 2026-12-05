import arteClaraPlanner from '@/assets/imagemgerada1796346267057-b6731.png'
import arteClaraFaixa from '@/assets/imagemgerada1796348556913-d3dc6.png'

interface ArteFundoPlannerProps {
  /** 'clara' = fundo de página inteira (arte clara com moldura azul/vermelha); 'faixa' = versão delgada para faixas finas */
  variante?: 'clara' | 'faixa'
  /** Classes extras aplicadas ao contêiner (ex.: 'h-32') */
  className?: string
}

/**
 * Fundo decorativo com a identidade Planner Engenharia — TEMA CLARO.
 *
 * - `variante="clara"` (padrão das telas internas): a nova arte CLARA (moldura
 *   diagonal azul/vermelha com cena clara de canteiro e cidade ao centro) cobre
 *   a página sob um véu branco sutil, que suaviza a textura sem escondê-la e
 *   garante contraste do conteúdo escuro por cima (cartões brancos opacos).
 * - `variante="faixa"`: a versão delgada (quase branca) usada em faixas finas
 *   e detalhes, nunca atrás de texto corrido.
 *
 * Paleta 60-30-10 em tema claro:
 *   60% fundo claro (arte sob véu branco) · 30% cartões/superfícies brancas
 *   10% acentos: planner-blue (#2196d3) e planner-red (#c8102e).
 */
export function ArteFundoPlanner({ variante = 'clara', className = '' }: ArteFundoPlannerProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {variante === 'clara' ? (
        <>
          <img
            src={arteClaraPlanner}
            alt=""
            width={1344}
            height={768}
            decoding="async"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          {/* Véu branco sutil: a arte já é clara ao centro; o véu apenas uniformiza
              o fundo para que cartões e textos escuros fiquem legíveis */}
          <div className="absolute inset-0 bg-white/45" />
          <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-white/20 to-white/35" />
        </>
      ) : (
        <>
          <img
            src={arteClaraFaixa}
            alt=""
            width={1344}
            height={768}
            loading="lazy"
            decoding="async"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-white/70" />
        </>
      )}
    </div>
  )
}
