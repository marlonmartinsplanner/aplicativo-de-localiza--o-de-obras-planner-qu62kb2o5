// Combobox com busca de itens SST (código + descrição) — usado no lançamento
// da inspeção de canteiro (FOR-SST-08). Popover + Command do shadcn: digite
// para filtrar por código ou descrição e escolha o item do catálogo.

import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ItemCatalogoSst } from '@/services/catalogoSst'

export default function ComboboxItemSst({
  itens,
  valor,
  aoEscolher,
  placeholder = 'Buscar item SST por código ou descrição…',
  disabled,
}: {
  itens: ItemCatalogoSst[]
  valor: string
  aoEscolher: (item: ItemCatalogoSst) => void
  placeholder?: string
  disabled?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return itens
    return itens.filter(
      (i) => i.codigo.toLowerCase().includes(q) || (i.descricao || '').toLowerCase().includes(q),
    )
  }, [itens, busca])

  const selecionado = itens.find((i) => i.id === valor)

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn(
            'w-full justify-between font-normal',
            !selecionado && 'text-muted-foreground',
          )}
        >
          <span className="truncate">
            {selecionado
              ? `${selecionado.codigo} — ${selecionado.descricao || '(sem descrição)'}`
              : placeholder}
          </span>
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
              placeholder="Digite o código (SST-…) ou a descrição…"
              aria-label="Buscar item de inspeção SST"
            />
          </div>
          <CommandList>
            <CommandEmpty>Nenhum item SST encontrado para essa busca.</CommandEmpty>
            <CommandGroup>
              {filtrados.map((i) => (
                <CommandItem
                  key={i.id}
                  value={i.id}
                  onSelect={() => {
                    aoEscolher(i)
                    setAberto(false)
                    setBusca('')
                  }}
                  className="text-sm"
                >
                  <Check
                    className={cn('mr-2 h-4 w-4', valor === i.id ? 'opacity-100' : 'opacity-0')}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-semibold text-slate-700">{i.codigo}</span>
                  <span className="ml-2 truncate text-slate-600">
                    {i.descricao || '(sem descrição — edite no catálogo)'}
                  </span>
                  {i.area && (
                    <span className="ml-auto text-[10px] text-slate-400">Área {i.area}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
