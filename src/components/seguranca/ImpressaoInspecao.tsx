// Folha de impressão da inspeção de canteiro — FOR-SST-08 rev.00. Layout A4
// claro dentro do modal de impressão da AbaInspecoes (o botão de window.print
// fica no modal). Na tela, acompanha o tema do diálogo; na impressão
// (@media print), força folha branca com texto escuro e esconde todo o resto
// (diálogo, arte de fundo, navbar) para que só a folha saia na página —
// mesmo padrão da ImpressaoApr (folha-apr). Cabeçalho com a logo da Planner.

import { itensInspecaoDe } from '@/services/seguranca2'
import { dataBR, dataHoraBR } from '@/services/seguranca'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import type { InspecaoCanteiro } from '@/types/seguranca2'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'

export function textoItemInspecao(codigo?: string, descricao?: string): string {
  if (codigo && descricao) return `${codigo} — ${descricao}`
  return descricao || codigo || '(item)'
}

/** Na impressão, o DialogContent que envolve a folha perde fundo escuro, borda
 * e sombra para não manchar a página (mesmo padrão da ImpressaoApr). */
const modalParaFolha = `
  @media print {
    [data-slot="dialog-content"], [role="dialog"] {
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
      overflow: visible !important;
      max-height: none !important;
      max-width: none !important;
      inset: auto !important;
      position: static !important;
      transform: none !important;
    }
  }
`

export function ImpressaoInspecao({
  inspecao,
  nomeObra,
}: {
  inspecao: InspecaoCanteiro
  nomeObra: string
}) {
  const itens = itensInspecaoDe(inspecao)
  const nc = itens.filter((x) => !x.conforme)
  return (
    <div
      id="folha-inspecao"
      className="mx-auto w-full max-w-[210mm] rounded-md border border-slate-300 bg-white p-6 text-slate-900 shadow print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
    >
      {/* Na impressão, o container do modal (fundo escuro) fica transparente e
          sem cantos para que a folha ocupe a página inteira. */}
      <style>{modalParaFolha}</style>
      {/* CSS de impressão: só a folha sai na página, com fundo branco e texto
          escuro. O `print-color-adjust: exact` garante que o fundo branco
          sobreviva à configuração padrão "sem imagens de fundo" do navegador. */}
      <style>{`
        @media print {
          /* esconde a aplicação inteira e mantém só a folha da inspeção */
          body * { visibility: hidden; }
          #folha-inspecao, #folha-inspecao * { visibility: visible; }
          #folha-inspecao {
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
          /* arte de fundo, navbar e véus escuros nunca vão para a folha */
          body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          nav, aside { display: none !important; }
          #folha-inspecao table { break-inside: auto; }
          #folha-inspecao tr { break-inside: avoid; }
        }
      `}</style>

      <CabecalhoImpressao
        titulo={`Inspeção de Canteiro — ${inspecao.area}`}
        subtitulo={`${nomeObra} · ${dataBR(inspecao.data)} · inspetor ${inspecao.inspetor} · FOR-SST-08 rev.00`}
      />

      <table className="mt-3 w-full border-collapse text-[10px] text-slate-900">
        <thead>
          <tr className="bg-slate-100 print:bg-slate-100">
            <th className="border border-slate-300 px-1 py-0.5 text-left">Item</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Atende</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Observação</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">
              Não conformidade (origem · prazo · resp. · eficácia)
            </th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 ? (
            <tr>
              <td className="border border-slate-300 px-1 py-0.5 text-slate-500" colSpan={4}>
                Nenhum item gravado.
              </td>
            </tr>
          ) : (
            itens.map((it, idx) => (
              <tr key={idx}>
                <td className="border border-slate-300 px-1 py-0.5">
                  {textoItemInspecao(it.codigo, it.descricao)}
                </td>
                <td className="border border-slate-300 px-1 py-0.5">
                  {it.conforme ? 'SIM' : 'NÃO'}
                </td>
                <td className="border border-slate-300 px-1 py-0.5">{it.obs || '—'}</td>
                <td className="border border-slate-300 px-1 py-0.5">
                  {it.conforme
                    ? '—'
                    : `${it.origem_codigo ? `${it.origem_codigo} · ` : ''}prazo ${dataBR(it.prazo)} · ${
                        it.responsavel || '—'
                      } · ${
                        it.verificado_em
                          ? `verificado ${dataBR(it.verificado_em)} por ${it.verificado_por}`
                          : 'sem verificação'
                      }`}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <p className="mt-2 text-[10px]">
        Resultado: {nc.length} não conformidade(s) em {itens.length} item(ns) inspecionado(s).
      </p>
      <ImagemAssinaturaImpressa
        registro={inspecao}
        rotulo="Assinatura do inspetor (risco)"
        legenda={inspecao.inspetor}
      />
      <p className="mt-3 text-[8px] text-slate-400">
        FOR-SST-08 rev.00 · Documento controlado pelo PGR da Construtora Planner Engenharia ·
        Emitida em {dataHoraBR(inspecao.created)}
      </p>
    </div>
  )
}
