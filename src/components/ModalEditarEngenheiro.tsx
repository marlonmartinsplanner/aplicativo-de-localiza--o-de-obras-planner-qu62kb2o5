import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { Engenheiro } from '@/types'
import { atualizarEngenheiro } from '@/services/engenheiros'
import { SeletorCorEngenheiro } from '@/components/SeletorCorEngenheiro'
import { corDoEngenheiro } from '@/utils/corEngenheiro'
import { Pencil } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface Props {
  engenheiro: Engenheiro | null
  aberto: boolean
  aoFechar: () => void
  aoSalvar: (engAtualizado: Engenheiro) => void
}

/** Edição do engenheiro: nome, contato, cor do pin no mapa e ativo */
export function ModalEditarEngenheiro({ engenheiro, aberto, aoFechar, aoSalvar }: Props) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [ativo, setAtivo] = useState(true)
  const [cor, setCor] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (engenheiro) {
      setNome(engenheiro.nome || '')
      setEmail(engenheiro.email || '')
      setTelefone(engenheiro.telefone || '')
      setAtivo(engenheiro.ativo !== false)
      setCor(engenheiro.cor || '')
    }
  }, [engenheiro])

  if (!engenheiro) return null

  const handleSalvar = async () => {
    if (!nome.trim()) {
      toast({
        variant: 'destructive',
        title: 'Nome obrigatório',
        description: 'O nome do engenheiro não pode ficar vazio.',
      })
      return
    }
    setSalvando(true)
    try {
      const atualizado = await atualizarEngenheiro(engenheiro.id, {
        nome: nome.trim(),
        email: email.trim(),
        telefone: telefone.trim(),
        ativo,
        cor,
      })
      toast({
        title: 'Engenheiro atualizado',
        description: `Os dados de ${atualizado.nome} foram salvos com sucesso.`,
      })
      aoSalvar(atualizado)
      aoFechar()
    } catch (err) {
      console.error('Erro ao salvar engenheiro:', err)
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar',
        description: 'Não foi possível salvar as alterações do engenheiro.',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(open) => !open && aoFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <Pencil className="w-4 h-4 text-planner-blue" />
            Editar Engenheiro
          </DialogTitle>
          <DialogDescription className="text-xs">
            Atualize nome, contato, cor do pin no mapa e situação do engenheiro.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-nome-eng" className="text-xs font-semibold">
              Nome Completo do Engenheiro
            </Label>
            <Input id="edit-nome-eng" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email-eng" className="text-xs font-semibold">
              E-mail Corporativo
            </Label>
            <Input
              id="edit-email-eng"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-tel-eng" className="text-xs font-semibold">
              Telefone / WhatsApp
            </Label>
            <Input
              id="edit-tel-eng"
              type="tel"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />
          </div>

          <SeletorCorEngenheiro
            valor={cor}
            aoMudar={setCor}
            corAtualHash={corDoEngenheiro(engenheiro.id)}
          />

          <div className="flex items-center justify-between rounded-lg border p-2.5">
            <Label htmlFor="edit-ativo-eng" className="text-xs font-semibold">
              Ativo no cadastro
            </Label>
            <Switch id="edit-ativo-eng" checked={ativo} onCheckedChange={setAtivo} />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-end">
          <Button variant="outline" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button
            onClick={handleSalvar}
            disabled={salvando}
            className="bg-planner-blue hover:bg-planner-blue-dark text-white"
          >
            {salvando ? 'Salvando...' : 'Salvar Alterações'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
