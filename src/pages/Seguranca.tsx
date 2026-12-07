// Página "Segurança do Trabalho (SST)" — FASES 1 + 2.
// Fase 1: Colaboradores, Efetivo, EPI, DDS, Parâmetros.
// Fase 2 (controle de risco): APR → OS → PT → Inspeções de canteiro, entre DDS e Parâmetros.
import { useState } from 'react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AbaColaboradores from '@/components/seguranca/AbaColaboradores'
import AbaEfetivo from '@/components/seguranca/AbaEfetivo'
import AbaEpi from '@/components/seguranca/AbaEpi'
import AbaDds from '@/components/seguranca/AbaDds'
import AbaApr from '@/components/seguranca/AbaApr'
import AbaOs from '@/components/seguranca/AbaOs'
import AbaPt from '@/components/seguranca/AbaPt'
import AbaInspecoes from '@/components/seguranca/AbaInspecoes'
import AbaParametrosNormativos from '@/components/seguranca/AbaParametrosNormativos'

const SUB_ABAS = [
  { id: 'colaboradores', rotulo: 'Colaboradores' },
  { id: 'efetivo', rotulo: 'Efetivo' },
  { id: 'epi', rotulo: 'EPI' },
  { id: 'dds', rotulo: 'DDS' },
  { id: 'apr', rotulo: 'APR' },
  { id: 'os', rotulo: 'OS' },
  { id: 'pt', rotulo: 'PT' },
  { id: 'inspecoes', rotulo: 'Inspeções' },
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
            Prontuário de SST, efetivo diário, EPI com controle de CA, DDS diário, APR/OS/PT,
            inspeções de canteiro e parâmetros normativos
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
        {subAba === 'apr' && <AbaApr />}
        {subAba === 'os' && <AbaOs />}
        {subAba === 'pt' && <AbaPt />}
        {subAba === 'inspecoes' && <AbaInspecoes />}
        {subAba === 'parametros' && <AbaParametrosNormativos />}
      </main>
    </div>
  )
}
