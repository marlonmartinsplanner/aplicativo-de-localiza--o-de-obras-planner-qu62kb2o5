// Combobox com busca para campos de catálogo (anomalias / origens de falha).
// Usa Popover + Command (cmdk) do kit shadcn já instalado.
import { useMemo, useState } from 'react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ChevronDown, Check } from 'lucide-react'

export interface OpcaoCombobox {
  valor: string
  /** texto mostrado + usado na busca */
  rotulo: string
  /** texto secundário (ex.: descrição do catálogo) */
  detalhe?: string
}

export function ComboboxCatalogo({
  id,
  valor,
  opcoes,
  aoTrocar,
  placeholder = 'Selecione…',
  placeholderBusca = 'Buscar…',
  vazio = 'Nenhum item encontrado.',
  permitirLivre = true,
  rotuloLivre = 'Usar valor digitado',
  disabled = false,
  className,
}: {
  id?: string
  valor: string
  opcoes: OpcaoCombobox[]
  aoTrocar: (v: string) => void
  placeholder?: string
  placeholderBusca?: string
  vazio?: string
  /** quando true, Enter com busca sem resultado usa o texto digitado como valor */
  permitirLivre?: boolean
  rotuloLivre?: string
  disabled?: boolean
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const selecionada = useMemo(() => opcoes.find((o) => o.valor === valor) || null, [opcoes, valor])

  const livreExata = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return t.length > 0 && opcoes.some((o) => o.rotulo.toLowerCase() === t)
  }, [busca, opcoes])

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn(
            'h-11 w-full justify-between truncate bg-white font-normal text-slate-900',
            !selecionada && 'text-slate-500',
            className,
          )}
        >
          <span className="truncate">
            {selecionada ? selecionada.rotulo : valor || placeholder}
          </span>
          <ChevronDown aria-hidden="true" className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={true}>
          <CommandInput placeholder={placeholderBusca} value={busca} onValueChange={setBusca} />
          <CommandList>
            <CommandEmpty>
              {permitirLivre && busca.trim() && !livreExata ? (
                <CommandItem
                  value={'__livre__' + busca}
                  onSelect={() => {
                    aoTrocar(busca.trim())
                    setAberto(false)
                    setBusca('')
                  }}
                >
                  {rotuloLivre}: “{busca.trim()}”
                </CommandItem>
              ) : (
                vazio
              )}
            </CommandEmpty>
            <CommandGroup>
              {opcoes.map((o) => (
                <CommandItem
                  key={o.valor}
                  value={o.rotulo}
                  onSelect={() => {
                    aoTrocar(o.valor)
                    setAberto(false)
                    setBusca('')
                  }}
                >
                  <Check
                    aria-hidden="true"
                    className={cn('mr-1 h-4 w-4', o.valor === valor ? 'opacity-100' : 'opacity-0')}
                  />
                  <span className="truncate">{o.rotulo}</span>
                  {o.detalhe && (
                    <span className="ml-1 truncate text-xs text-slate-500">· {o.detalhe}</span>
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
