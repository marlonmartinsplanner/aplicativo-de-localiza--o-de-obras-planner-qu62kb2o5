// Página "Segurança do Trabalho (SST)" — FASE 1 (MVP de campo).
// Sub-abas: Colaboradores, Efetivo, EPI, DDS, Parâmetros.
// Substitui o módulo antigo "Rotina" (src/pages/seguranca/ permanece no disco, sem referência).
import { useState } from 'react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AbaColaboradores from '@/components/seguranca/AbaColaboradores'
import AbaEfetivo from '@/components/seguranca/AbaEfetivo'
import AbaEpi from '@/components/seguranca/AbaEpi'
import AbaDds from '@/components/seguranca/AbaDds'
import AbaParametrosNormativos from '@/components/seguranca/AbaParametrosNormativos'

const SUB_ABAS = [
  { id: 'colaboradores', rotulo: 'Colaboradores' },
  { id: 'efetivo', rotulo: 'Efetivo' },
  { id: 'epi', rotulo: 'EPI' },
  { id: 'dds', rotulo: 'DDS' },
  { id: 'parametros', rotulo: 'Parâmetros' },
] as const

type SubAba = (typeof SUB_ABAS)[number]['id']

export default function Seguranca() {
  const [subAba, setSubAba] = useState<SubAba>('colaboradores')

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Segurança do Trabalho</h1>
          <p className="text-sm text-slate-600">
            Prontuário de SST, efetivo diário, EPI com controle de CA, DDS diário e parâmetros
            normativos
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

        {subAba === 'colaboradores' && <AbaColaboradores />}
        {subAba === 'efetivo' && <AbaEfetivo />}
        {subAba === 'epi' && <AbaEpi />}
        {subAba === 'dds' && <AbaDds />}
        {subAba === 'parametros' && <AbaParametrosNormativos />}
      </main>
    </div>
  )
}
