// Detalhamento das OS e dos planos de manutenção de UM equipamento, dentro da
// tabela da sub-aba "Resumo de custos" (linha expansível). Somente leitura:
// recebe as listas JÁ carregadas pela aba (reuso — nunca reconsulta) e o
// recorte de período do gráfico quando ativo. Regras do módulo: custo ausente
// é "—" e não soma (nunca fabrica zero); moeda pt-BR via moedaBR.
import { AlertCircle, CalendarDays, ClipboardList, Wrench } from 'lucide-react'
import { moedaBR } from './uiEquip'
import type { TipoCusto } from './tipoCusto'
import type { OrdemServico, PlanoManutencao } from '@/types/equipamentos'

type Props = {
  /** OS do equipamento (já no recorte de período ativo, quando houver) */
  os: OrdemServico[]
  /** Planos do equipamento (já no recorte de período ativo, quando houver) */
  planos: PlanoManutencao[]
  tipoCusto: TipoCusto
  /** Período De/Até do gráfico ativo? (rotula o aviso de lista vazia) */
  periodoAtivo: boolean
}

const ROTULO_STATUS_OS: Record<OrdemServico['status'], string> = {
  Aberta: 'Aberta',
  'Em execução': 'Em execução',
  Concluída: 'Concluída',
  Cancelada: 'Cancelada',
}

const COR_STATUS_OS: Record<OrdemServico['status'], string> = {
  Aberta: 'bg-blue-50 text-blue-800 border-blue-200',
  'Em execução': 'bg-amber-50 text-amber-800 border-amber-200',
  Concluída: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelada: 'bg-slate-100 text-slate-600 border-slate-200',
}

function custoOuTraco(v: number | null): string {
  return v != null ? moedaBR(v) : '—'
}

function dataBR(iso: string | undefined): string {
  if (!iso) return '—'
  const dia = iso.slice(0, 10).split('-')
  return dia.length === 3 ? `${dia[2]}/${dia[1]}/${dia[0]}` : '—'
}

/** Periodicidade do plano em texto curto (mesmos campos do DialogPlanoManutencao). */
function periodicidadePlano(p: PlanoManutencao): string {
  if (p.por_tempo_dias != null) return `Cada ${p.por_tempo_dias} dias`
  if (p.por_horas != null) return `Cada ${p.por_horas} h`
  if (p.por_km != null) return `Cada ${p.por_km} km`
  if (p.referencia_manual && p.referencia_manual !== 'N.A') return p.referencia_manual
  return '—'
}

/** Soma SOMENTE os custos preenchidos; null quando nenhum tem custo
 *  (nunca fabrica zero). */
function totalOpcional(valores: (number | null)[]): number | null {
  let soma = 0
  let temCusto = false
  for (const v of valores) {
    if (v != null) {
      soma += v
      temCusto = true
    }
  }
  return temCusto ? soma : null
}

export function DetalheCustosEquipamento({ os, planos, tipoCusto, periodoAtivo }: Props) {
  const mostraOS = tipoCusto === 'todos' || tipoCusto === 'os'
  const mostraPlanos = tipoCusto === 'todos' || tipoCusto === 'planos'

  // mais recentes primeiro (mesma ordem de leitura da aba Manutenção)
  const osOrdenadas = [...os].sort((a, b) =>
    (b.aberta_em || b.created || '').localeCompare(a.aberta_em || a.created || ''),
  )
  const planosOrdenados = [...planos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const totalOs = totalOpcional(osOrdenadas.map((o) => o.custo))
  const totalPlanos = totalOpcional(planosOrdenados.map((p) => p.custo))

  const avisoVazio = periodoAtivo
    ? 'Nenhum registro criado no período selecionado.'
    : 'Nenhum registro para este equipamento.'

  return (
    <div className="space-y-4 bg-slate-50/70 px-3 py-3 sm:px-5">
      {tipoCusto === 'aquisicao' && (
        <p className="flex items-start gap-2 text-sm text-slate-600">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          Custo de aquisição — sem detalhamento de OS/planos.
        </p>
      )}

      {mostraOS && (
        <section aria-label="Ordens de serviço do equipamento">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
            <ClipboardList className="h-4 w-4" aria-hidden="true" /> Ordens de serviço
          </h4>
          {osOrdenadas.length === 0 ? (
            <p className="text-sm text-slate-500">{avisoVazio}</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Ordens de serviço que compõem o custo deste equipamento
                </caption>
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <th scope="col" className="px-3 py-1.5">
                      Número
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Tipo
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Serviço
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Abertura
                    </th>
                    <th scope="col" className="px-3 py-1.5 text-right">
                      Custo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {osOrdenadas.map((o) => (
                    <tr key={o.id} className="border-b last:border-0">
                      <td className="px-3 py-1.5 font-mono text-xs font-semibold text-slate-700">
                        {o.numero || '—'}
                      </td>
                      <td className="px-3 py-1.5">{o.tipo}</td>
                      <td className="max-w-[22rem] px-3 py-1.5 text-slate-700">
                        {o.problema || '—'}
                      </td>
                      <td className="px-3 py-1.5">
                        <span
                          className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs ${COR_STATUS_OS[o.status]}`}
                        >
                          {ROTULO_STATUS_OS[o.status]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">
                        {dataBR(o.aberta_em || o.created)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {custoOuTraco(o.custo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                    <td className="px-3 py-1.5" colSpan={5}>
                      Total de OS ({osOrdenadas.length})
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                      {custoOuTraco(totalOs)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}

      {mostraPlanos && (
        <section aria-label="Planos de manutenção do equipamento">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
            <Wrench className="h-4 w-4" aria-hidden="true" /> Planos de manutenção
          </h4>
          {planosOrdenados.length === 0 ? (
            <p className="text-sm text-slate-500">{avisoVazio}</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Planos de manutenção que compõem o custo deste equipamento
                </caption>
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <th scope="col" className="px-3 py-1.5">
                      Serviço
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Periodicidade
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Situação
                    </th>
                    <th scope="col" className="px-3 py-1.5">
                      Obra
                    </th>
                    <th scope="col" className="px-3 py-1.5 text-right">
                      Custo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {planosOrdenados.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="px-3 py-1.5 font-medium text-slate-800">{p.nome}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-700">
                        <CalendarDays
                          className="mr-1 inline h-3.5 w-3.5 text-slate-400"
                          aria-hidden="true"
                        />
                        {periodicidadePlano(p)}
                      </td>
                      <td className="px-3 py-1.5">{p.ativo_plano ? 'Ativo' : 'Inativo'}</td>
                      <td className="px-3 py-1.5 text-slate-700">
                        {p.obra_expanded?.nome || 'Sem obra'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {custoOuTraco(p.custo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                    <td className="px-3 py-1.5" colSpan={4}>
                      Total de planos ({planosOrdenados.length})
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                      {custoOuTraco(totalPlanos)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
