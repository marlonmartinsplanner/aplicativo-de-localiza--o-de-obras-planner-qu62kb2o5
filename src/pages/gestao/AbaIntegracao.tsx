import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '../../contexts/AuthContext'
import {
  listarColaboradores,
  listarIntegracoes,
  criarColaborador,
  criarIntegracao,
  gravarLogAuditoria,
} from '../../services/rotina'
import { marcarIntegracao } from '../../utils/regrasRotina'
import { mascaraCpfCnpj, cpfValido, cnpjValido, dataBR, soDigitos } from '../../utils/terceirizados'
import type { Colaborador, Integracao } from '../../types/rotina'

export default function AbaIntegracao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [integracoes, setIntegracoes] = useState<Integracao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [mostrarFormColab, setMostrarFormColab] = useState(false)
  const [mostrarFormIntegr, setMostrarFormIntegr] = useState(false)

  // form colaborador
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [empresa, setEmpresa] = useState<'Própria' | 'Empreiteiro'>('Própria')
  const [empreiteiroId, setEmpreiteiroId] = useState('')
  const [funcao, setFuncao] = useState('')
  const [ativoColab, setAtivoColab] = useState(true)
  const [salvandoColab, setSalvandoColab] = useState(false)

  // form integração
  const [colabId, setColabId] = useState('')
  const [dataIntegr, setDataIntegr] = useState(() => new Date().toISOString().slice(0, 10))
  const [instrutor, setInstrutor] = useState('')
  const [conteudo, setConteudo] = useState('')
  const [assinatura, setAssinatura] = useState('')
  const [salvandoIntegr, setSalvandoIntegr] = useState(false)

  async function carregar() {
    setCarregando(true)
    try {
      const [cols, ints] = await Promise.all([listarColaboradores(), listarIntegracoes()])
      setColaboradores(cols)
      setIntegracoes(ints)
    } catch (e) {
      console.error('[AbaIntegracao]', e)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  const comStatus = useMemo(
    () => marcarIntegracao(colaboradores, new Set(integracoes.map((i) => i.colaborador))),
    [colaboradores, integracoes],
  )
  const bloqueados = comStatus.filter((c) => c.bloqueado)

  async function salvarColaborador() {
    if (!nome.trim() || !cpf.trim() || !funcao.trim()) {
      toast({ title: 'Preencha nome, CPF e função', variant: 'destructive' })
      return
    }
    const digitos = cpf.replace(/\D/g, '')
    if (
      digitos.length === 11
        ? !cpfValido(digitos)
        : digitos.length === 14
          ? !cnpjValido(digitos)
          : true
    ) {
      toast({ title: 'CPF/CNPJ inválido (dígitos verificadores)', variant: 'destructive' })
      return
    }
    if (empresa === 'Empreiteiro' && !empreiteiroId) {
      toast({ title: 'Selecione o empreiteiro', variant: 'destructive' })
      return
    }
    setSalvandoColab(true)
    try {
      await criarColaborador({
        nome: nome.trim(),
        cpf: cpf.trim(),
        empresa,
        empreiteiro: empresa === 'Empreiteiro' ? empreiteiroId : '',
        funcao: funcao.trim(),
        ativo: ativoColab,
      })
      await gravarLogAuditoria({
        modulo: 'Integração',
        colecao: 'colaboradores',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que: 'Colaborador ' + nome.trim() + ' cadastrado (' + empresa + ')',
      })
      toast({ title: 'Colaborador cadastrado' })
      setNome('')
      setCpf('')
      setFuncao('')
      setEmpreiteiroId('')
      setMostrarFormColab(false)
      carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao cadastrar colaborador', variant: 'destructive' })
    } finally {
      setSalvandoColab(false)
    }
  }

  async function salvarIntegracao() {
    if (!colabId || !instrutor.trim() || !conteudo.trim()) {
      toast({ title: 'Preencha colaborador, instrutor e conteúdo', variant: 'destructive' })
      return
    }
    setSalvandoIntegr(true)
    try {
      const colab = colaboradores.find((c) => c.id === colabId)
      await criarIntegracao({
        colaborador: colabId,
        data: new Date(dataIntegr + 'T12:00:00.000Z').toISOString(),
        instrutor: instrutor.trim(),
        conteudo: conteudo.trim(),
        assinatura: assinatura.trim() || colab?.nome || '',
      })
      await gravarLogAuditoria({
        modulo: 'Integração',
        colecao: 'integracoes',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que:
          'Integração registrada para ' + (colab?.nome || colabId) + ' em ' + dataBR(dataIntegr),
      })
      toast({ title: 'Integração registrada', description: 'Colaborador liberado no efetivo.' })
      setColabId('')
      setInstrutor('')
      setConteudo('')
      setAssinatura('')
      setMostrarFormIntegr(false)
      carregar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar integração', variant: 'destructive' })
    } finally {
      setSalvandoIntegr(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Bloqueados — destaque no topo */}
      <Card className="border-red-800 bg-red-950/40">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-red-200">
            🚫 Colaboradores BLOQUEADOS no efetivo ({bloqueados.length})
          </CardTitle>
          <p className="text-sm text-red-200/70">
            Regra-mestra: sem integração registrada e ativo → BLOQUEADO. Registrar integração libera
            o efetivo.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {bloqueados.length === 0 && (
            <p className="text-sm text-emerald-300">Nenhum bloqueio ativo.</p>
          )}
          {bloqueados.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center gap-2 rounded-md bg-slate-900/70 px-3 py-2 text-sm"
            >
              <span className="font-medium text-white">{c.nome}</span>
              <Badge variant="outline" className="border-slate-600 text-slate-300">
                {c.cpf}
              </Badge>
              <Badge variant="outline" className="border-slate-600 text-slate-300">
                {c.empresa}
              </Badge>
              <span className="text-slate-300">{c.funcao}</span>
              <Button
                size="sm"
                className="ml-auto"
                onClick={() => {
                  setColabId(c.id)
                  setMostrarFormIntegr(true)
                  setMostrarFormColab(false)
                }}
              >
                Registrar integração
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            setMostrarFormColab((v) => !v)
            setMostrarFormIntegr(false)
          }}
        >
          {mostrarFormColab ? 'Cancelar' : '+ Novo colaborador'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setMostrarFormIntegr((v) => !v)
            setMostrarFormColab(false)
          }}
        >
          {mostrarFormIntegr ? 'Cancelar' : '+ Registrar integração'}
        </Button>
      </div>

      {mostrarFormColab && (
        <Card className="border-slate-700 bg-slate-900/80">
          <CardHeader>
            <CardTitle className="text-white">Novo colaborador</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="col-nome">Nome *</Label>
              <Input
                id="col-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="bg-slate-800"
                autoComplete="off"
              />
            </div>
            <div>
              <Label htmlFor="col-cpf">CPF/CNPJ *</Label>
              <Input
                id="col-cpf"
                value={cpf}
                onChange={(e) =>
                  setCpf(
                    mascaraCpfCnpj(
                      e.target.value,
                      soDigitos(e.target.value).length > 11 ? 'PJ' : 'PF',
                    ),
                  )
                }
                inputMode="numeric"
                className="bg-slate-800"
                autoComplete="off"
              />
            </div>
            <div>
              <Label htmlFor="col-empresa">Empresa *</Label>
              <Select
                value={empresa}
                onValueChange={(v) => setEmpresa(v as 'Própria' | 'Empreiteiro')}
              >
                <SelectTrigger id="col-empresa">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Própria">Própria</SelectItem>
                  <SelectItem value="Empreiteiro">Empreiteiro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {empresa === 'Empreiteiro' && (
              <div>
                <Label htmlFor="col-empreiteiro">Empreiteiro *</Label>
                <SelectEmpreiteiro value={empreiteiroId} onChange={setEmpreiteiroId} />
              </div>
            )}
            <div>
              <Label htmlFor="col-funcao">Função *</Label>
              <Input
                id="col-funcao"
                value={funcao}
                onChange={(e) => setFuncao(e.target.value)}
                className="bg-slate-800"
                autoComplete="off"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <Checkbox checked={ativoColab} onCheckedChange={(v) => setAtivoColab(v === true)} />
              Ativo
            </label>
            <div className="sm:col-span-2">
              <Button onClick={salvarColaborador} disabled={salvandoColab}>
                {salvandoColab ? 'Salvando…' : 'Cadastrar'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {mostrarFormIntegr && (
        <Card className="border-slate-700 bg-slate-900/80">
          <CardHeader>
            <CardTitle className="text-white">Registrar integração</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="int-colab">Colaborador *</Label>
              <Select value={colabId} onValueChange={setColabId}>
                <SelectTrigger id="int-colab">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {comStatus.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome} {c.bloqueado ? '(bloqueado)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="int-data">Data *</Label>
              <Input
                id="int-data"
                type="date"
                value={dataIntegr}
                onChange={(e) => setDataIntegr(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div>
              <Label htmlFor="int-instrutor">Instrutor *</Label>
              <Input
                id="int-instrutor"
                value={instrutor}
                onChange={(e) => setInstrutor(e.target.value)}
                className="bg-slate-800"
                autoComplete="off"
              />
            </div>
            <div>
              <Label htmlFor="int-assinatura">Assinatura (nome)</Label>
              <Input
                id="int-assinatura"
                value={assinatura}
                onChange={(e) => setAssinatura(e.target.value)}
                className="bg-slate-800"
                autoComplete="off"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="int-conteudo">Conteúdo da integração *</Label>
              <Textarea
                id="int-conteudo"
                rows={3}
                value={conteudo}
                onChange={(e) => setConteudo(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={salvarIntegracao} disabled={salvandoIntegr}>
                {salvandoIntegr ? 'Salvando…' : 'Registrar integração'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* histórico de integrações */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">
            Integrações registradas ({integracoes.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {carregando && <p className="text-sm text-slate-400">Carregando…</p>}
          {!carregando && integracoes.length === 0 && (
            <p className="text-sm text-slate-400">Nenhuma integração registrada.</p>
          )}
          {integracoes.map((i) => (
            <div key={i.id} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <span className="font-medium text-white">
                {i.colaborador_expanded?.nome || 'Colaborador'}
              </span>
              <span className="text-slate-400">
                {' '}
                · {dataBR(i.data)} · instrutor: {i.instrutor}
              </span>
              <p className="text-slate-300">{i.conteudo}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function SelectEmpreiteiro({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [opcoes, setOpcoes] = useState<{ id: string; nome: string }[]>([])
  useEffect(() => {
    import('../../services/terceirizados')
      .then((m) => m.listarEmpreiteiros())
      .then((l) => setOpcoes(l.map((e) => ({ id: e.id, nome: e.nome_razao }))))
      .catch((e) => console.error('[SelectEmpreiteiro]', e))
  }, [])
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id="col-empreiteiro">
        <SelectValue placeholder="Selecione" />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.nome}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
