// Módulo D — QUALIDADE: Painel, FVS, RNC e RTNC.
import { useCallback, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { AZUL_QUAL } from '@/components/qualidade/uiQual'
import AbaPainelQual from '@/components/qualidade/AbaPainelQual'
import AbaFvs from '@/components/qualidade/AbaFvs'
import AbaRnc from '@/components/qualidade/AbaRnc'
import AbaRtnc from '@/components/qualidade/AbaRtnc'
import AbaCatalogoQualidade from '@/components/qualidade/AbaCatalogoQualidade'

type Aba = 'painel' | 'fvs' | 'rnc' | 'rtnc' | 'cat-anomalias' | 'cat-origens'

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'painel', rotulo: 'Painel' },
  { id: 'fvs', rotulo: 'FVS' },
  { id: 'rnc', rotulo: 'RNC' },
  { id: 'rtnc', rotulo: 'RTNC' },
  { id: 'cat-anomalias', rotulo: 'Catálogo de anomalias' },
  { id: 'cat-origens', rotulo: 'Catálogo de origens' },
]

export default function Qualidade() {
  const [aba, setAba] = useState<Aba>('painel')
  const [rncAbrir, setRncAbrir] = useState<string | null>(null)

  // Painel/FVS → abrir a RNC direto na ficha da aba RNC.
  const aoAbrirRnc = useCallback((id: string) => {
    setRncAbrir(id)
    setAba('rnc')
  }, [])

  return (
    <div className="relative min-h-dvh bg-slate-950/85">
      <ArteFundoPlanner />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <Navbar />
        <main className="flex-1 space-y-4 p-3 sm:p-4">
          <div className="overflow-x-auto">
            <div
              className="flex gap-1 rounded-lg bg-white/95 p-1 shadow"
              role="tablist"
              aria-label="Seções da Qualidade"
            >
              {ABAS.map((a) => (
                <button
                  key={a.id}
                  role="tab"
                  aria-selected={aba === a.id}
                  onClick={() => setAba(a.id)}
                  className={
                    'min-h-11 flex-1 whitespace-nowrap rounded-md px-4 text-sm font-bold transition ' +
                    (aba === a.id ? 'text-white shadow' : 'text-slate-600 hover:bg-slate-100')
                  }
                  style={aba === a.id ? { backgroundColor: AZUL_QUAL } : undefined}
                >
                  {a.rotulo}
                </button>
              ))}
            </div>
          </div>
          <div>
            {aba === 'painel' && <AbaPainelQual aoAbrirRnc={aoAbrirRnc} />}
            {aba === 'fvs' && <AbaFvs />}
            {aba === 'rnc' && (
              <AbaRnc idAbrir={rncAbrir} aoConsumirAbrir={() => setRncAbrir(null)} />
            )}
            {aba === 'rtnc' && <AbaRtnc />}
            {aba === 'cat-anomalias' && <AbaCatalogoQualidade tipo="anomalias" />}
            {aba === 'cat-origens' && <AbaCatalogoQualidade tipo="origens" />}
          </div>
        </main>
      </div>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #relatorio-rtnc, #relatorio-rtnc * { visibility: visible; }
          #relatorio-rtnc { position: absolute; inset: 0; padding: 12px; }
        }
        @media print {
          .print-paginated { break-inside: avoid; }
        }
      `}</style>
      <style>{`@media print { nav, aside { display: none !important; } }`}</style>
    </div>
  )
}
