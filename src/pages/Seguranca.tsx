import { useCallback, useEffect, useState } from 'react'
import Navbar from '@/components/Navbar'
import ArteFundoPlanner from '@/components/ArteFundoPlanner'
import { useAuth } from '../contexts/AuthContext'
import { listarObras } from '../services/obras'
import { listarDds, listarAprs, listarEpis, listarAcidentes } from '../services/rotina'
import type { Obra } from '../types/index'
import type { Dds, Apr, Epi, Acidente } from '../types/rotina'
import AbaDds from './seguranca/AbaDds'
import AbaApr from './seguranca/AbaApr'
import AbaEpiEpc from './seguranca/AbaEpiEpc'
import AbaAcidentes from './seguranca/AbaAcidentes'

type SubAba = 'dds' | 'apr' | 'epi' | 'acidentes'

const SUB_ABAS: { id: SubAba; rotulo: string }[] = [
  { id: 'dds', rotulo: 'DDS' },
  { id: 'apr', rotulo: 'APR' },
  { id: 'epi', rotulo: 'EPI/EPC' },
  { id: 'acidentes', rotulo: 'Acidentes e Incidentes' },
]

export default function Seguranca() {
  useAuth() // rota protegida — login obrigatório
  const [obras, setObras] = useState<Obra[]>([])
  const [obraId, setObraId] = useState('')
  const [subAba, setSubAba] = useState<SubAba>('dds')
  const [dds, setDds] = useState<Dds[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [epis, setEpis] = useState<Epi[]>([])
  const [acidentes, setAcidentes] = useState<Acidente[]>([])
  const [carregando, setCarregando] = useState(true)

  const recarregar = useCallback(() => {
    if (!obraId) return
    Promise.all([
      listarDds({ obra: obraId }),
      listarAprs({ obra: obraId }),
      listarEpis({ obra: obraId }),
      listarAcidentes({ obra: obraId }),
    ])
      .then(([d, a, e, ac]) => {
        setDds(d)
        setAprs(a)
        setEpis(e)
        setAcidentes(ac)
      })
      .catch((err) => console.error(err))
  }, [obraId])

  useEffect(() => {
    listarObras({ sort: 'codigo' })
      .then((os) => {
        setObras(os)
        setObraId((atual) => atual || (os[0]?.id ?? ''))
      })
      .catch((err) => console.error(err))
      .finally(() => setCarregando(false))
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative z-10 mx-auto max-w-6xl space-y-4 px-4 pb-10 pt-4">
        <header>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Segurança</h1>
          <p className="text-sm text-slate-400">
            DDS, APR, EPI/EPC e acidentes — regras-mestras do Manual 2026 (Fase 1 — Rotina de
            Campo).
          </p>
        </header>

        {/* Seletor de obra */}
        <ObraSelector obras={obras} obraId={obraId} onChange={setObraId} carregando={carregando} />

        {/* Sub-abas */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seções de Segurança">
          {SUB_ABAS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={subAba === s.id}
              onClick={() => setSubAba(s.id)}
              className={
                'rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ' +
                (subAba === s.id
                  ? 'border-sky-500 bg-sky-900/60 text-white'
                  : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800/60')
              }
            >
              {s.rotulo}
            </button>
          ))}
        </div>

        {subAba === 'dds' && <AbaDds obraId={obraId} dds={dds} aoSalvar={recarregar} />}
        {subAba === 'apr' && <AbaApr obraId={obraId} aprs={aprs} aoSalvar={recarregar} />}
        {subAba === 'epi' && <AbaEpiEpc obraId={obraId} epis={epis} aoSalvar={recarregar} />}
        {subAba === 'acidentes' && (
          <AbaAcidentes obraId={obraId} acidentes={acidentes} aoSalvar={recarregar} />
        )}
      </main>
    </div>
  )
}

function ObraSelector({
  obras,
  obraId,
  onChange,
  carregando,
}: {
  obras: Obra[]
  obraId: string
  onChange: (id: string) => void
  carregando: boolean
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 max-w-md flex-1">
        <label htmlFor="seg-obra" className="mb-1 block text-sm font-medium text-slate-300">
          Obra
        </label>
        <select
          id="seg-obra"
          value={obraId}
          onChange={(e) => onChange(e.target.value)}
          disabled={carregando}
          className="w-full rounded-md border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <option value="">{carregando ? 'Carregando…' : 'Selecione uma obra'}</option>
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.codigo} — {o.nome}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
