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
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'
import {
  criarOcorrencia,
  atualizarOcorrencia,
  proximoNumeroOcorrencia,
  gravarLogAuditoria,
} from '../../services/rotina'
import { deveEncaminharDiretoria } from '../../utils/regrasRotina'
import { dataBR, agoraISO } from '../../utils/terceirizados'
import type { Ocorrencia, VinculoOcorrencia, TipoOcorrencia } from '../../types/rotina'

const VINCULOS: VinculoOcorrencia[] = [
  'Colaborador',
  'Empreiteiro',
  'Fiscalização',
  'Morador',
  'Concessionária',
  'Outro',
]
const TIPOS: TipoOcorrencia[] = [
  'Reclamação',
  'Dano a terceiro',
  'Interferência',
  'Solicitação da fiscalização',
  'Segurança',
  'Ambiental',
  'Outro',
]

type Props = {
  obraId: string
  ocorrencias: Ocorrencia[]
  aoSalvar: () => void
}

export default function AbaOcorrencias({ obraId, ocorrencias, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [mostrarForm, setMostrarForm] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [proximoNumero, setProximoNumero] = useState('000100')
  const [busca, setBusca] = useState('')

  // formulário
  const [solicitante, setSolicitante] = useState('')
  const [vinculo, setVinculo] = useState<VinculoOcorrencia>('Colaborador')
  const [tipo, setTipo] = useState<TipoOcorrencia>('Reclamação')
  const [descricao, setDescricao] = useState('')
  const [relato, setRelato] = useState('')
  const [providencias, setProvidencias] = useState('')
  const [prazo, setPrazo] = useState('')
  const [responsavel, setResponsavel] = useState('')

  useEffect(() => {
    proximoNumeroOcorrencia()
      .then(setProximoNumero)
      .catch(() => setProximoNumero('000100'))
  }, [ocorrencias.length])

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return ocorrencias
    return ocorrencias.filter(
      (o) =>
        o.numero.includes(q) ||
        o.solicitante.toLowerCase().includes(q) ||
        o.tipo.toLowerCase().includes(q) ||
        o.descricao.toLowerCase().includes(q),
    )
  }, [ocorrencias, busca])

  async function salvar() {
    if (!obraId) return
    if (!solicitante.trim() || !descricao.trim()) {
      toast({ title: 'Preencha solicitante e descrição', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const { encaminhar, motivo } = deveEncaminharDiretoria(
        vinculo,
        tipo,
        descricao + ' ' + relato,
      )
      await criarOcorrencia({
        obra: obraId,
        data: agoraISO(),
        solicitante: solicitante.trim(),
        vinculo,
        tipo,
        descricao: descricao.trim(),
        relato: relato.trim(),
        providencias: providencias.trim(),
        prazo,
        responsavel: responsavel.trim(),
        status: 'Aberta',
        enviada_diretoria: encaminhar,
        motivo_encaminhamento: motivo,
      })
      await gravarLogAuditoria({
        modulo: 'Ocorrências',
        colecao: 'ocorrencias',
        acao: encaminhar ? 'encaminhar' : 'criar',
        quem: usuario?.name || usuario?.email || '—',
        quem_email: usuario?.email,
        o_que:
          'Ocorrência ' +
          proximoNumero +
          ' criada (' +
          tipo +
          ' / ' +
          vinculo +
          ')' +
          (encaminhar ? ' — ENCAMINHADA AUTOMATICAMENTE à Diretoria: ' + motivo : ''),
      })
      toast({
        title: 'Ocorrência ' + proximoNumero + ' registrada',
        description: encaminhar ? 'Encaminhada automaticamente à Diretoria.' : 'Status: Aberta.',
      })
      limpar()
      setMostrarForm(false)
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar ocorrência', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  function limpar() {
    setSolicitante('')
    setVinculo('Colaborador')
    setTipo('Reclamação')
    setDescricao('')
    setRelato('')
    setProvidencias('')
    setPrazo('')
    setResponsavel('')
  }

  async function registrarVisto(o: Ocorrencia, campo: 'visto_engenharia' | 'visto_diretoria') {
    const dados: Partial<Ocorrencia> =
      campo === 'visto_engenharia'
        ? { visto_engenharia: true, vista_engenharia_em: agoraISO() }
        : { visto_diretoria: true, vista_diretoria_em: agoraISO() }
    await atualizarOcorrencia(o.id, dados)
    await gravarLogAuditoria({
      modulo: 'Ocorrências',
      colecao: 'ocorrencias',
      registro_id: o.id,
      acao: 'editar',
      quem: usuario?.name || usuario?.email || '—',
      o_que: 'Visto registrado na ocorrência ' + o.numero,
    })
    aoSalvar()
  }

  async function encerrar(o: Ocorrencia) {
    await atualizarOcorrencia(o.id, { status: 'Encerrada' })
    await gravarLogAuditoria({
      modulo: 'Ocorrências',
      colecao: 'ocorrencias',
      registro_id: o.id,
      acao: 'editar',
      quem: usuario?.name || usuario?.email || '—',
      o_que: 'Ocorrência ' + o.numero + ' encerrada',
    })
    aoSalvar()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          placeholder="Buscar por número, solicitante, tipo…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="bg-slate-900/80 sm:max-w-sm"
          aria-label="Buscar ocorrências"
        />
        <Button className="sm:ml-auto" onClick={() => setMostrarForm((v) => !v)}>
          {mostrarForm ? 'Cancelar' : '+ Nova ocorrência'}
        </Button>
      </div>

      {mostrarForm && (
        <Card className="border-slate-700 bg-slate-900/80">
          <CardHeader>
            <CardTitle className="text-white">Nova ocorrência — nº {proximoNumero}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="oc-solicitante">Solicitante *</Label>
              <Input
                id="oc-solicitante"
                value={solicitante}
                onChange={(e) => setSolicitante(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div>
              <Label htmlFor="oc-vinculo">Vínculo *</Label>
              <Select value={vinculo} onValueChange={(v) => setVinculo(v as VinculoOcorrencia)}>
                <SelectTrigger id="oc-vinculo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VINCULOS.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="oc-tipo">Tipo *</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as TipoOcorrencia)}>
                <SelectTrigger id="oc-tipo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="oc-prazo">Prazo de atendimento</Label>
              <Input
                id="oc-prazo"
                type="date"
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="oc-descricao">Descrição *</Label>
              <Textarea
                id="oc-descricao"
                rows={3}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className="bg-slate-800"
              />
              <p className="mt-1 text-xs text-amber-300/90">
                Envolvimento com órgão/concessionária pública ou possível risco contratual →
                encaminhamento automático à Diretoria.
              </p>
            </div>
            <div>
              <Label htmlFor="oc-relato">Relato</Label>
              <Textarea
                id="oc-relato"
                rows={3}
                value={relato}
                onChange={(e) => setRelato(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div>
              <Label htmlFor="oc-providencias">Providências</Label>
              <Textarea
                id="oc-providencias"
                rows={3}
                value={providencias}
                onChange={(e) => setProvidencias(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div>
              <Label htmlFor="oc-responsavel">Responsável</Label>
              <Input
                id="oc-responsavel"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                className="bg-slate-800"
              />
            </div>
            <div className="flex items-end">
              <Button onClick={salvar} disabled={salvando} className="w-full sm:w-auto">
                {salvando ? 'Salvando…' : 'Registrar ocorrência'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* lista */}
      <div className="space-y-3">
        {filtradas.length === 0 && (
          <Card className="border-slate-700 bg-slate-900/80">
            <CardContent className="py-8 text-center text-slate-400">
              Nenhuma ocorrência registrada.
            </CardContent>
          </Card>
        )}
        {filtradas.map((o) => (
          <Card key={o.id} className="border-slate-700 bg-slate-900/80">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base text-white">Ocorrência nº {o.numero}</CardTitle>
                <Badge
                  variant={
                    o.status === 'Encerrada'
                      ? 'secondary'
                      : o.status === 'Aberta'
                        ? 'destructive'
                        : 'default'
                  }
                >
                  {o.status}
                </Badge>
                <Badge variant="outline" className="border-slate-600 text-slate-300">
                  {o.tipo}
                </Badge>
                <Badge variant="outline" className="border-slate-600 text-slate-300">
                  {o.vinculo}
                </Badge>
                {o.enviada_diretoria && (
                  <Badge className="bg-red-900/50 text-red-200 border-red-700">
                    ➜ Diretoria: {o.motivo_encaminhamento || 'encaminhada'}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-slate-300">
                <span className="text-slate-400">Data:</span> {dataBR(o.data)} ·{' '}
                <span className="text-slate-400">Solicitante:</span> {o.solicitante}
                {o.responsavel && (
                  <>
                    {' '}
                    · <span className="text-slate-400">Responsável:</span> {o.responsavel}
                  </>
                )}
                {o.prazo && (
                  <>
                    {' '}
                    · <span className="text-slate-400">Prazo:</span> {dataBR(o.prazo)}
                  </>
                )}
              </p>
              <p className="text-slate-200">{o.descricao}</p>
              {o.relato && <p className="text-slate-400">{o.relato}</p>}
              {o.providencias && (
                <p className="text-emerald-300/90">
                  <span className="text-slate-400">Providências:</span> {o.providencias}
                </p>
              )}
              {o.parecer_tecnico && (
                <p className="text-sky-300/90">
                  <span className="text-slate-400">Parecer técnico:</span> {o.parecer_tecnico}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!o.visto_engenharia && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => registrarVisto(o, 'visto_engenharia')}
                  >
                    Visto Engenharia
                  </Button>
                )}
                {!o.visto_diretoria && o.enviada_diretoria && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => registrarVisto(o, 'visto_diretoria')}
                  >
                    Visto Diretoria
                  </Button>
                )}
                {o.status !== 'Encerrada' && (
                  <Button size="sm" variant="secondary" onClick={() => encerrar(o)}>
                    Encerrar
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
