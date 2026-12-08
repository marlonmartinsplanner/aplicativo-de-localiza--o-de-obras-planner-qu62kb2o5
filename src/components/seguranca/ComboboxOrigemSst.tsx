// Combobox com busca de origens de falha OFS-01..OFS-20 — escolha em lista
// a partir do catálogo (sem texto livre) na classificação da não conformidade.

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
import type { OrigemCatalogoSst } from '@/services/catalogoSst'

export default function ComboboxOrigemSst({
  origens,
  valor,
  aoEscolher,
  disabled,
}: {
  origens: OrigemCatalogoSst[]
  valor: string
  aoEscolher: (origem: OrigemCatalogoSst) => void
  disabled?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return origens
    return origens.filter(
      (o) => o.codigo.toLowerCase().includes(q) || (o.descricao || '').toLowerCase().includes(q),
    )
  }, [origens, busca])

  const selecionada = origens.find((o) => o.id === valor)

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
            !selecionada && 'text-muted-foreground',
          )}
        >
          <span className="truncate">
            {selecionada
              ? `${selecionada.codigo} — ${selecionada.descricao || '(sem descrição)'}`
              : 'Selecione a origem da falha (OFS-01…OFS-20)…'}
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
              placeholder="Digite o código (OFS-…) ou a origem…"
              aria-label="Buscar origem de falha OFS"
            />
          </div>
          <CommandList>
            <CommandEmpty>Nenhuma origem encontrada para essa busca.</CommandEmpty>
            <CommandGroup>
              {filtradas.map((o) => (
                <CommandItem
                  key={o.id}
                  value={o.id}
                  onSelect={() => {
                    aoEscolher(o)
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
                  <span className="ml-2 truncate text-slate-600">
                    {o.descricao || '(sem descrição — edite no catálogo)'}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
