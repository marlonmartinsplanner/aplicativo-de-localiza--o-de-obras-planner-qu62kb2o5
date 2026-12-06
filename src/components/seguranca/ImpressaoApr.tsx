// Folha imprimível da APR — FOR-SST-APR rev.00. Layout A4 claro dentro do modal
// de impressão da AbaApr (o botão de window.print fica no modal).

import type { Apr } from '@/types/seguranca2'
import type { ItemAutorizado } from '@/types/seguranca2'
import { etapasDe, riscosDe, dataBR } from '@/services/seguranca2'
import { dataHoraBR } from '@/services/seguranca'

function parseLista(v: unknown): string[] {
  if (!v) return []
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  try {
    const p = JSON.parse(v as string)
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function parseAutorizados(v: unknown): ItemAutorizado[] {
  if (!v) return []
  if (Array.isArray(v)) return v as ItemAutorizado[]
  try {
    const p = JSON.parse(v as string)
    return Array.isArray(p) ? (p as ItemAutorizado[]) : []
  } catch {
    return []
  }
}

const nomeDe = (v: Apr['obra']) => (typeof v === 'string' ? '' : v?.nome || '')

function LinhaCampo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="border border-slate-300 px-2 py-1">
      <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">
        {rotulo}
      </span>
      <span className="text-[11px] text-slate-900">{valor || '—'}</span>
    </div>
  )
}

export default function TextoApr({ apr, nomeObra }: { apr: Apr; nomeObra?: string }) {
  const etapas = etapasDe(apr)
  const riscos = riscosDe(apr).filter((r) => r.resposta === 'S')
  const epis = parseLista(apr.epis_requeridos)
  const epcs = parseLista(apr.epcs_requeridos)
  const autorizados = parseAutorizados(apr.autorizados)
  const obra =
    nomeObra || nomeDe(apr.obra) || (typeof apr.obra === 'object' ? apr.obra?.nome : '') || '—'
  const riscoMax = riscos.length * 6 || 0

  return (
    <div
      className="mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900"
      style={{ aspectRatio: 'auto' }}
    >
      {/* cabeçalho */}
      <div className="flex items-stretch border-2 border-slate-800">
        <div className="flex w-1/3 flex-col justify-center border-r-2 border-slate-800 px-3 py-2">
          <span className="text-sm font-bold tracking-wide">PLANNER</span>
          <span className="text-[10px] font-semibold text-slate-600">
            Construtora Planner Engenharia
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center px-3 py-2">
          <span className="text-sm font-bold">
            Análise Preliminar de Risco (APR) — {apr.codigo || '—'}
          </span>
          <span className="text-[10px] text-slate-600">{apr.descricao_atividade}</span>
        </div>
        <div className="flex w-32 flex-col justify-center border-l-2 border-slate-800 px-3 py-2 text-[10px]">
          <span className="font-bold">FOR-SST-APR</span>
          <span>{apr.revisao || 'rev.00'}</span>
        </div>
      </div>

      {/* identificação */}
      <div className="mt-2 grid grid-cols-3 gap-0 border-2 border-slate-800">
        <LinhaCampo rotulo="Obra" valor={obra} />
        <LinhaCampo rotulo="Solicitante" valor={apr.solicitante} />
        <LinhaCampo rotulo="Coordenação" valor={apr.coordenacao} />
        <LinhaCampo rotulo="Data/hora de início" valor={dataHoraBR(apr.data_hora_inicio)} />
        <LinhaCampo rotulo="Setor / Frente" valor={apr.setor_frente} />
        <LinhaCampo rotulo="Tipo" valor={apr.tipo} />
        <LinhaCampo rotulo="Ambiente" valor={apr.ambiente} />
        <LinhaCampo rotulo="Válida até" valor={dataBR(apr.valida_ate)} />
        <LinhaCampo rotulo="Status" valor={apr.status} />
        <div className="col-span-3 border-t border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            Descrição da atividade
          </span>
          <span className="text-[11px]">{apr.descricao_atividade || '—'}</span>
        </div>
      </div>

      {/* etapas */}
      <p className="mt-3 text-[11px] font-bold uppercase tracking-wide">
        Etapas / sequência da atividade
      </p>
      <table className="mt-1 w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-1 py-0.5 text-left">#</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Etapa</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Perigos</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Medidas de controle</th>
          </tr>
        </thead>
        <tbody>
          {etapas.length === 0 ? (
            <tr>
              <td className="border border-slate-300 px-1 py-0.5 text-slate-500" colSpan={4}>
                Nenhuma etapa registrada.
              </td>
            </tr>
          ) : (
            etapas.map((e, i) => (
              <tr key={i}>
                <td className="border border-slate-300 px-1 py-0.5">{i + 1}</td>
                <td className="border border-slate-300 px-1 py-0.5">{e.etapa}</td>
                <td className="border border-slate-300 px-1 py-0.5">{e.perigos}</td>
                <td className="border border-slate-300 px-1 py-0.5">{e.medidas}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* riscos marcados */}
      <p className="mt-3 text-[11px] font-bold uppercase tracking-wide">
        Riscos identificados e medidas de controle
      </p>
      <table className="mt-1 w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-1 py-0.5 text-left">Risco</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Medida de controle</th>
          </tr>
        </thead>
        <tbody>
          {riscos.length === 0 ? (
            <tr>
              <td className="border border-slate-300 px-1 py-0.5 text-slate-500" colSpan={2}>
                Nenhum risco marcado.
              </td>
            </tr>
          ) : (
            riscos.map((r, i) => (
              <tr key={i}>
                <td className="border border-slate-300 px-1 py-0.5">■ {r.pergunta}</td>
                <td className="border border-slate-300 px-1 py-0.5">{r.controle || '—'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <p className="mt-1 text-right text-[9px] text-slate-500">
        Grau de risco da atividade (Σ itens marcados × 6): {riscoMax}
      </p>

      {/* EPI / EPC */}
      <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
        <div className="border border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            EPIs requeridos
          </span>
          {epis.length ? (
            <ul className="list-disc pl-4">
              {epis.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            '—'
          )}
        </div>
        <div className="border border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            EPCs requeridos
          </span>
          {epcs.length ? (
            <ul className="list-disc pl-4">
              {epcs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            '—'
          )}
        </div>
      </div>

      {/* autorizados */}
      <p className="mt-3 text-[11px] font-bold uppercase tracking-wide">
        Trabalhadores autorizados
      </p>
      <table className="mt-1 w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-1 py-0.5 text-left">Nome</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Função</th>
            <th className="border border-slate-300 px-1 py-0.5 text-left">Assinatura</th>
          </tr>
        </thead>
        <tbody>
          {autorizados.length === 0 ? (
            <tr>
              <td className="border border-slate-300 px-1 py-0.5 text-slate-500" colSpan={3}>
                Nenhum trabalhador registrado.
              </td>
            </tr>
          ) : (
            autorizados.map((a, i) => (
              <tr key={i}>
                <td className="border border-slate-300 px-1 py-0.5">{a.nome}</td>
                <td className="border border-slate-300 px-1 py-0.5">{a.funcao || '—'}</td>
                <td className="h-7 border border-slate-300 px-1 py-0.5"></td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* aprovações */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
        <div className="border border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase text-slate-500">
            Aprovado pela Segurança
          </span>
          <p>{apr.aprovado_por_seg || '—'}</p>
          <div className="mt-4 border-t border-slate-400 pt-0.5 text-[8px] text-slate-400">
            assinatura
          </div>
        </div>
        <div className="border border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase text-slate-500">
            Aprovado pelo Líder
          </span>
          <p>{apr.aprovado_por_lider || '—'}</p>
          <div className="mt-4 border-t border-slate-400 pt-0.5 text-[8px] text-slate-400">
            assinatura
          </div>
        </div>
        <div className="border border-slate-300 px-2 py-1">
          <span className="block text-[9px] font-semibold uppercase text-slate-500">
            Aprovação / validade
          </span>
          <p>{dataBR(apr.aprovado_em)}</p>
          <p>Válida até {dataBR(apr.valida_ate)}</p>
        </div>
      </div>

      <p className="mt-2 text-[8px] text-slate-400">
        FOR-SST-APR rev.00 · Documento controlado pelo PGR da Construtora Planner Engenharia ·
        Emitida em {dataHoraBR(apr.created)}
      </p>
    </div>
  )
}
