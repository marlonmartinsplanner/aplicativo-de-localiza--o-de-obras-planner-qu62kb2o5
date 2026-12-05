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
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '../../contexts/AuthContext'
import {
  criarEpi,
  criarInspecaoEpc,
  gravarLogAuditoria,
  listarColaboradores,
  listarIntegracoes,
} from '../../services/rotina'
import { marcarIntegracao, alertasEpi } from '../../utils/regrasRotina'
import { dataBR, hojeISO } from '../../utils/terceirizados'
import type { ColaboradorComIntegracao } from '../../utils/regrasRotina'
import type { Epi } from '../../types/rotina'

type Props = {
  obraId: string
  epis: Epi[]
  aoSalvar: () => void
}

export default function AbaEpiEpc({ obraId, epis, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [colaboradores, setColaboradores] = useState<ColaboradorComIntegracao[]>([])
  const [salvando, setSalvando] = useState(false)
  const [colaboradorId, setColaboradorId] = useState('')
  const [epiNome, setEpiNome] = useState('')
  const [ca, setCa] = useState('')
  const [validade, setValidade] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  // Inspeção de EPC — coleção epis_inspecao (epi, local, data, inspetor, resultado, observacao)
  const [inspecaoLocal, setInspecaoLocal] = useState('')
  const [inspecaoOk, setInspecaoOk] = useState(true)
  const [inspecaoObs, setInspecaoObs] = useState('')

  useEffect(() => {
    Promise.all([listarColaboradores(), listarIntegracoes()])
      .then(([cols, ints]) =>
        setColaboradores(marcarIntegracao(cols, new Set(ints.map((i) => i.colaborador)))),
      )
      .catch((e) => console.error(e))
  }, [])

  const alertas = useMemo(() => alertasEpi(epis), [epis])
  const entreguesHoje = epis.filter((e) => (e.data_entrega || '').slice(0, 10) === hojeISO())

  async function salvar() {
    if (!colaboradorId) {
      toast({ title: 'Selecione o colaborador', variant: 'destructive' })
      return
    }
    if (!epiNome.trim() || !ca.trim() || !validade) {
      toast({ title: 'Preencha EPI, CA e validade', variant: 'destructive' })
      return
    }
    if (!inspecaoOk && !inspecaoObs.trim()) {
      toast({
        title: 'Descreva a não conformidade da inspeção',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      const col = colaboradores.find((c) => c.id === colaboradorId)
      const epiCriado = await criarEpi({
        obra: obraId || undefined,
        colaborador: colaboradorId,
        epi: epiNome.trim(),
        ca: ca.trim(),
        validade: `${validade} 00:00:00`,
        quantidade: parseFloat(quantidade.replace(',', '.')) || 1,
        data_entrega: `${hojeISO()} 00:00:00`,
      })
      // Inspeção de EPC é registrada na coleção epis_inspecao, vinculada ao EPI.
      await criarInspecaoEpc({
        epi: epiCriado.id,
        local: inspecaoLocal.trim() || obraId || 'Obra',
        data: `${hojeISO()} 00:00:00`,
        inspetor: usuario?.name || usuario?.email || '—',
        resultado: inspecaoOk ? 'Conforme' : 'Não conforme',
        observacao: inspecaoObs.trim(),
      })
      await gravarLogAuditoria({
        modulo: 'Segurança/EPI',
        colecao: 'epis',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que:
          'EPI entregue a ' +
          (col?.nome || 'colaborador') +
          ' (CA ' +
          ca.trim() +
          ', validade ' +
          dataBR(validade) +
          ')',
      })
      toast({ title: 'Entrega de EPI registrada' })
      setColaboradorId('')
      setEpiNome('')
      setCa('')
      setValidade('')
      setQuantidade('1')
      setInspecaoLocal('')
      setInspecaoObs('')
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar entrega de EPI', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Regra-mestra */}
      <Card className="border-amber-800 bg-amber-950/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-amber-100">
            Regra-mestra: sem EPI adequado não há liberação de frente
          </CardTitle>
          <p className="text-sm text-amber-200/80">
            Entrega registrada com CA e validade. EPI vencido aparece como alerta abaixo. Inspeção
            de EPC registrada junto da entrega (obs. obrigatória quando não conforme).
          </p>
        </CardHeader>
      </Card>

      {/* Alertas de CA/validade */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Alertas de CA e validade</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {alertas.length === 0 && (
            <p className="text-slate-400">Nenhum alerta — EPIs dentro da validade.</p>
          )}
          {alertas.map((a, i) => (
            <p key={i} className={a.motivo === 'EPI vencido' ? 'text-red-300' : 'text-amber-300'}>
              {a.motivo === 'EPI vencido' ? '🚫' : '⚠️'} {a.colaborador} — {a.epi} (CA {a.ca}){' '}
              {a.motivo} {a.validade ? 'em ' + dataBR(a.validade) : ''}
            </p>
          ))}
        </CardContent>
      </Card>

      {/* Formulário de entrega */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">
            Entrega de EPI{obraId ? ' (obra selecionada)' : ''}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="epi-col">Colaborador *</Label>
            <Select value={colaboradorId} onValueChange={setColaboradorId}>
              <SelectTrigger id="epi-col" className="bg-slate-800">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {colaboradores.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                    {c.bloqueado ? ' 🚫' : ''} — {c.empresa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="epi-nome">EPI *</Label>
            <Input
              id="epi-nome"
              value={epiNome}
              onChange={(e) => setEpiNome(e.target.value)}
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div>
            <Label htmlFor="epi-ca">CA *</Label>
            <Input
              id="epi-ca"
              value={ca}
              onChange={(e) => setCa(e.target.value)}
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div>
            <Label htmlFor="epi-validade">Validade *</Label>
            <Input
              id="epi-validade"
              type="date"
              value={validade}
              onChange={(e) => setValidade(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="epi-quantidade">Quantidade</Label>
            <Input
              id="epi-quantidade"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              inputMode="numeric"
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div>
            <Label htmlFor="epi-local">Local da inspeção de EPC</Label>
            <Input
              id="epi-local"
              value={inspecaoLocal}
              onChange={(e) => setInspecaoLocal(e.target.value)}
              placeholder="Ex.: Frente 2 — Alvenaria"
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="epi-inspecao"
              type="checkbox"
              checked={inspecaoOk}
              onChange={(e) => setInspecaoOk(e.target.checked)}
              className="h-4 w-4 accent-planner-blue"
            />
            <Label htmlFor="epi-inspecao" className="font-normal">
              Inspeção de EPC conforme
            </Label>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="epi-obs">
              Observações da inspeção (obrigatória quando não conforme)
            </Label>
            <Textarea
              id="epi-obs"
              rows={2}
              value={inspecaoObs}
              onChange={(e) => setInspecaoObs(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Registrar entrega'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Últimas entregas */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">Entregas registradas ({epis.length})</CardTitle>
          <p className="text-sm text-slate-400">{entreguesHoje.length} entrega(s) hoje.</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {epis.length === 0 && (
            <p className="text-sm text-slate-400">Nenhuma entrega registrada.</p>
          )}
          {epis.map((e) => {
            const vencido = (e.validade || '').slice(0, 10) < hojeISO()
            return (
              <div
                key={e.id}
                className="flex flex-wrap items-center gap-2 rounded-md bg-slate-800/60 px-3 py-2 text-sm"
              >
                <span className="font-medium text-white">
                  {e.colaborador_expanded?.nome || '—'}
                </span>
                <Badge variant="outline" className="border-slate-600 text-slate-300">
                  {e.epi}
                </Badge>
                <span className="text-slate-400">CA {e.ca}</span>
                <span className={vencido ? 'text-red-300' : 'text-slate-400'}>
                  validade {dataBR(e.validade)}
                </span>
                {e.quantidade > 0 && <span className="text-slate-400">qtd. {e.quantidade}</span>}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
