// Combobox pesquisável de destino para transferência de equipamento:
// escolha entre as obras (com busca por código/nome) ou o Almoxarifado central.
// Padrão visual do ComboboxItemSst (Popover + Command do shadcn).
import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, Search, Warehouse } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Obra } from '@/types'

export type DestinoEquipamento = { tipo: 'obra'; id: string } | { tipo: 'almoxarifado' }

/** Valor-sentinela do combobox para o destino "Almoxarifado central". */
export const ALMOX_DESTINO = '__almoxarifado__'

export default function ComboboxDestinoEquipamento({
  obras,
  valor,
  aoEscolher,
  disabled,
}: {
  obras: Obra[]
  /** valor atual: "" = nada selecionado; ALMOX_DESTINO = almoxarifado; senão id da obra */
  valor: string
  aoEscolher: (destino: DestinoEquipamento) => void
  disabled?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return obras
    return obras.filter(
      (o) => o.nome.toLowerCase().includes(q) || (o.codigo || '').toLowerCase().includes(q),
    )
  }, [obras, busca])

  const rotulo =
    valor === ALMOX_DESTINO
      ? 'Almoxarifado central'
      : (() => {
          const o = obras.find((x) => x.id === valor)
          return o ? `${o.codigo} — ${o.nome}` : ''
        })()

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn('w-full justify-between font-normal', !rotulo && 'text-muted-foreground')}
        >
          <span className="truncate">{rotulo || 'Buscar obra ou escolher Almoxarifado…'}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
            <CommandInput
              value={busca}
              onValueChange={setBusca}
              placeholder="Digite o código ou o nome da obra…"
              aria-label="Buscar obra de destino"
            />
          </div>
          <CommandList>
            <CommandEmpty>Nenhuma obra encontrada para essa busca.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                key={ALMOX_DESTINO}
                value={ALMOX_DESTINO}
                onSelect={() => {
                  aoEscolher({ tipo: 'almoxarifado' })
                  setAberto(false)
                  setBusca('')
                }}
                className="text-sm"
              >
                <Check
                  className={cn(
                    'mr-2 h-4 w-4',
                    valor === ALMOX_DESTINO ? 'opacity-100' : 'opacity-0',
                  )}
                  aria-hidden="true"
                />
                <Warehouse className="mr-2 h-4 w-4 text-slate-500" aria-hidden="true" />
                <span className="font-semibold text-slate-700">Almoxarifado central</span>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Obras">
              {filtradas.map((o) => (
                <CommandItem
                  key={o.id}
                  value={o.id}
                  onSelect={() => {
                    aoEscolher({ tipo: 'obra', id: o.id })
                    setAberto(false)
                    setBusca('')
                  }}
                  className="text-sm"
                >
                  <Check
                    className={cn('mr-2 h-4 w-4', valor === o.id ? 'opacity-100' : 'opacity-0')}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-semibold text-slate-700">{o.codigo}</span>
                  <span className="ml-2 truncate text-slate-600">{o.nome}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
