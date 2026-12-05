import arteEscuraPlanner from '@/assets/fundodiagramadaplanner-7e103.png'
import arteClaraPlanner from '@/assets/imagemgerada1796348556913-d3dc6.png'

interface ArteFundoPlannerProps {
  /** 'escura' = banner azul-marinho com diagonais (topo/página inteira); 'clara' = versão delgada, quase branca */
  variante?: 'escura' | 'clara'
  /** Altura da faixa quando fixa (em px de utilitário Tailwind, ex.: 'h-32') */
  className?: string
}

/**
 * Fundo decorativo com a identidade Planner Engenharia.
 *
 * - `variante="escura"`: a arte ESCURA cobre a área inteira sob um véu slate-950
 *   bem opaco (>90%), que deixa a arte visível como textura e garante que o
 *   conteúdo claro por cima (cartões, textos) tenha contraste forte.
 * - `variante="clara"`: a versão clara/delgada também sob véu escuro — usada em
 *   faixas finas e detalhes, nunca atrás de texto corrido.
 *
 * Padrão das telas internas (Painel, Obras, Engenheiros, Medição, Auditoria):
 * `variante="escura"` cobrindo a página, conteúdo sobre cartões opacos slate-900.
 */
export function ArteFundoPlanner({ variante = 'escura', className = '' }: ArteFundoPlannerProps) {
  const img =
    variante === 'escura' ? (
      <img
        src={arteEscuraPlanner}
        alt=""
        width={1775}
        height={790}
        loading="lazy"
        decoding="async"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-left-top"
      />
    ) : (
      <img
        src={arteClaraPlanner}
        alt=""
        width={1344}
        height={768}
        loading="lazy"
        decoding="async"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
    )

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {img}
      {/* Véus que garantem contraste do conteúdo por cima (cartões são opacos).
          Véu reforçado: tema sempre escuro, a arte entra como textura sutil. */}
      {variante === 'escura' ? (
        <>
          <div className="absolute inset-0 bg-slate-950/92" />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/30 to-slate-950/10" />
        </>
      ) : (
        <div className="absolute inset-0 bg-slate-950/90" />
      )}
    </div>
  )
}
