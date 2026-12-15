// Aba "Transferências" — histórico geral das transferências de equipamentos
// (coleção equip_transferencias, gravada somente pelo hook equipamentos.pb.js).
// Filtros: busca livre (código/descrição/obra/usuário), obra envolvida e período.
// Exporta .xlsx com a identidade Planner (baixarXlsxPlanner).
import { useEffect, useMemo, useState } from 'react'
import { Download, Warehouse } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BadgeStatusEquip, CartaoEquip, Carregando, Vazio, dataHoraBR, inputCls } from './uiEquip'
import { listarTransferencias, exportarTransferenciasXlsx } from '@/services/equipamentos'
import { listarObras as listarObrasSvc } from '@/services/obras'
import type { Obra } from '@/types'
import type { TransferenciaEquip } from '@/types/equipamentos'

function rotuloLugar(almox: boolean, nomeObra?: string) {
  return almox || !nomeObra ? 'Almoxarifado central' : nomeObra
}

export function AbaTransferencias() {
  const [transferencias, setTransferencias] = useState<TransferenciaEquip[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [obraFiltro, setObraFiltro] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')

  useEffect(() => {
    listarTransferencias('')
      .then(setTransferencias)
      .catch(() => setTransferencias([]))
      .finally(() => setCarregando(false))
    listarObrasSvc()
      .then(setObras)
      .catch(() => setObras([]))
  }, [])

  const obrasComMovto = useMemo(() => {
    const ids = new Set<string>()
    for (const t of transferencias) {
      if (t.obra_origem) ids.add(t.obra_origem)
      if (t.obra_destino) ids.add(t.obra_destino)
    }
    return obras.filter((o) => ids.has(o.id))
  }, [transferencias, obras])

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return transferencias.filter((t) => {
      if (obraFiltro && t.obra_origem !== obraFiltro && t.obra_destino !== obraFiltro) return false
      if (de && (t.data || '') < `${de} 00:00:00.000Z`) return false
      if (ate && (t.data || '') > `${ate} 23:59:59.999Z`) return false
      if (!q) return true
      const partes = [
        t.expand?.ativo?.codigo_caf,
        t.expand?.ativo?.descricao,
        t.expand?.obra_origem?.nome,
        t.expand?.obra_destino?.nome,
        t.usuario,
        t.observacao,
      ]
      return partes.some((p) => (p || '').toLowerCase().includes(q))
    })
  }, [transferencias, busca, obraFiltro, de, ate])

  const nomeObra = (id: string | '') => obras.find((o) => o.id === id)?.nome || ''

  if (carregando) return <Carregando />

  return (
    <div className="space-y-3">
      <CartaoEquip>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="transf-busca" className="mb-1 block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <input
              id="transf-busca"
              className={inputCls}
              placeholder="Código, descrição, obra, usuário…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="transf-obra" className="mb-1 block text-sm font-medium text-slate-700">
              Obra envolvida
            </label>
            <select
              id="transf-obra"
              className={inputCls}
              value={obraFiltro}
              onChange={(e) => setObraFiltro(e.target.value)}
            >
              <option value="">Todas</option>
              {obrasComMovto.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo ? `${o.codigo} — ${o.nome}` : o.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="transf-de" className="mb-1 block text-sm font-medium text-slate-700">
              De
            </label>
            <input
              id="transf-de"
              type="date"
              className={inputCls}
              value={de}
              onChange={(e) => setDe(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="transf-ate" className="mb-1 block text-sm font-medium text-slate-700">
              Até
            </label>
            <input
              id="transf-ate"
              type="date"
              className={inputCls}
              value={ate}
              onChange={(e) => setAte(e.target.value)}
            />
          </div>
        </div>
        o{' '}
      </CartaoEquip>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {filtradas.length} transferência{filtradas.length === 1 ? '' : 's'}
          {filtradas.length !== transferencias.length && ` (de ${transferencias.length})`}
        </p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-9"
          disabled={filtradas.length === 0}
          onClick={() => exportarTransferenciasXlsx(filtradas)}
        >
          <Download className="mr-1.5 h-4 w-4" aria-hidden="true" /> Exportar (.xlsx)
        </Button>
      </div>

      {filtradas.length === 0 ? (
        <Vazio>Nenhuma transferência registrada.</Vazio>
      ) : (
        <ol className="space-y-2">
          {filtradas.map((t) => {
            const almox = t.origem_almoxarifado || t.destino_almoxarifado
            return (
              <li key={t.id}>
                <CartaoEquip className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <span className="font-mono text-sm font-semibold text-slate-800">
                    {t.expand?.ativo?.codigo_caf || '—'}
                  </span>
                  <span className="text-sm font-medium text-slate-700">
                    {t.expand?.ativo?.descricao || 'Equipamento'}
                  </span>
                  {almox && (
                    <span className="inline-flex items-center rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800">
                      <Warehouse className="mr-1 h-3 w-3" aria-hidden="true" /> Almoxarifado central
                    </span>
                  )}
                  <span className="ml-auto text-sm text-slate-700">
                    <span className="font-medium">
                      {rotuloLugar(t.origem_almoxarifado, t.expand?.obra_origem?.nome)}
                    </span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="font-medium">
                      {rotuloLugar(t.destino_almoxarifado, t.expand?.obra_destino?.nome)}
                    </span>
                  </span>
                  {t.observacao && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                      {t.observacao}
                    </span>
                  )}
                  <span className="w-full text-[11px] text-slate-500">
                    {dataHoraBR(t.data)} · por {t.usuario || '—'}
                  </span>
                </CartaoEquip>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
