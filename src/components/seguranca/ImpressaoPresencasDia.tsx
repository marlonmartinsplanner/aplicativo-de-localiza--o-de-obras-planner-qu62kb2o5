// Folha de impressão da FOLHA DIÁRIA DE PRESENÇAS (aba Efetivo, SST) —
// id #impressao-presencas-dia, oculta na tela e sai sozinha na impressão
// (padrão folha-apr / #impressao-indicadores-sst: @media print isola o bloco).
// Cabeçalho com a logo da Planner (CabecalhoImpressao), tabela de colaboradores
// com estado e observação, totais do dia e assinatura a risco EFÊMERA — o
// desenho é feito no ato da impressão (AssinaturaRascunho) e chega aqui pronto
// (PNG data URL). Nada é gravado no banco.
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { ESTADOS_PRESENCA, totaisDeDia, type ItemPresenca } from '@/services/efetivoPresencas'
import { dataBR } from '@/services/seguranca'

const ROTULO_ESTADO: Record<string, string> = Object.fromEntries(
  ESTADOS_PRESENCA.map((e) => [e.valor, e.rotulo]),
)

interface Props {
  obraNome: string
  data: string
  itens: ItemPresenca[]
  assinatura: string
  responsavel: string
}

export function ImpressaoPresencasDia({ obraNome, data, itens, assinatura, responsavel }: Props) {
  const t = totaisDeDia(itens)
  const hoje = dataBR(new Date().toISOString())
  const taxa = t.taxaPct === null ? '—' : `${t.taxaPct.toFixed(1).replace('.', ',')}%`

  return (
    <>
      <div
        id="impressao-presencas-dia"
        className="hidden print:block"
        role="figure"
        aria-label="Impressão da folha diária de presenças"
      >
        <CabecalhoImpressao
          titulo="Controle diário de presenças — Efetivo"
          subtitulo={`${obraNome} · ${dataBR(data)}`}
        />

        <table className="mt-3 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Colaboradores e estado do dia</caption>
          <thead>
            <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wide text-slate-600">
              <th scope="col" className="py-1 pr-2 font-semibold">
                Colaborador
              </th>
              <th scope="col" className="py-1 pr-2 font-semibold">
                Função
              </th>
              <th scope="col" className="py-1 pr-2 font-semibold">
                Empresa
              </th>
              <th scope="col" className="py-1 pr-2 font-semibold">
                Estado
              </th>
              <th scope="col" className="py-1 font-semibold">
                Observação
              </th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.colaborador} className="border-b border-slate-200">
                <th scope="row" className="py-1 pr-2 text-left font-medium">
                  {i.nome}
                </th>
                <td className="py-1 pr-2">{i.funcao || '—'}</td>
                <td className="py-1 pr-2">{i.empresa || '—'}</td>
                <td className="py-1 pr-2 font-semibold">{ROTULO_ESTADO[i.estado] || i.estado}</td>
                <td className="py-1">{i.obs || ''}</td>
              </tr>
            ))}
            {itens.length === 0 && (
              <tr>
                <td colSpan={5} className="py-2 text-center text-slate-500">
                  Nenhum colaborador previsto para a obra nesta data.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          Totais do dia
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Totais do dia</caption>
          <tbody>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Previstos
              </th>
              <td className="py-1 text-right font-semibold">{t.previstos}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Presenças
              </th>
              <td className="py-1 text-right font-semibold">{t.presencas}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Faltas + atestados
              </th>
              <td className="py-1 text-right font-semibold">{t.faltasAtestados}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Saídas
              </th>
              <td className="py-1 text-right font-semibold">{t.saidas}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Atrasos
              </th>
              <td className="py-1 text-right font-semibold">{t.atrasos}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-3 text-left font-medium">
                Taxa de presença
              </th>
              <td className="py-1 text-right font-semibold">{taxa}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-4 flex items-end justify-between gap-6 text-[11px] text-slate-600">
          <p>Responsável pelo lançamento: {responsavel || '—'}</p>
          <p>Emitido em {hoje}</p>
        </div>
        <div className="mt-6 flex justify-end">
          <ImagemAssinaturaImpressa
            registro={{ assinatura_risco: assinatura }}
            rotulo="Assinatura do responsável (risco — não registrada)"
            legenda={`Assinado na emissão em ${hoje}`}
          />
        </div>
        <p className="mt-3 text-[8px] text-slate-400">
          Documento controlado pelo PGR da Construtora Planner Engenharia · Emitido em {hoje}
        </p>
      </div>

      <style>{`
        @media print {
          body.so-presencas-dia * { visibility: hidden; }
          body.so-presencas-dia #impressao-presencas-dia,
          body.so-presencas-dia #impressao-presencas-dia * { visibility: visible; }
          body.so-presencas-dia #impressao-presencas-dia {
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

export default ImpressaoPresencasDia
