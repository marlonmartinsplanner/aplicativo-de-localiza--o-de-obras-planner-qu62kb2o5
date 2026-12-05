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
 * - `variante="escura"`: a arte ESCURA cobre a área inteira (background-attachment local
 *   não é usado — a imagem acompanha o scroll) sob um véu branco/slate de 85–90%,
 *   preservando a leitura de tabelas, cards e formulários.
 * - `variante="clara"`: a versão clara/delgada (quase branca) com véu leve — indicada
 *   para a área de conteúdo, onde os cartões são opacos por cima.
 *
 * Padrão das telas internas (Painel, Obras, Engenheiros, Medição, Auditoria):
 * `variante="escura"` no topo da página, conteúdo sobre cartões opacos.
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
      {/* Véus que garantem contraste do conteúdo por cima (cartões são opacos) */}
      {variante === 'escura' ? (
        <>
          <div className="absolute inset-0 bg-slate-950/85" />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/20 to-slate-950/0" />
        </>
      ) : (
        <div className="absolute inset-0 bg-white/80" />
      )}
    </div>
  )
}
