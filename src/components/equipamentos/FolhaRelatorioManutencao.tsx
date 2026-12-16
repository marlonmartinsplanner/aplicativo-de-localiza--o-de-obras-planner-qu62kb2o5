// Folha de impressão do RELATÓRIO DE MANUTENÇÃO (aba Manutenção) — modelo
// exato da folha do Resumo de custos (FolhaResumoCustos, v0.0.168): folha
// print-only (`hidden print:block`) montada junto à aba, isolada no papel
// pela classe `so-rel-manutencao` no body (só durante o print), com logo
// Planner (CabecalhoImpressao), "Emitido em", filtros ativos impressos no
// topo, duas seções (Planos de manutenção e Ordens de serviço) e assinatura
// a risco EFÊMERA (ImagemAssinaturaImpressa — nada vai ao banco).
// NÃO recalcula nada: recebe as MESMAS linhas (LinhaPlanoRel / LinhaOsRel)
// que alimentam o .xlsx — mesmos formatadores exportados por
// exportarManutencaoXlsx, então o PDF não diverge do Excel.
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { moedaBR, dataHoraBR } from '@/components/equipamentos/uiEquip'
import {
  descAtivoRel,
  periodicidadePlanoRel,
  situacaoPlanoRel,
  nomeObraRel,
  custoPlanoRel,
  custoOsRel,
  somarCustosRel,
  type LinhaPlanoRel,
  type LinhaOsRel,
} from '@/components/equipamentos/exportarManutencaoXlsx'

/** Mesma técnica da folha do Resumo de custos: coloca a classe de isolamento
 *  no body e imprime; remove no afterprint (fallback: timer, para navegadores
 *  sem afterprint). As regras @media print só valem com a classe no body —
 *  nenhuma outra impressão do app é tocada (nem a OS individual/múltipla,
 *  que usa ids próprios). */
export function imprimirFolhaManutencao() {
  const body = document.body
  body.classList.add('so-rel-manutencao')
  const limpar = () => {
    body.classList.remove('so-rel-manutencao')
    window.removeEventListener('afterprint', limpar)
  }
  window.addEventListener('afterprint', limpar)
  window.print()
  // Chrome dispara afterprint; Safari/older não — fallback.
  window.setTimeout(limpar, 1500)
}

interface Props {
  planos: LinhaPlanoRel[]
  os: LinhaOsRel[]
  /** Filtros ativos, já em texto (montados pela aba). */
  filtros: string
  assinatura: string
  emitidoEm: string
}

export function FolhaRelatorioManutencao({ planos, os, filtros, assinatura, emitidoEm }: Props) {
  // TOTAL de cada seção: MESMO cálculo do Excel (soma dos custos preenchidos;
  // sem nenhum custo = '—', nunca zero fabricado).
  const totalPlanosTxt = planos.some(({ plano }) => plano.custo != null)
    ? moedaBR(somarCustosRel(planos.map(({ plano }) => plano.custo)))
    : '—'
  const totalOsTxt = os.some(({ os: o }) => o.custo != null)
    ? moedaBR(somarCustosRel(os.map(({ os: o }) => o.custo)))
    : '—'

  const temPlanos = planos.length > 0
  const temOs = os.length > 0

  return (
    <div id="impressao-rel-manutencao" className="hidden print:block">
      <CabecalhoImpressao titulo="Relatório de manutenção" subtitulo="Planner Engenharia" />
      <p className="mt-2 text-[11px] text-slate-700">
        Emitido em {emitidoEm}
        {filtros ? ` · Filtros: ${filtros}` : ''}
      </p>

      {/* Seção 1 — Planos de manutenção */}
      {temPlanos && (
        <section className="mt-3">
          <h2 className="text-sm font-bold text-slate-900">Planos de manutenção</h2>
          <table className="mt-1 w-full text-[10px] text-slate-900">
            <caption className="sr-only">Planos de manutenção filtrados</caption>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-left">
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Serviço
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Equipamento
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Periodicidade
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Situação
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Última execução
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Obra
                </th>
                <th scope="col" className="px-1.5 py-1 text-right font-medium">
                  Custo (R$)
                </th>
              </tr>
            </thead>
            <tbody>
              {planos.map(({ plano, ativo, vencida, ultimaConcluidaEm }) => (
                <tr key={plano.id} className="border-b border-slate-200">
                  <td className="px-1.5 py-1">{plano.nome}</td>
                  <td className="px-1.5 py-1">{descAtivoRel(ativo)}</td>
                  <td className="px-1.5 py-1">{periodicidadePlanoRel(plano)}</td>
                  <td className="px-1.5 py-1">{situacaoPlanoRel(vencida)}</td>
                  <td className="px-1.5 py-1">
                    {ultimaConcluidaEm ? dataHoraBR(ultimaConcluidaEm) : 'Nunca realizada'}
                  </td>
                  <td className="px-1.5 py-1">{nomeObraRel(plano.obra_expanded)}</td>
                  <td className="px-1.5 py-1 text-right">{custoPlanoRel(plano)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-400 font-semibold">
                <td className="px-1.5 py-1" colSpan={6}>
                  TOTAL
                </td>
                <td className="px-1.5 py-1 text-right">{totalPlanosTxt}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Seção 2 — Ordens de serviço (quebra de página quando as duas seções
          existem: cada uma começa em folha própria, como o Excel em abas) */}
      {temOs && (
        <section className={`mt-3 ${temPlanos ? 'quebra-antes-manut' : ''}`}>
          <h2 className="text-sm font-bold text-slate-900">Ordens de serviço</h2>
          <table className="mt-1 w-full text-[10px] text-slate-900">
            <caption className="sr-only">Ordens de serviço filtradas</caption>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-left">
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Nº
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Tipo
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Equipamento
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Serviço / solicitação
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Status
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Responsável
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Ativo parado
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Aberta em
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Concluída em
                </th>
                <th scope="col" className="px-1.5 py-1 font-medium">
                  Obra
                </th>
                <th scope="col" className="px-1.5 py-1 text-right font-medium">
                  Custo (R$)
                </th>
              </tr>
            </thead>
            <tbody>
              {os.map(({ os: o, ativo, responsavel }) => (
                <tr key={o.id} className="border-b border-slate-200">
                  <td className="px-1.5 py-1 font-mono">{o.numero}</td>
                  <td className="px-1.5 py-1">{o.tipo}</td>
                  <td className="px-1.5 py-1">{descAtivoRel(ativo, (o.ativo || '—') as string)}</td>
                  <td className="px-1.5 py-1">{o.problema || ''}</td>
                  <td className="px-1.5 py-1">{o.status}</td>
                  <td className="px-1.5 py-1">{responsavel || '—'}</td>
                  <td className="px-1.5 py-1">{o.ativo_parado || !!o.parado_de ? 'Sim' : 'Não'}</td>
                  <td className="px-1.5 py-1">{o.aberta_em ? dataHoraBR(o.aberta_em) : ''}</td>
                  <td className="px-1.5 py-1">
                    {o.concluida_em ? dataHoraBR(o.concluida_em) : ''}
                  </td>
                  <td className="px-1.5 py-1">{nomeObraRel(o.obra_expanded)}</td>
                  <td className="px-1.5 py-1 text-right">{custoOsRel(o)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-400 font-semibold">
                <td className="px-1.5 py-1" colSpan={10}>
                  TOTAL
                </td>
                <td className="px-1.5 py-1 text-right">{totalOsTxt}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      <p className="mt-1 text-[8px] text-slate-500">
        Equipamento/OS sem custo registrado aparece como “—” — o TOTAL soma apenas os custos
        preenchidos (nada de zero inventado). Mesmos valores do relatório .xlsx.
      </p>
      <div className="mt-6 flex justify-end">
        <ImagemAssinaturaImpressa
          registro={{ assinatura_risco: assinatura }}
          rotulo="Assinatura do responsável (risco — não registrada)"
          legenda={`Assinado na emissão em ${emitidoEm}`}
        />
      </div>

      {/* Isolamento da folha no papel: as regras só valem quando a classe
          so-rel-manutencao está no body (colocada pelo Exportar PDF e removida
          no afterprint) — nenhuma outra impressão do app é tocada. */}
      <style>{`
        @media print {
          body.so-rel-manutencao * { visibility: hidden; }
          body.so-rel-manutencao #impressao-rel-manutencao,
          body.so-rel-manutencao #impressao-rel-manutencao * { visibility: visible; }
          body.so-rel-manutencao #impressao-rel-manutencao {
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
          body.so-rel-manutencao .quebra-antes-manut { page-break-before: always; }
          body { background: #fff !important; }
        }
      `}</style>
    </div>
  )
}
