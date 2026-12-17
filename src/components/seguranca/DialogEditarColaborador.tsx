// Diálogo de EDIÇÃO de colaborador do SST — espelha o cadastro rápido da
// AbaColaboradores com os campos completos do registro pré-preenchidos.
// Grava via atualizarColaboradorSst e pede recarga da lista ao salvar.
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { atualizarColaboradorSst } from '@/services/seguranca'
import type { ColaboradorSst, SituacaoColab } from '@/types/seguranca'
import { inputCls } from './uiSst'

const SITUACOES: SituacaoColab[] = ['Ativo', 'Afastado', 'Férias', 'Desligado']

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  colaborador: ColaboradorSst | null
  funcoes: { id: string; nome: string }[]
  empresas: { id: string; nome: string }[]
  obras: { id: string; nome: string }[]
  onSalvo: () => void
}

export function DialogEditarColaborador({
  open,
  onOpenChange,
  colaborador,
  funcoes,
  empresas,
  obras,
  onSalvo,
}: Props) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [matricula, setMatricula] = useState('')
  const [funcaoId, setFuncaoId] = useState('')
  const [empresaId, setEmpresaId] = useState('')
  const [obraId, setObraId] = useState('')
  const [admissao, setAdmissao] = useState('')
  const [situacao, setSituacao] = useState<SituacaoColab>('Ativo')
  const [aso, setAso] = useState('')
  const [treinamento, setTreinamento] = useState('')
  const [contato, setContato] = useState('')
  const [uniforme, setUniforme] = useState('')
  const [calcado, setCalcado] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open || !colaborador) return
    setNome(colaborador.nome || '')
    setCpf(colaborador.cpf || '')
    setMatricula(colaborador.matricula || '')
    setFuncaoId(
      (typeof colaborador.funcao === 'object' ? colaborador.funcao?.id : colaborador.funcao) || '',
    )
    setEmpresaId(
      (typeof colaborador.empresa === 'object' ? colaborador.empresa?.id : colaborador.empresa) ||
        '',
    )
    setObraId(
      (typeof colaborador.obra === 'object' ? colaborador.obra?.id : colaborador.obra) || '',
    )
    setAdmissao(colaborador.admissao?.slice(0, 10) || '')
    setSituacao(colaborador.situacao || 'Ativo')
    setAso(colaborador.aso_validade?.slice(0, 10) || '')
    setTreinamento(colaborador.treinamento_validade?.slice(0, 10) || '')
    setContato(colaborador.contato_emergencia || '')
    setUniforme(colaborador.tamanho_uniforme || '')
    setCalcado(colaborador.tamanho_calcado || '')
  }, [open, colaborador])

  async function salvar() {
    if (!colaborador) return
    if (!nome.trim() || !funcaoId || !obraId) {
      toast({ title: 'Preencha nome, função e obra', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await atualizarColaboradorSst(colaborador.id, {
        nome: nome.trim(),
        cpf: cpf.replace(/\D/g, ''),
        matricula: matricula.trim(),
        funcao: funcaoId,
        empresa: empresaId || '',
        obra: obraId,
        admissao: admissao || '',
        situacao,
        aso_validade: aso || '',
        treinamento_validade: treinamento || '',
        contato_emergencia: contato.trim(),
        tamanho_uniforme: uniforme.trim(),
        tamanho_calcado: calcado.trim(),
      } as never)
      toast({ title: 'Colaborador atualizado' })
      onSalvo()
      onOpenChange(false)
    } catch {
      toast({
        title: 'Erro ao salvar',
        description:
          'Não foi possível gravar as alterações. Sem alçada de edição em Segurança, a gravação é recusada pelo servidor.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle>Editar colaborador</DialogTitle>
          <DialogDescription>
            Atualize os dados do prontuário de {colaborador?.nome || ''}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label htmlFor="ed-nome">Nome completo *</Label>
            <Input
              id="ed-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="off"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-cpf">CPF</Label>
              <Input
                id="ed-cpf"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ed-matricula">Matrícula</Label>
              <Input
                id="ed-matricula"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-funcao">Função *</Label>
              <select
                id="ed-funcao"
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
            <div>
              <Label htmlFor="ed-situacao">Situação</Label>
              <select
                id="ed-situacao"
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as SituacaoColab)}
                className={inputCls + ' mt-1'}
              >
                {SITUACOES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-emp">Empresa</Label>
              <select
                id="ed-emp"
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
              <Label htmlFor="ed-obra">Obra *</Label>
              <select
                id="ed-obra"
                value={obraId}
                onChange={(e) => setObraId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-admissao">Admissão</Label>
              <Input
                id="ed-admissao"
                type="date"
                value={admissao}
                onChange={(e) => setAdmissao(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ed-contato">Contato de emergência</Label>
              <Input
                id="ed-contato"
                type="tel"
                value={contato}
                onChange={(e) => setContato(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-aso">ASO — validade</Label>
              <Input
                id="ed-aso"
                type="date"
                value={aso}
                onChange={(e) => setAso(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ed-trein">Treinamento — validade</Label>
              <Input
                id="ed-trein"
                type="date"
                value={treinamento}
                onChange={(e) => setTreinamento(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ed-uniforme">Tamanho uniforme</Label>
              <Input
                id="ed-uniforme"
                value={uniforme}
                onChange={(e) => setUniforme(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ed-calcado">Tamanho calçado</Label>
              <Input
                id="ed-calcado"
                value={calcado}
                onChange={(e) => setCalcado(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando} className="bg-blue-700 hover:bg-blue-800">
            {salvando ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
