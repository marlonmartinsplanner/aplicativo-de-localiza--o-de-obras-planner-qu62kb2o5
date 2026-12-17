// Folha de impressão do RELATÓRIO MENSAL DE EFETIVO (aba Efetivo, SST) —
// id #impressao-rel-efetivo-mes, oculta na tela e sai sozinha na impressão
// (mesmo padrão da folha diária #impressao-presencas-dia: classe
// so-rel-efetivo-mes no body + @media print isola o bloco). Cabeçalho com a
// logo da Planner (CabecalhoImpressao), resumo do mês, totais por obra e por
// colaborador e assinatura a risco EFÊMERA (AssinaturaRascunho, PNG pronto).
// Nada é gravado no banco.
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import type {
  AlertaFaltaRecorrente,
  ConsolidacaoMes,
  LinhaColaboradorMes,
} from '@/services/efetivoPresencasMes'
import { CRITERIOS_ALERTA } from './PainelAlertasFaltas'
import { dataBR } from '@/services/seguranca'

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1).replace('.', ',')}%`)

/** Motivos do alerta, versão impressa (datas em formato BR). */
function motivoAlerta(a: AlertaFaltaRecorrente): string {
  const m: string[] = []
  if (a.motivoMensal) m.push(`${a.totalAusencias} ausências no mês`)
  if (a.motivoSequencia)
    m.push(
      `${a.maiorSequencia} ausências seguidas (${a.datasSequencia.map((d) => dataBR(d)).join(', ')})`,
    )
  return m.join(' · ')
}

function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const nomes = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ]
  if (!a || !m || m < 1 || m > 12) return mes
  return `${nomes[m - 1]} de ${a}`
}

interface Props {
  mes: string
  obraNome: string
  cons: ConsolidacaoMes
  colabOrdenado: LinhaColaboradorMes[]
  alertas: AlertaFaltaRecorrente[]
  assinatura: string
  responsavel: string
}

export function ImpressaoRelatorioMensalEfetivo({
  mes,
  obraNome,
  cons,
  colabOrdenado,
  alertas,
  assinatura,
  responsavel,
}: Props) {
  const hoje = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const g = cons.geral

  return (
    <>
      <div
        id="impressao-rel-efetivo-mes"
        className="hidden print:block"
        role="figure"
        aria-label="Impressão do relatório mensal de efetivo"
      >
        <CabecalhoImpressao
          titulo="Relatório mensal de efetivo — presenças e faltas"
          subtitulo={`${rotuloMes(mes)} · ${obraNome}`}
        />

        <h2 className="mt-3 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          Resumo do período
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Resumo do mês</caption>
          <tbody>
            {[
              ['Dias lançados', String(g.lancamentos)],
              ['Previstos', String(g.previstos)],
              ['Presenças', String(g.presencas)],
              ['Faltas', String(g.faltas)],
              ['Atestados', String(g.atestados)],
              ['Saídas', String(g.saidas)],
              ['Atrasos', String(g.atrasos)],
              ['Taxa de presença', pct(g.taxaPct)],
            ].map(([rot, val]) => (
              <tr key={rot} className="border-b border-slate-200">
                <th scope="row" className="py-1 pr-3 text-left font-medium">
                  {rot}
                </th>
                <td className="py-1 text-right font-semibold">{val}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {cons.porObra.length > 0 && (
          <>
            <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
              Totais por obra
            </h2>
            <table className="mt-1 w-full text-[11px] text-slate-900">
              <caption className="sr-only">Totais do mês por obra</caption>
              <thead>
                <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wide text-slate-600">
                  <th scope="col" className="py-1 pr-2 font-semibold">
                    Obra
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Dias
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Previstos
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Presenças
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Faltas
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Atest.
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Saídas
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Atrasos
                  </th>
                  <th scope="col" className="py-1 text-center font-semibold">
                    Taxa
                  </th>
                </tr>
              </thead>
              <tbody>
                {cons.porObra.map((o) => (
                  <tr key={o.obraId} className="border-b border-slate-200">
                    <th scope="row" className="py-1 pr-2 text-left font-medium">
                      {o.obraNome}
                    </th>
                    <td className="py-1 pr-2 text-center">{o.totais.lancamentos}</td>
                    <td className="py-1 pr-2 text-center">{o.totais.previstos}</td>
                    <td className="py-1 pr-2 text-center font-semibold">{o.totais.presencas}</td>
                    <td className="py-1 pr-2 text-center">{o.totais.faltas}</td>
                    <td className="py-1 pr-2 text-center">{o.totais.atestados}</td>
                    <td className="py-1 pr-2 text-center">{o.totais.saidas}</td>
                    <td className="py-1 pr-2 text-center">{o.totais.atrasos}</td>
                    <td className="py-1 text-center font-semibold">{pct(o.totais.taxaPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {colabOrdenado.length > 0 && (
          <>
            <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
              Totais por colaborador
            </h2>
            <table className="mt-1 w-full text-[11px] text-slate-900">
              <caption className="sr-only">Totais do mês por colaborador</caption>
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
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Dias
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Presenças
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Faltas
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Atest.
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Saídas
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Atrasos
                  </th>
                  <th scope="col" className="py-1 text-center font-semibold">
                    Taxa
                  </th>
                </tr>
              </thead>
              <tbody>
                {colabOrdenado.map((c) => (
                  <tr key={c.chave} className="border-b border-slate-200">
                    <th scope="row" className="py-1 pr-2 text-left font-medium">
                      {c.nome}
                    </th>
                    <td className="py-1 pr-2">{c.funcao || '—'}</td>
                    <td className="py-1 pr-2">{c.empresa || '—'}</td>
                    <td className="py-1 pr-2 text-center">{c.diasLancados}</td>
                    <td className="py-1 pr-2 text-center font-semibold">{c.totais.presencas}</td>
                    <td className="py-1 pr-2 text-center">{c.totais.faltas}</td>
                    <td className="py-1 pr-2 text-center">{c.totais.atestados}</td>
                    <td className="py-1 pr-2 text-center">{c.totais.saidas}</td>
                    <td className="py-1 pr-2 text-center">{c.totais.atrasos}</td>
                    <td className="py-1 text-center font-semibold">{pct(c.totais.taxaPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {alertas.length > 0 && (
          <>
            <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
              Alertas de faltas recorrentes
            </h2>
            <p className="mt-0.5 text-[9px] text-slate-600">{CRITERIOS_ALERTA}</p>
            <table className="mt-1 w-full text-[11px] text-slate-900">
              <caption className="sr-only">Alertas de faltas recorrentes no período</caption>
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
                    Obras
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Faltas
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Atest.
                  </th>
                  <th scope="col" className="py-1 pr-2 text-center font-semibold">
                    Total
                  </th>
                  <th scope="col" className="py-1 font-semibold">
                    Motivo
                  </th>
                </tr>
              </thead>
              <tbody>
                {alertas.map((a) => (
                  <tr key={a.chave} className="border-b border-slate-200">
                    <th scope="row" className="py-1 pr-2 text-left font-medium">
                      {a.nome}
                    </th>
                    <td className="py-1 pr-2">{a.funcao || '—'}</td>
                    <td className="py-1 pr-2">{a.empresa || '—'}</td>
                    <td className="py-1 pr-2">{a.obras.join(', ') || '—'}</td>
                    <td className="py-1 pr-2 text-center">{a.faltas}</td>
                    <td className="py-1 pr-2 text-center">{a.atestados}</td>
                    <td className="py-1 pr-2 text-center font-semibold">{a.totalAusencias}</td>
                    <td className="py-1 text-[9px]">{motivoAlerta(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {alertas.length === 0 && (
          <p className="mt-4 text-[11px] text-slate-600">Nenhuma falta recorrente no período.</p>
        )}

        {g.lancamentos === 0 && (
          <p className="mt-4 text-center text-[12px] text-slate-500">
            Nenhum lançamento de presenças no período para o recorte escolhido.
          </p>
        )}

        <div className="mt-4 flex items-end justify-between gap-6 text-[11px] text-slate-600">
          <p>Responsável: {responsavel || '—'}</p>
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
          body.so-rel-efetivo-mes * { visibility: hidden; }
          body.so-rel-efetivo-mes #impressao-rel-efetivo-mes,
          body.so-rel-efetivo-mes #impressao-rel-efetivo-mes * { visibility: visible; }
          body.so-rel-efetivo-mes #impressao-rel-efetivo-mes {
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

export default ImpressaoRelatorioMensalEfetivo
