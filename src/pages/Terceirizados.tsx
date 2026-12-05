// Aba "Terceirizados" — FASE 1 da Gestão de Contratos de Empreiteiros.
// Sub-abas: Empreiteiros, Catálogo de Serviços, Contratos, FVS e Medições.
// Painel de alertas do módulo 2.8 (Fase 1) no topo.
import { useCallback, useEffect, useState } from 'react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import {
  AbaEmpreiteiros,
  AbaCatalogo,
  AbaContratos,
  AbaFvs,
  AbaMedicoes,
} from '@/components/terceirizados'
import PainelAlertas from '@/components/terceirizados/PainelAlertas'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

const SUB_ABAS = [
  { id: 'empreiteiros', rotulo: 'Empreiteiros' },
  { id: 'catalogo', rotulo: 'Catálogo de Serviços' },
  { id: 'contratos', rotulo: 'Contratos' },
  { id: 'fvs', rotulo: 'FVS' },
  { id: 'medicoes', rotulo: 'Medições' },
] as const

type SubAba = (typeof SUB_ABAS)[number]['id']

export function Terceirizados() {
  const { toast } = useToast()
  const [subAba, setSubAba] = useState<SubAba>('empreiteiros')
  const [atualizarChave, setAtualizarChave] = useState(0)

  // Recarrega tudo quando qualquer aba dispara mutação (contexto compartilhado simples)
  const aoMudar = useCallback(() => setAtualizarChave((k) => k + 1), [])

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Terceirizados</h1>
          <p className="text-sm text-slate-600">
            Gestão de contratos de empreiteiros — Fase 1 (cadastros, contratos, FVS e medições com
            bloqueios)
          </p>
        </div>

        <Tabs value={subAba} onValueChange={(v) => setSubAba(v as SubAba)} className="space-y-4">
          <TabsList className="flex w-full flex-wrap gap-1 bg-white/90">
            {SUB_ABAS.map((s) => (
              <TabsTrigger
                key={s.id}
                value={s.id}
                className="data-[state=active]:bg-[#2196d3] data-[state=active]:text-white"
              >
                {s.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* Painel de alertas sempre visível (módulo 2.8) */}
        <PainelAlertas chave={atualizarChave} />

        {subAba === 'empreiteiros' && <AbaEmpreiteiros key={atualizarChave} aoMudar={aoMudar} />}
        {subAba === 'catalogo' && <AbaCatalogo key={atualizarChave} />}
        {subAba === 'contratos' && <AbaContratos key={atualizarChave} />}
        {subAba === 'fvs' && <AbaFvs key={atualizarChave} />}
        {subAba === 'medicoes' && <AbaMedicoes key={atualizarChave} />}
      </main>
    </div>
  )
}
