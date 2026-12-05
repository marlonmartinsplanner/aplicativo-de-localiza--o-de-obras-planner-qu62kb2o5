import { useEffect, useState } from 'react'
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
import { criarAcidente, gravarLogAuditoria } from '../../services/rotina'
import { dataBR, hojeISO } from '../../utils/terceirizados'
import { diasSemAcidente } from '../../utils/regrasRotina'
import type { Acidente } from '../../types/rotina'

type Props = {
  obraId: string
  acidentes: Acidente[]
  aoSalvar: () => void
}

export default function AbaAcidentes({ obraId, acidentes, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [salvando, setSalvando] = useState(false)
  const [data, setData] = useState(hojeISO())
  const [tipo, setTipo] = useState<Acidente['tipo']>('Incidente')
  const [descricao, setDescricao] = useState('')
  const [rhComunicado, setRhComunicado] = useState(false)

  const dias = diasSemAcidente(acidentes)

  async function salvar() {
    if (!obraId) {
      toast({ title: 'Selecione uma obra', variant: 'destructive' })
      return
    }
    if (!descricao.trim()) {
      toast({ title: 'Descreva o ocorrido', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await criarAcidente({
        obra: obraId,
        data,
        tipo,
        descricao: descricao.trim(),
        comunicado_rh: rhComunicado,
      })
      await gravarLogAuditoria({
        modulo: 'Segurança/Acidentes',
        colecao: 'acidentes',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que:
          tipo +
          ' registrado em ' +
          dataBR(data) +
          (rhComunicado ? ' — RH comunicado' : ' — RH AINDA NÃO comunicado'),
      })
      toast({
        title: 'Registro salvo',
        description: rhComunicado
          ? 'Comunicação imediata ao RH confirmada.'
          : 'ATENÇÃO: comunique o RH imediatamente (regra-mestra).',
        variant: rhComunicado ? 'default' : 'destructive',
      })
      setDescricao('')
      setRhComunicado(false)
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          titulo="Dias sem acidente"
          valor={String(dias < 0 ? 0 : dias)}
          destaque={dias < 0 || dias >= 30 ? 'emerald' : 'amber'}
        />
        <Kpi
          titulo="Acidentes"
          valor={String(acidentes.filter((a) => a.tipo === 'Acidente').length)}
          destaque="red"
        />
        <Kpi
          titulo="Quase acidentes"
          valor={String(acidentes.filter((a) => a.tipo === 'Quase acidente').length)}
          destaque="emerald"
          nota="registro incentivado"
        />
      </div>

      <Card className="border-amber-800 bg-amber-950/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-amber-100">Regra-mestra: comunicação imediata ao RH</CardTitle>
          <p className="text-sm text-amber-200/80">
            Todo acidente é comunicado imediatamente ao RH, com notificação à Diretoria e à SST.
            Investigação e plano de ação registrados neste módulo.
          </p>
        </CardHeader>
      </Card>

      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Registrar acidente / incidente</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="aci-data">Data *</Label>
            <Input
              id="aci-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="aci-tipo">Tipo *</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as Acidente['tipo'])}>
              <SelectTrigger id="aci-tipo" className="bg-slate-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Acidente">Acidente</SelectItem>
                <SelectItem value="Incidente">Incidente</SelectItem>
                <SelectItem value="Quase acidente">Quase acidente</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="aci-desc">Descrição *</Label>
            <Textarea
              id="aci-desc"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <Checkbox
              id="aci-rh"
              checked={rhComunicado}
              onCheckedChange={(v) => setRhComunicado(v === true)}
            />
            <Label htmlFor="aci-rh" className="font-normal">
              RH comunicado imediatamente (notificação à Diretoria e SST)
            </Label>
          </div>
          <div className="sm:col-span-2">
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Registrar'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">Registros ({acidentes.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {acidentes.length === 0 && (
            <p className="text-sm text-slate-400">Nenhum registro nesta obra.</p>
          )}
          {acidentes.map((a) => (
            <div key={a.id} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{dataBR(a.data)}</span>
                <Badge
                  variant="outline"
                  className={
                    a.tipo === 'Acidente'
                      ? 'border-red-700 bg-red-900/50 text-red-200'
                      : a.tipo === 'Incidente'
                        ? 'border-amber-700 bg-amber-900/50 text-amber-200'
                        : 'border-sky-700 bg-sky-900/50 text-sky-200'
                  }
                >
                  {a.tipo}
                </Badge>
                {a.comunicado_rh ? (
                  <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700">
                    RH comunicado
                  </Badge>
                ) : (
                  <Badge className="bg-red-900/50 text-red-200 border-red-700">
                    RH não comunicado
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-slate-300">{a.descricao}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Kpi({
  titulo,
  valor,
  nota,
  destaque,
}: {
  titulo: string
  valor: string
  nota?: string
  destaque: 'emerald' | 'amber' | 'red'
}) {
  const cor =
    destaque === 'emerald'
      ? 'text-emerald-300'
      : destaque === 'amber'
        ? 'text-amber-300'
        : 'text-red-300'
  return (
    <Card className="border-slate-700 bg-slate-900/80">
      <CardContent className="py-4">
        <p className="text-xs uppercase tracking-wide text-slate-400">{titulo}</p>
        <p className={'mt-1 text-2xl font-bold ' + cor}>{valor}</p>
        {nota && <p className="text-xs text-slate-400">{nota}</p>}
      </CardContent>
    </Card>
  )
}
