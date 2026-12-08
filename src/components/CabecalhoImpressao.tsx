import arteClaraPlanner from '@/assets/imagemgerada1796348556913-d3dc6.png'
import logoPlanner from '@/assets/construtora-planner-engenharia-60ea4.png'

interface CabecalhoImpressaoProps {
  titulo: string
  subtitulo?: string
}

/**
 * Cabeçalho exclusivo para IMPRESSÃO (aparência leve, econômica em tinta):
 * uma faixa fina com a versão clara/delgada da arte (dominante branca) e o
 * logotipo + o nome do relatório. Some por completo na tela (`hidden print:block`).
 */
export function CabecalhoImpressao({ titulo, subtitulo }: CabecalhoImpressaoProps) {
  return (
    <div
      className="hidden print:block relative overflow-hidden rounded-md border border-slate-300 print:border-slate-300 print:bg-white print:text-slate-900"
      aria-hidden="true"
    >
      {/* Versão clara/delgada da arte: dominante branca, econômica em tinta */}
      <img
        src={arteClaraPlanner}
        alt=""
        width={1344}
        height={768}
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      {/* Véu branco que mantém o texto preto legível e reduz ainda mais o consumo de tinta */}
      <div className="absolute inset-0 bg-white/60" />

      <div className="relative flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src={logoPlanner}
            alt=""
            width={48}
            height={48}
            className="h-12 w-auto object-contain"
          />
          <div className="leading-tight">
            <p className="text-base font-bold text-slate-900">{titulo}</p>
            {subtitulo && <p className="text-[11px] text-slate-600">{subtitulo}</p>}
            <p className="text-[10px] text-slate-500">
              Construtora Planner Engenharia — Planejando pra fazer acontecer
            </p>
          </div>
        </div>
        <p className="text-[10px] text-slate-500 shrink-0">
          Emitido em {new Date().toLocaleDateString('pt-BR')}
        </p>
      </div>
    </div>
  )
}
