import logoPlanner from '@/assets/construtora-planner-engenharia-60ea4.png'

/**
 * CabecalhoSst — cabeçalho de PDF dos formulários do módulo SST.
 * Cabeçalho fiel: logo da Planner à esquerda, bloco de código do formulário +
 * revisão à direita (linha azul, faixa vermelha fina), título do documento.
 * Oculto na tela, visível na impressão (print:block).
 */
export function CabecalhoSst({
  codigo,
  revisao = 'rev.00',
  titulo,
  subtitulo,
}: {
  codigo: string
  revisao?: string
  titulo: string
  subtitulo?: string
}) {
  return (
    <div className="hidden print:block">
      <div className="flex items-stretch gap-3 border-b-2 border-blue-800 pb-2">
        <img
          src={logoPlanner}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 object-contain"
        />
        <div className="flex-1">
          <div className="text-lg font-black uppercase tracking-wide text-blue-900">
            Planner Engenharia
          </div>
          <div className="text-[11px] font-semibold uppercase text-slate-600">
            Segurança do Trabalho — SST
          </div>
          {subtitulo && <div className="text-[11px] text-slate-500">{subtitulo}</div>}
        </div>
        <div className="flex min-w-[150px] flex-col justify-center rounded border border-blue-800 bg-blue-50 px-2 py-1 text-center">
          <div className="text-[11px] font-bold text-blue-900">{codigo}</div>
          <div className="text-[11px] text-slate-600">{revisao}</div>
        </div>
      </div>
      <div className="mt-2 mb-3 h-1 w-full bg-red-700" />
      <div className="mb-3 text-center text-base font-bold uppercase text-slate-800">{titulo}</div>
    </div>
  )
}
