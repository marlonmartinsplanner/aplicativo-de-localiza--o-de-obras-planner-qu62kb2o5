// Janela completa de detalhes do material (E-2): dados cadastrais, posição de
// estoque e últimos movimentos (entradas/saídas).
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import type { EntradaMaterial, Material, SaidaMaterial } from '@/types/almoxarifado'
import { dataBR, numeroBR } from './uiAlm'

interface Props {
  material: Material | null
  entradas: EntradaMaterial[]
  saidas: SaidaMaterial[]
  onClose: () => void
  onEditar: (m: Material) => void
}

export function DialogDetalheMaterial({ material, entradas, saidas, onClose, onEditar }: Props) {
  if (!material) return null
  const abaixo = material.estoque_atual <= material.estoque_minimo
  return (
    <Dialog open={Boolean(material)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{material.descricao}</DialogTitle>
          <DialogDescription>
            Código {material.codigo} · Categoria {material.categoria} ·{' '}
            {material.ativo ? 'Ativo' : 'Inativo'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Estoque atual</p>
            <p className="text-lg font-semibold">
              {numeroBR(material.estoque_atual)} {material.unidade}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Estoque mínimo</p>
            <p className="text-lg font-semibold">{numeroBR(material.estoque_minimo)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Categoria</p>
            <p className="font-medium">{material.categoria}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Unidade</p>
            <p className="font-medium">{material.unidade}</p>
          </div>
        </div>

        {abaixo && (
          <Badge variant="destructive" className="w-fit">
            Abaixo do estoque mínimo
          </Badge>
        )}

        <Separator />

        <div>
          <h4 className="mb-2 text-sm font-semibold">Últimas entradas</h4>
          {entradas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma entrada registrada.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {entradas.slice(0, 8).map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>
                    {numeroBR(e.quantidade)} {material.unidade} · {e.fornecedor || '—'}
                  </span>
                  <span className="text-muted-foreground">{dataBR(e.data)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold">Últimas saídas</h4>
          {saidas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma saída registrada.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {saidas.slice(0, 8).map((s) => (
                <li key={s.id} className="flex justify-between gap-2">
                  <span>
                    {numeroBR(s.quantidade)} {material.unidade} · {s.entregue_para || '—'}
                  </span>
                  <span className="text-muted-foreground">{dataBR(s.data)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
          <Button type="button" onClick={() => onEditar(material)}>
            Editar material
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
