// Aba "Almoxarifado" — controle de materiais de canteiro.
// Sub-abas: Estoque, Materiais, Entradas, Saídas, Requisições.
import { useState } from 'react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AbaEstoque from '@/components/almoxarifado/AbaEstoque'
import AbaMateriais from '@/components/almoxarifado/AbaMateriais'
import AbaEntradas from '@/components/almoxarifado/AbaEntradas'
import AbaSaidas from '@/components/almoxarifado/AbaSaidas'
import AbaRequisicoes from '@/components/almoxarifado/AbaRequisicoes'

const SUB_ABAS = [
  { id: 'estoque', rotulo: 'Estoque' },
  { id: 'materiais', rotulo: 'Materiais' },
  { id: 'entradas', rotulo: 'Entradas' },
  { id: 'saidas', rotulo: 'Saídas' },
  { id: 'requisicoes', rotulo: 'Requisições' },
] as const

type SubAba = (typeof SUB_ABAS)[number]['id']

export default function Almoxarifado() {
  const [subAba, setSubAba] = useState<SubAba>('estoque')

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Almoxarifado</h1>
          <p className="text-sm text-slate-600">
            Controle de materiais — estoque mínimo, entradas com inspeção, saídas e requisições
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

        {subAba === 'estoque' && <AbaEstoque />}
        {subAba === 'materiais' && <AbaMateriais />}
        {subAba === 'entradas' && <AbaEntradas />}
        {subAba === 'saidas' && <AbaSaidas />}
        {subAba === 'requisicoes' && <AbaRequisicoes />}
      </main>
    </div>
  )
}
