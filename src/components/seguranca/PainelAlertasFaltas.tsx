/**
 * PainelAlertasFaltas — painel SOMENTE LEITURA de faltas recorrentes do
 * efetivo (aba Efetivo, SST). Recebe os registros já carregados de
 * sst_efetivo_presencas e calcula os alertas com alertasFaltasRecorrentes()
 * (service efetivoPresencasMes.ts — mesma consolidação do relatório mensal).
 * Dois modos:
 *  - autônomo (padrão): tem SELETOR PRÓPRIO de mês e obra — usado na tela de
 *    lançamento diário (ListaPresencasEfetivo);
 *  - controlado: recebe mes/obraFiltro do relatório mensal e não mostra
 *    seletor — os filtros da tela mandam.
 * Nada é gravado no banco: derivado das presenças já lançadas.
 */
import { useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { RegistroPresencas } from '@/services/efetivoPresencas'
import {
  alertasFaltasRecorrentes,
  type AlertaFaltaRecorrente,
} from '@/services/efetivoPresencasMes'
import { dataBR, hojeISO } from '@/services/seguranca'
import { CartaoEquip, inputCls } from './uiSst'

export const CRITERIOS_ALERTA =
  'Critérios do alerta: colaborador com 3 ou mais ausências no mês (falta + atestado somados) ou 2 ausências seguidas em dias lançados consecutivos.'

interface Props {
  registros: RegistroPresencas[]
  obras: { id: string; nome: string }[]
  /** Modo controlado (relatório mensal): usa o mês do relatório, sem seletor. */
  mes?: string
  obraFiltro?: string
  className?: string
}

/** Descrição curta dos motivos que dispararam o alerta. */
function motivosDe(al: AlertaFaltaRecorrente): string {
  const m: string[] = []
  if (al.motivoMensal) m.push(`${al.totalAusencias} ausências no mês`)
  if (al.motivoSequencia)
    m.push(
      `${al.maiorSequencia} ausências seguidas (${al.datasSequencia.map((d) => dataBR(d)).join(', ')})`,
    )
  return m.join(' · ')
}

export function PainelAlertasFaltas({ registros, obras, mes, obraFiltro, className }: Props) {
  const controlado = mes !== undefined
  const [mesLocal, setMesLocal] = useState(hojeISO().slice(0, 7))
  const [obraLocal, setObraLocal] = useState('')
  const mesEfetivo = controlado ? mes : mesLocal
  const obraEfetiva = controlado ? obraFiltro || '' : obraLocal

  const alertas = useMemo(
    () => alertasFaltasRecorrentes(registros, mesEfetivo, obraEfetiva || undefined),
    [registros, mesEfetivo, obraEfetiva],
  )

  return (
    <CartaoEquip titulo="Alertas de faltas recorrentes" className={className}>
      <p className="text-xs text-slate-500">{CRITERIOS_ALERTA}</p>

      {!controlado && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="alerta-mes" className="text-xs text-slate-600">
              Mês dos alertas
            </Label>
            <Input
              id="alerta-mes"
              type="month"
              value={mesLocal}
              onChange={(e) => setMesLocal(e.target.value || hojeISO().slice(0, 7))}
              className="mt-1 w-40"
            />
          </div>
          <div>
            <Label htmlFor="alerta-obra" className="text-xs text-slate-600">
              Obra
            </Label>
            <select
              id="alerta-obra"
              value={obraLocal}
              onChange={(e) => setObraLocal(e.target.value)}
              className={inputCls + ' mt-1 w-56'}
            >
              <option value="">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-600" aria-live="polite">
            {alertas.length === 0
              ? 'Nenhuma falta recorrente no período.'
              : `${alertas.length} ${alertas.length === 1 ? 'colaborador em alerta' : 'colaboradores em alerta'}.`}
          </p>
        </div>
      )}

      {alertas.length === 0 ? (
        <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
          Nenhuma falta recorrente no período.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded border border-red-200">
          <table className="w-full min-w-[820px] text-sm">
            <caption className="sr-only">
              Colaboradores com faltas recorrentes em {mesEfetivo}
            </caption>
            <thead>
              <tr className="border-b bg-red-50 text-left text-[11px] uppercase tracking-wide text-red-800">
                <th scope="col" className="px-2 py-1.5">
                  Colaborador
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Função
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Empresa
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Obra(s)
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Faltas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atestados
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Total
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Motivo do alerta
                </th>
              </tr>
            </thead>
            <tbody>
              {alertas.map((al) => (
                <tr key={al.chave} className="border-b border-slate-100">
                  <th scope="row" className="px-2 py-1.5 text-left font-medium text-slate-800">
                    {al.nome}
                  </th>
                  <td className="px-2 py-1.5 text-slate-600">{al.funcao || '—'}</td>
                  <td className="px-2 py-1.5 text-slate-600">{al.empresa || '—'}</td>
                  <td className="px-2 py-1.5 text-slate-600">{al.obras.join(', ') || '—'}</td>
                  <td className="px-2 py-1.5 text-center font-semibold text-red-700">
                    {al.faltas}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-amber-700">
                    {al.atestados}
                  </td>
                  <td className="px-2 py-1.5 text-center font-bold text-red-800">
                    {al.totalAusencias}
                  </td>
                  <td className="px-2 py-1.5 text-xs text-slate-700">{motivosDe(al)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </CartaoEquip>
  )
}

export default PainelAlertasFaltas
