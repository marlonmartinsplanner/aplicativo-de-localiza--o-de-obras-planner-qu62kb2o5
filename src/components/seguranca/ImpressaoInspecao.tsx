// Folha de impressão da inspeção de canteiro (FOR-SST-08) — cabeçalho com a
// logo da Planner Engenharia (CabecalhoImpressao, mesmo padrão de ImpressaoApr)
// e checklist agrupado por área. Vive FORA do DialogContent quando impressa:
// dentro dela é cortada por overflow/max-w.

import { itensInspecaoDe } from '@/services/seguranca2'
import { dataBR, dataHoraBR } from '@/services/seguranca'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import type { InspecaoCanteiro } from '@/types/seguranca2'

export function textoItemInspecao(codigo?: string, descricao?: string): string {
  if (codigo && descricao) return `${codigo} — ${descricao}`
  return descricao || codigo || '(item)'
}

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
    <div className="hidden print:block bg-white p-6 text-slate-900">
      <CabecalhoImpressao
        titulo={`Inspeção de Canteiro — ${inspecao.area}`}
        subtitulo={`${nomeObra} · ${dataBR(inspecao.data)} · inspetor ${inspecao.inspetor} · FOR-SST-08 rev.00`}
      />

      {/* versão em tela, some na impressão */}
      <div className="print:hidden mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-900">
          Prévia da impressão — Inspeção de Canteiro
        </p>
        <p className="text-xs text-slate-600">
          {nomeObra} · {dataBR(inspecao.data)} · inspetor {inspecao.inspetor}
        </p>
      </div>

      <table className="mt-3 w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-1 py-0.5 text-left">Item</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Atende</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Observação</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">
              Não conformidade (origem · prazo · resp. · eficácia)
            </th>
          </tr>
        </thead>
        <tbody>
          {itens.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-300 px-1 py-0.5">
                {textoItemInspecao(it.codigo, it.descricao)}
              </td>
              <td className="border border-slate-300 px-1 py-0.5">{it.conforme ? 'SIM' : 'NÃO'}</td>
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
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[10px]">
        Resultado: {nc.length} não conformidade(s) em {itens.length} item(ns) inspecionado(s).
      </p>
      <p className="mt-3 text-[8px] text-slate-400">
        FOR-SST-08 rev.00 · Documento controlado pelo PGR da Construtora Planner Engenharia ·
        Emitida em {dataHoraBR(inspecao.created)}
      </p>
    </div>
  )
}
