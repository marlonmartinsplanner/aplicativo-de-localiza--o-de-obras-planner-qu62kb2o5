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
  criarDds,
  criarPresenca,
  gravarLogAuditoria,
  listarTemasDds,
  listarColaboradores,
  listarIntegracoes,
} from '../../services/rotina'
import { marcarIntegracao, ddsDoDia, temasSugeridos } from '../../utils/regrasRotina'
import { dataBR, hojeISO } from '../../utils/terceirizados'
import type { Dds, TemaDds } from '../../types/rotina'
import type { ColaboradorComIntegracao } from '../../utils/regrasRotina'

type Props = {
  obraId: string
  dds: Dds[]
  aoSalvar: () => void
}

export default function AbaDds({ obraId, dds, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [temas, setTemas] = useState<TemaDds[]>([])
  const [colaboradores, setColaboradores] = useState<ColaboradorComIntegracao[]>([])
  const [salvando, setSalvando] = useState(false)

  // form
  const [data, setData] = useState(hojeISO())
  const [temaId, setTemaId] = useState('')
  const [condutor, setCondutor] = useState(usuario?.name || '')
  const [duracao, setDuracao] = useState('10')
  const [sugestoes, setSugestoes] = useState('')
  const [fotos, setFotos] = useState<FileList | null>(null)
  const [participantes, setParticipantes] = useState<Set<string>>(new Set())
  const [assinaturas, setAssinaturas] = useState<Record<string, string>>({})

  useEffect(() => {
    listarTemasDds()
      .then(setTemas)
      .catch((e) => console.error(e))
    Promise.all([listarColaboradores(), listarIntegracoes()])
      .then(([cols, ints]) =>
        setColaboradores(marcarIntegracao(cols, new Set(ints.map((i) => i.colaborador)))),
      )
      .catch((e) => console.error(e))
  }, [])

  // sugestão automática: temas não abordados recentemente na obra
  const sugeridos = useMemo(() => temasSugeridos(temas, dds, 5), [temas, dds])

  const comDdsHoje = ddsDoDia(dds)

  const atividade = colaboradores.filter((c) => c.ativo)
  const bloqueados = colaboradores.filter((c) => c.bloqueado)

  async function salvar() {
    if (!obraId) {
      toast({ title: 'Selecione uma obra', variant: 'destructive' })
      return
    }
    if (!temaId) {
      toast({ title: 'Escolha o tema do DDS', variant: 'destructive' })
      return
    }
    if (!fotos || fotos.length === 0) {
      toast({
        title: 'Foto obrigatória',
        description: 'Anexe ao menos uma foto do DDS.',
        variant: 'destructive',
      })
      return
    }
    if (participantes.size === 0) {
      toast({ title: 'Selecione os participantes', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      // presenças vão para a coleção própria presencas_dds (nunca inline no dds)
      const listaPresencas = Array.from(participantes).map((id) => {
        const c = colaboradores.find((x) => x.id === id)!
        return {
          nome: c.nome,
          empresa: c.empresa,
          assinatura: assinaturas[c.id] || c.nome,
        }
      })
      const ddsCriado = await criarDds(
        {
          obra: obraId,
          data: data,
          tema: temaId,
          condutor: condutor.trim() || usuario?.name || '—',
          duracao_min: Number(duracao) || 10,
          sugestoes: sugestoes.trim(),
          sugestoes_avaliar: Boolean(sugestoes.trim()),
          encaminhada_para: sugestoes.trim() ? 'Engenheiro responsável' : '',
        },
        fotos ? Array.from(fotos) : undefined,
      )
      for (const p of listaPresencas) {
        await criarPresenca({ ...p, dds: ddsCriado.id })
      }
      await gravarLogAuditoria({
        modulo: 'Segurança/DDS',
        colecao: 'dds',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que:
          'DDS registrado em ' +
          dataBR(data) +
          ' com ' +
          listaPresencas.length +
          ' participante(s)',
      })
      toast({
        title: 'DDS registrado',
        description: listaPresencas.length + ' participante(s) com assinatura.',
      })
      setFotos(null)
      setParticipantes(new Set())
      setAssinaturas({})
      setSugestoes('')
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao registrar DDS', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  function alternarParticipante(id: string) {
    setParticipantes((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  return (
    <div className="space-y-4">
      {/* Indicadores */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          titulo="Dias com DDS nesta obra"
          valor={String(dds.length)}
          destaque="emerald"
          nota="cada registro = 1 dia"
        />
        <Kpi
          titulo="DDS hoje"
          valor={comDdsHoje ? 'Sim' : 'Não'}
          destaque={comDdsHoje ? 'emerald' : 'amber'}
        />
        <Kpi
          titulo="Colaboradores bloqueados"
          valor={String(bloqueados.length)}
          destaque={bloqueados.length ? 'red' : 'emerald'}
          nota="sem integração"
        />
      </div>

      {/* Sugestão automática de tema */}
      <Card className="border-sky-800 bg-sky-950/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Sugestão automática de tema</CardTitle>
          <p className="text-sm text-slate-400">
            Temas não abordados recentemente nesta obra (prioriza os mais antigos).
          </p>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {sugeridos.length === 0 && (
            <p className="text-sm text-slate-400">
              Sem sugestões — todos os temas abordados recentemente.
            </p>
          )}
          {sugeridos.map((s) => (
            <button
              key={s.tema.id}
              type="button"
              onClick={() => setTemaId(s.tema.id)}
              className="rounded-full border border-sky-700 bg-sky-900/40 px-3 py-1 text-sm text-sky-200 hover:bg-sky-800/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {s.tema.tema}
              {s.ultimo && (
                <span className="ml-1 text-xs text-slate-400">({dataBR(s.ultimo.data)})</span>
              )}
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Formulário */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Registrar DDS</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="dds-data">Data</Label>
            <Input
              id="dds-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div>
            <Label htmlFor="dds-tema">Tema *</Label>
            <Select value={temaId} onValueChange={setTemaId}>
              <SelectTrigger id="dds-tema" className="bg-slate-800">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {temas.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.tema} — {t.categoria}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="dds-condutor">Condutor</Label>
            <Input
              id="dds-condutor"
              value={condutor}
              onChange={(e) => setCondutor(e.target.value)}
              className="bg-slate-800"
              autoComplete="off"
            />
          </div>
          <div>
            <Label htmlFor="dds-duracao">Duração (min) — meta ~10</Label>
            <Input
              id="dds-duracao"
              type="number"
              inputMode="numeric"
              min="0"
              value={duracao}
              onChange={(e) => setDuracao(e.target.value)}
              className="bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="dds-fotos">Foto obrigatória *</Label>
            <Input
              id="dds-fotos"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setFotos(e.target.files)}
              className="bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="dds-sugestoes">
              Sugestões da equipe (registradas como "a avaliar" e encaminhadas ao responsável)
            </Label>
            <Textarea
              id="dds-sugestoes"
              rows={2}
              value={sugestoes}
              onChange={(e) => setSugestoes(e.target.value)}
              className="bg-slate-800"
            />
          </div>

          {/* Participantes */}
          <div className="sm:col-span-2">
            <Label>Participantes e assinaturas *</Label>
            <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-md border border-slate-700 bg-slate-800/50 p-2">
              {colaboradores.length === 0 && (
                <p className="text-sm text-slate-400">Nenhum colaborador cadastrado.</p>
              )}
              {colaboradores.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center gap-2 rounded px-2 py-1 text-sm"
                >
                  <Checkbox
                    id={'part-' + c.id}
                    checked={participantes.has(c.id)}
                    onCheckedChange={() => alternarParticipante(c.id)}
                    aria-label={'Participante ' + c.nome}
                  />
                  <label htmlFor={'part-' + c.id} className="text-slate-100">
                    {c.nome}
                  </label>
                  <Badge variant="outline" className="border-slate-600 text-slate-300">
                    {c.empresa}
                  </Badge>
                  {c.bloqueado && (
                    <Badge className="bg-red-900/50 text-red-200 border-red-700">
                      🚫 bloqueado — sem integração
                    </Badge>
                  )}
                  {participantes.has(c.id) && (
                    <Input
                      placeholder="Assinatura (nome)"
                      value={assinaturas[c.id] || ''}
                      onChange={(e) => setAssinaturas((a) => ({ ...a, [c.id]: e.target.value }))}
                      className="ml-auto h-7 w-44 bg-slate-900 text-xs"
                      aria-label={'Assinatura de ' + c.nome}
                      autoComplete="off"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Registrar DDS'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Histórico */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">DDS registrados ({dds.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {dds.length === 0 && <p className="text-sm text-slate-400">Nenhum DDS nesta obra.</p>}
          {dds.map((d) => (
            <div key={d.id} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{dataBR(d.data)}</span>
                <Badge variant="outline" className="border-slate-600 text-slate-300">
                  {d.tema_expanded?.tema || 'tema'}
                </Badge>
                <span className="text-slate-400">condutor: {d.condutor}</span>
                <span className="text-slate-400">{d.duracao_min} min</span>
                <span className="text-slate-400">{d.presencas?.length || 0} participante(s)</span>
                {d.foto?.length > 0 && <span className="text-slate-400">📷 {d.foto.length}</span>}
              </div>
              {d.sugestoes && (
                <p className="mt-1 text-amber-300/90">
                  Sugestões ({d.sugestoes_avaliar ? 'a avaliar' : 'avaliadas'}): {d.sugestoes}
                </p>
              )}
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
