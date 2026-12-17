// Diálogo de criação RÁPIDA de colaborador a partir do lançamento do dia
// (ListaPresencasEfetivo): obra já vem pré-selecionada com o obraId do dia,
// salva via criarColaboradorSst com situacao 'Ativo' e devolve o registro
// criado para a lista do dia na hora (sem recarregar a página).
import { useState } from 'react'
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
import { useToast } from '@/hooks/use-toast'
import { criarColaboradorSst } from '@/services/seguranca'
import type { ColaboradorSst, EmpresaSst, FuncaoSst } from '@/types/seguranca'
import { inputCls } from './uiSst'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Obra já selecionada no lançamento do dia (pré-selecionada no diálogo). */
  obraId: string
  funcoes: FuncaoSst[]
  empresas: EmpresaSst[]
  obras: { id: string; nome: string }[]
  /** Chamado com o colaborador criado — quem chamada insere no state. */
  onCriado: (c: ColaboradorSst) => void
}

export function DialogNovoColaboradorDia({
  open,
  onOpenChange,
  obraId,
  funcoes,
  empresas,
  obras,
  onCriado,
}: Props) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [funcaoId, setFuncaoId] = useState('')
  const [empresaId, setEmpresaId] = useState('')
  const [obraSel, setObraSel] = useState(obraId)
  const [salvando, setSalvando] = useState(false)

  // Sincroniza a obra pré-selecionada sempre que o diálogo abre.
  function aoAbrir(v: boolean) {
    onOpenChange(v)
    if (v) {
      setObraSel(obraId)
      setNome('')
      setCpf('')
      setFuncaoId('')
      setEmpresaId('')
    }
  }

  async function salvar() {
    if (!nome.trim() || !funcaoId || !obraSel) {
      toast({ title: 'Preencha nome, função e obra', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const c = await criarColaboradorSst({
        nome: nome.trim(),
        cpf: cpf.replace(/\D/g, ''),
        funcao: funcaoId,
        empresa: empresaId || undefined,
        obra: obraSel,
        situacao: 'Ativo',
        os_assinada: false,
      } as never)
      toast({
        title: 'Colaborador cadastrado',
        description: `${c.nome} já aparece na lista do dia.`,
      })
      onCriado(c)
      aoAbrir(false)
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={aoAbrir}>
      <DialogContent className="bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo colaborador para o lançamento do dia</DialogTitle>
          <DialogDescription>
            Cadastro rápido com a obra do dia já selecionada — ele entra na lista de presenças na
            hora.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label htmlFor="novo-dia-nome">Nome completo *</Label>
            <Input
              id="novo-dia-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="off"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="novo-dia-cpf">CPF</Label>
              <Input
                id="novo-dia-cpf"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="novo-dia-funcao">Função *</Label>
              <select
                id="novo-dia-funcao"
                value={funcaoId}
                onChange={(e) => setFuncaoId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {funcoes.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="novo-dia-emp">Empresa</Label>
              <select
                id="novo-dia-emp"
                value={empresaId}
                onChange={(e) => setEmpresaId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {empresas.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="novo-dia-obra">Obra *</Label>
              <select
                id="novo-dia-obra"
                value={obraSel}
                onChange={(e) => setObraSel(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => aoAbrir(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => void salvar()}
            disabled={salvando}
            className="bg-blue-700 hover:bg-blue-800"
          >
            {salvando ? 'Salvando…' : 'Salvar e incluir no dia'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
