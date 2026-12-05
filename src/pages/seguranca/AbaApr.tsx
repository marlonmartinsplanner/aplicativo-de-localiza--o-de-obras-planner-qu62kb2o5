import { useMemo, useState } from 'react'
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
import { criarApr, aprovarApr, gravarLogAuditoria } from '../../services/rotina'
import { aprAprovadaPara } from '../../utils/regrasRotina'
import { dataBR } from '../../utils/terceirizados'
import { ATIVIDADES_CRITICAS } from '../../types/rotina'
import type { Apr, AtividadeCritica } from '../../types/rotina'

type Props = {
  obraId: string
  aprs: Apr[]
  aoSalvar: () => void
}

export default function AbaApr({ obraId, aprs, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [atividade, setAtividade] = useState<AtividadeCritica | ''>('')
  const [etapas, setEtapas] = useState('')
  const [riscos, setRiscos] = useState('')
  const [controles, setControles] = useState('')
  const [epiEpc, setEpiEpc] = useState('')
  const [responsaveis, setResponsaveis] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    if (!obraId) {
      toast({ title: 'Selecione uma obra', variant: 'destructive' })
      return
    }
    if (!atividade) {
      toast({ title: 'Escolha a atividade crítica', variant: 'destructive' })
      return
    }
    if (!etapas.trim() || !riscos.trim() || !controles.trim() || !epiEpc.trim()) {
      toast({ title: 'Preencha etapas, riscos, controles e EPI/EPC', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await criarApr({
        obra: obraId,
        atividade_critica: atividade,
        etapas: etapas.trim(),
        riscos: riscos.trim(),
        medidas_controle: controles.trim(),
        epi_epc: epiEpc.trim(),
        responsaveis: responsaveis.trim(),
        status: 'Em elaboração',
      })
      await gravarLogAuditoria({
        modulo: 'Segurança/APR',
        colecao: 'aprs',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que: 'APR de ' + atividade + ' criada (status Em elaboração)',
      })
      toast({
        title: 'APR registrada',
        description: 'Aprovação pendente — frente permanece bloqueada até aprovar.',
      })
      setAtividade('')
      setEtapas('')
      setRiscos('')
      setControles('')
      setEpiEpc('')
      setResponsaveis('')
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar APR', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function aprovar(a: Apr) {
    try {
      await aprovarApr(a.id, usuario?.name || usuario?.email || '—')
      await gravarLogAuditoria({
        modulo: 'Segurança/APR',
        colecao: 'aprs',
        registro_id: a.id,
        acao: 'aprovar',
        quem: usuario?.name || usuario?.email || '—',
        o_que: 'APR de ' + a.atividade_critica + ' APROVADA — frente liberada para essa atividade',
      })
      toast({
        title: 'APR aprovada',
        description: 'Frente liberada para ' + a.atividade_critica + '.',
      })
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao aprovar APR', variant: 'destructive' })
    }
  }

  const porAtividade = useMemo(() => {
    const m = new Map<string, Apr[]>()
    for (const a of aprs) {
      const l = m.get(a.atividade_critica) || []
      l.push(a)
      m.set(a.atividade_critica, l)
    }
    return m
  }, [aprs])

  return (
    <div className="space-y-4">
      {/* Bloqueio — regra-mestra */}
      <Card className="border-amber-800 bg-amber-950/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-amber-100">
            Regra-mestra: APR antes de atividade crítica
          </CardTitle>
          <p className="text-sm text-amber-200/80">
            Sem APR APROVADA para a atividade crítica da frente → liberação da frente BLOQUEADA.
            Aprovações registradas com autor e data.
          </p>
        </CardHeader>
      </Card>

      {/* Atividades críticas configuráveis */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Atividades críticas (configurável)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {ATIVIDADES_CRITICAS.map((a) => {
            const aprovada = aprAprovadaPara(aprs, a)
            return (
              <div key={a} className="flex items-center gap-1">
                <Badge variant="outline" className={'border-slate-600 text-slate-200'}>
                  {a}
                </Badge>
                {aprovada ? (
                  <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700">
                    APR ok
                  </Badge>
                ) : (
                  <Badge className="bg-red-900/50 text-red-200 border-red-700">sem APR</Badge>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Formulário */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Nova APR</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="apr-atividade">Atividade crítica *</Label>
            <Select value={atividade} onValueChange={(v) => setAtividade(v as AtividadeCritica)}>
              <SelectTrigger id="apr-atividade" className="bg-slate-800">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {ATIVIDADES_CRITICAS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="apr-etapas">Etapas *</Label>
            <Textarea
              id="apr-etapas"
              rows={2}
              value={etapas}
              onChange={(e) => setEtapas(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="apr-riscos">Riscos *</Label>
            <Textarea
              id="apr-riscos"
              rows={2}
              value={riscos}
              onChange={(e) => setRiscos(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="apr-controles">Medidas de controle *</Label>
            <Textarea
              id="apr-controles"
              rows={2}
              value={controles}
              onChange={(e) => setControles(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="apr-epi">EPI/EPC exigidos *</Label>
            <Textarea
              id="apr-epi"
              rows={2}
              value={epiEpc}
              onChange={(e) => setEpiEpc(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="apr-resp">Responsáveis</Label>
            <Input
              id="apr-resp"
              value={responsaveis}
              onChange={(e) => setResponsaveis(e.target.value)}
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2">
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Registrar APR'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Lista */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">APRs da obra ({aprs.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {aprs.length === 0 && (
            <p className="text-sm text-slate-400">
              Nenhuma APR registrada — frentes com atividade crítica permanecem bloqueadas.
            </p>
          )}
          {aprs.map((a) => (
            <div key={a.id} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{a.atividade_critica}</span>
                <Badge
                  variant={a.status === 'Aprovada' ? 'default' : 'destructive'}
                  className={
                    a.status === 'Aprovada'
                      ? 'bg-emerald-900/50 text-emerald-200 border-emerald-700'
                      : ''
                  }
                >
                  {a.status}
                </Badge>
                {a.status === 'Aprovada' && (
                  <span className="text-slate-400">
                    aprovada — responsáveis: {a.responsaveis || '—'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-slate-300">
                <span className="text-slate-400">Etapas:</span> {a.etapas}
              </p>
              <p className="text-slate-300">
                <span className="text-slate-400">Riscos:</span> {a.riscos}
              </p>
              <p className="text-emerald-300/90">
                <span className="text-slate-400">Controles:</span> {a.medidas_controle}
              </p>
              <p className="text-sky-300/90">
                <span className="text-slate-400">EPI/EPC:</span> {a.epi_epc}
              </p>
              {a.responsaveis && <p className="text-slate-400">Responsáveis: {a.responsaveis}</p>}
              {a.status !== 'Aprovada' && (
                <Button size="sm" className="mt-2" onClick={() => aprovar(a)}>
                  Aprovar APR
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
