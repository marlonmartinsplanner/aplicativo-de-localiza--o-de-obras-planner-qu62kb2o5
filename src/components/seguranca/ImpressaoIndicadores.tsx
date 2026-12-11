// Folha de impressão dos Indicadores SST (id #impressao-indicadores-sst) —
// fica oculta na tela e sai sozinha na impressão (mesma técnica do padrão
// folha-apr: @media print isola o bloco). Cabeçalho com a logo da Planner
// Engenharia (CabecalhoImpressao) e assinatura a risco EFÊMERA: o desenho é
// feito no ato da impressão (AssinaturaRascunho na tela) e chega aqui pronto
// (PNG data URL) — nada é gravado no banco.
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'

export interface LinhaObraInd {
  nome: string
  cA: number
  sA: number
  inc: number
  qa: number
  doenca: number
  dias: number
  hh: number
}

interface Props {
  periodo: string
  obra: string
  reativos: { titulo: string; valor: string }[]
  proativos: { titulo: string; valor: string }[]
  porObra: LinhaObraInd[]
  assinatura: string
  hoje: string
}

export function ImpressaoIndicadores({
  periodo,
  obra,
  reativos,
  proativos,
  porObra,
  assinatura,
  hoje,
}: Props) {
  return (
    <>
      <div
        id="impressao-indicadores-sst"
        className="hidden print:block"
        role="figure"
        aria-label="Impressão dos Indicadores SST"
      >
        <CabecalhoImpressao titulo="Indicadores SST" subtitulo={`${periodo} · ${obra}`} />

        <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          Indicadores reativos — acidentes e incidentes
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Indicadores reativos do período</caption>
          <tbody>
            {reativos.map((r) => (
              <tr key={r.titulo} className="border-b border-slate-200">
                <th scope="row" className="py-1 pr-3 text-left font-medium">
                  {r.titulo}
                </th>
                <td className="py-1 text-right font-semibold">{r.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          Indicadores proativos — prevenção
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Indicadores proativos do período</caption>
          <tbody>
            {proativos.map((r) => (
              <tr key={r.titulo} className="border-b border-slate-200">
                <th scope="row" className="py-1 pr-3 text-left font-medium">
                  {r.titulo}
                </th>
                <td className="py-1 text-right font-semibold">{r.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {porObra.length > 0 && (
          <>
            <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
              Resumo por obra
            </h2>
            <table className="mt-1 w-full text-[12px] text-slate-900">
              <caption className="sr-only">Resumo de indicadores por obra no período</caption>
              <thead>
                <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wide text-slate-600">
                  <th scope="col" className="py-1 pr-2 font-semibold">
                    Obra
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Acid. c/ afast
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Acid. s/ afast
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Incidentes
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Quase-acid.
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Doença
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Dias perdidos
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    Homem-hora
                  </th>
                </tr>
              </thead>
              <tbody>
                {porObra.map((l) => (
                  <tr key={l.nome} className="border-b border-slate-200">
                    <th scope="row" className="py-1 pr-2 text-left font-medium">
                      {l.nome}
                    </th>
                    <td className="py-1 text-right">{l.cA}</td>
                    <td className="py-1 text-right">{l.sA}</td>
                    <td className="py-1 text-right">{l.inc}</td>
                    <td className="py-1 text-right">{l.qa}</td>
                    <td className="py-1 text-right">{l.doenca}</td>
                    <td className="py-1 text-right">{l.dias}</td>
                    <td className="py-1 text-right">{l.hh.toFixed(1).replace('.', ',')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {/* Rodapé: assinatura feita no ato da impressão (efêmera) + linha de
            data/responsável, mesma posição dos demais relatórios. */}
        <div className="mt-8 flex justify-end">
          <ImagemAssinaturaImpressa
            registro={{ assinatura_risco: assinatura }}
            rotulo="Assinatura do responsável (risco — não registrada)"
            legenda={`Assinado na emissão em ${hoje}`}
          />
        </div>
        <div className="mt-4 flex items-end justify-between gap-6 text-[11px] text-slate-600">
          <p>Emitido em {hoje}</p>
          <p>Responsável: ____________________________________</p>
        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #impressao-indicadores-sst, #impressao-indicadores-sst * { visibility: visible; }
          #impressao-indicadores-sst {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body { background: #fff !important; }
        }
      `}</style>
    </>
  )
}

export default ImpressaoIndicadores
