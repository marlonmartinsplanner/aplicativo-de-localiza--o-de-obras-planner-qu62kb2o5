import { useEffect, useMemo, useState } from 'react'
import pb from '../../lib/pocketbase/client'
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
  criarRdo,
  atualizarRdo,
  gravarLogAuditoria,
  listarColaboradores,
  listarIntegracoes,
} from '../../services/rotina'
import { marcarIntegracao } from '../../utils/regrasRotina'
import { dataBR, hojeISO } from '../../utils/terceirizados'
import type { Rdo, ClimaTurno, LinhaEfetivo } from '../../types/rotina'
import type { FrenteComBloqueio } from './painelObra'
import { ddsDoDia } from '../../utils/regrasRotina'
import type { Dds } from '../../types/rotina'

type Props = {
  obraId: string
  rdos: Rdo[]
  frentes: FrenteComBloqueio[]
  dds: Dds[]
  aoSalvar: () => void
}

type Turno = 'manhã' | 'tarde' | 'noite'

const TURNOS: Turno[] = ['manhã', 'tarde', 'noite']

// nomes de campo = schema real da coleção rdos
const CLIMAS: ClimaTurno[] = ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento']
const CONDICOES = ['Trabalhável', 'Parcialmente trabalhável', 'Impraticável'] as const

export default function AbaRdo({ obraId, rdos, frentes, dds, aoSalvar }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [data, setData] = useState(hojeISO())
  const [modoAdendo, setModoAdendo] = useState(false)
  const [rdoBase, setRdoBase] = useState<Rdo | null>(null)
  const [salvando, setSalvando] = useState(false)

  // clima por turno (chuva_manha_mm / chuva_tarde_mm / chuva_noite_mm no schema)
  const [clima, setClima] = useState<Record<Turno, ClimaTurno>>({
    manhã: 'Nublado',
    tarde: 'Nublado',
    noite: 'Nublado',
  })
  const [chuvaManha, setChuvaManha] = useState('0')
  const [chuvaTarde, setChuvaTarde] = useState('0')
  const [chuvaNoite, setChuvaNoite] = useState('0')
  const [condicaoDia, setCondicaoDia] = useState<(typeof CONDICOES)[number]>('Trabalhável')

  // efetivo
  const [efetivoProprio, setEfetivoProprio] = useState('0')
  const [efetivoEmp, setEfetivoEmp] = useState('')
  const [colaboradores, setColaboradores] = useState<ColaboradorComStatus[]>([])

  // demais campos
  const [equipamentos, setEquipamentos] = useState('')
  const [servicosProducao, setServicosProducao] = useState('')
  const [materiais, setMateriais] = useState('')
  const [concretagens, setConcretagens] = useState('')
  const [ocorrenciasTexto, setOcorrenciasTexto] = useState('')
  const [ddsRealizado, setDdsRealizado] = useState(false)
  const [fotos, setFotos] = useState<FileList | null>(null)

  // visita da fiscalização
  const [visitaPresentes, setVisitaPresentes] = useState('')
  const [visitaOrientacoes, setVisitaOrientacoes] = useState('')
  const [visitaPrazos, setVisitaPrazos] = useState('')

  // adendo (adendo / adendo_autor / adendo_em no schema)
  const [textoAdendo, setTextoAdendo] = useState('')

  // integração dos colaboradores
  const [idsIntegrados, setIdsIntegrados] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([listarColaboradores(), listarIntegracoes()])
      .then(([cols, ints]) => {
        setColaboradores(marcarIntegracao(cols, new Set(ints.map((i) => i.colaborador))))
        setIdsIntegrados(new Set(ints.map((i) => i.colaborador)))
      })
      .catch((e) => console.error('[AbaRdo] colaboradores', e))
  }, [])

  const rdoDoDia = useMemo(() => rdos.find((r) => r.data.slice(0, 10) === data), [rdos, data])

  useEffect(() => {
    if (rdoDoDia) {
      setRdoBase(rdoDoDia)
      setModoAdendo(rdoDoDia.fechado)
    } else {
      setRdoBase(null)
      setModoAdendo(false)
    }
  }, [rdoDoDia])

  const bloqueadoParaEdicao = Boolean(rdoDoDia?.fechado)

  async function salvar() {
    if (!obraId) {
      toast({ title: 'Selecione uma obra', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      if (modoAdendo && rdoBase) {
        if (!textoAdendo.trim()) {
          toast({ title: 'Descreva o adendo', variant: 'destructive' })
          return
        }
        const autor = usuario?.name || usuario?.email || '—'
        await atualizarRdo(rdoBase.id, {
          adendo: textoAdendo.trim(),
          adendo_autor: autor,
          adendo_em: new Date().toISOString(),
        })
        await gravarLogAuditoria({
          modulo: 'RDO',
          colecao: 'rdos',
          registro_id: rdoBase.id,
          acao: 'adendo',
          quem: autor,
          o_que: 'Adendo ao RDO de ' + dataBR(rdoBase.data),
        })
        toast({ title: 'Adendo registrado — dia fechado não é editado (regra-mestra)' })
        setTextoAdendo('')
        aoSalvar()
        return
      }

      if (rdoDoDia) {
        toast({ title: 'Já existe RDO para este dia — use adendo', variant: 'destructive' })
        return
      }

      const efetivoEmpreiteiro: LinhaEfetivo[] = efetivoEmp
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [nome, qtd] = l.split(/[;:]/)
          const empresa = (nome || '').trim()
          const quantidade = Number(qtd) || 0
          const bloqueados = colaboradores.filter(
            (c) => c.empresa === 'Empreiteiro' && c.empreiteiro === empresa && c.bloqueado,
          )
          return {
            nome: empresa,
            empresa,
            quantidade,
            bloqueado: bloqueados.length > 0,
            motivo_bloqueio: bloqueados.length
              ? bloqueados.length + ' colaborador(es) sem integração'
              : undefined,
          }
        })

      const visitas =
        visitaPresentes.trim() || visitaOrientacoes.trim()
          ? [
              {
                data: data,
                presentes: visitaPresentes.trim(),
                orientacoes: visitaOrientacoes.trim(),
                prazo: visitaPrazos.trim(),
              },
            ]
          : []

      await criarRdo(
        {
          obra: obraId,
          data: data,
          clima_manha: clima.manhã,
          chuva_manha_mm: Number(chuvaManha) || 0,
          clima_tarde: clima.tarde,
          chuva_tarde_mm: Number(chuvaTarde) || 0,
          clima_noite: clima.noite,
          chuva_noite_mm: Number(chuvaNoite) || 0,
          condicao_dia: condicaoDia,
          efetivo_proprio: [],
          efetivo_empreiteiro: efetivoEmpreiteiro,
          equipamentos: equipamentos.trim(),
          servicos_producao: servicosProducao.trim(),
          materiais_recebidos: materiais.trim(),
          concretagens: concretagens.trim(),
          ocorrencias_rdo: ocorrenciasTexto.trim(),
          dds_realizado: ddsRealizado ? data : '',
          visitas_fiscalizacao: visitas,
          fechado: false,
        },
        fotos ? Array.from(fotos) : undefined,
      )
      await gravarLogAuditoria({
        modulo: 'RDO',
        colecao: 'rdos',
        acao: 'criar',
        quem: usuario?.name || usuario?.email || '—',
        o_que: 'RDO de ' + dataBR(data) + ' criado (condição: ' + condicaoDia + ')',
      })
      toast({
        title: 'RDO registrado',
        description: 'O dia ainda pode ser editado — feche-o ao final.',
      })
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao salvar RDO', variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function fecharDia(r: Rdo) {
    try {
      await atualizarRdo(r.id, { fechado: true })
      await gravarLogAuditoria({
        modulo: 'RDO',
        colecao: 'rdos',
        registro_id: r.id,
        acao: 'editar',
        quem: usuario?.name || usuario?.email || '—',
        o_que: 'RDO de ' + dataBR(r.data) + ' FECHADO — só aceita adendo',
      })
      toast({ title: 'Dia fechado', description: 'Agora só aceita adendo (regra-mestra).' })
      aoSalvar()
    } catch (e) {
      console.error(e)
      toast({ title: 'Erro ao fechar o dia', variant: 'destructive' })
    }
  }

  const turnoBloco = (t: Turno) => (
    <div key={t} className="rounded-md border border-slate-700 bg-slate-800/50 p-3">
      <div className="mb-2 text-sm font-medium capitalize text-slate-200">{t}</div>
      <Select
        value={clima[t]}
        onValueChange={(v) => setClima((c) => ({ ...c, [t]: v as ClimaTurno }))}
        disabled={bloqueadoParaEdicao}
      >
        <SelectTrigger aria-label={'Clima — ' + t} className="bg-slate-900">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CLIMAS.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="mt-2">
        <Label htmlFor={'chuva-' + t} className="text-xs">
          Chuva (mm)
        </Label>
        <Input
          id={'chuva-' + t}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.1"
          value={t === 'manhã' ? chuvaManha : t === 'tarde' ? chuvaTarde : chuvaNoite}
          onChange={(e) => {
            const v = e.target.value
            if (t === 'manhã') setChuvaManha(v)
            else if (t === 'tarde') setChuvaTarde(v)
            else setChuvaNoite(v)
          }}
          className="bg-slate-900"
          disabled={bloqueadoParaEdicao}
        />
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="flex flex-wrap items-center gap-2 text-white">
            RDO — {dataBR(data)}
            {bloqueadoParaEdicao && (
              <Badge className="bg-amber-900/50 text-amber-200 border-amber-700">
                Dia fechado — só adendo
              </Badge>
            )}
            {dds.length > 0 && ddsDoDia(dds) && (
              <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700">
                DDS do dia registrado
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rdo-data">Data do RDO</Label>
              <Input
                id="rdo-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div>
              <Label htmlFor="rdo-condicao">Condição do dia</Label>
              <Select
                value={condicaoDia}
                onValueChange={(v) => setCondicaoDia(v as (typeof CONDICOES)[number])}
                disabled={bloqueadoParaEdicao}
              >
                <SelectTrigger id="rdo-condicao" className="bg-slate-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONDICOES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">{TURNOS.map(turnoBloco)}</div>

          {/* Efetivo */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rdo-proprio">Efetivo próprio (linhas "Nome: quantidade")</Label>
              <Textarea
                id="rdo-proprio"
                rows={3}
                value={efetivoProprio}
                onChange={(e) => setEfetivoProprio(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div>
              <Label htmlFor="rdo-emp">
                Efetivo por empreiteiro (uma linha por empreiteiro: "Nome: 12")
              </Label>
              <Textarea
                id="rdo-emp"
                rows={3}
                value={efetivoEmp}
                onChange={(e) => setEfetivoEmp(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
              {colaboradores.some((c) => c.bloqueado) && (
                <p className="mt-1 text-xs text-amber-300">
                  Atenção: há colaborador(es) sem integração registrada — BLOQUEADOS no efetivo
                  (regra-mestra).
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rdo-equip">Equipamentos</Label>
              <Textarea
                id="rdo-equip"
                rows={2}
                value={equipamentos}
                onChange={(e) => setEquipamentos(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div>
              <Label htmlFor="rdo-prod">Serviços e produção por frente</Label>
              <Textarea
                id="rdo-prod"
                rows={2}
                value={servicosProducao}
                onChange={(e) => setServicosProducao(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div>
              <Label htmlFor="rdo-mat">Materiais recebidos</Label>
              <Textarea
                id="rdo-mat"
                rows={2}
                value={materiais}
                onChange={(e) => setMateriais(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div>
              <Label htmlFor="rdo-conc">Concretagens</Label>
              <Textarea
                id="rdo-conc"
                rows={2}
                value={concretagens}
                onChange={(e) => setConcretagens(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="rdo-ocor">Ocorrências do dia</Label>
              <Textarea
                id="rdo-ocor"
                rows={2}
                value={ocorrenciasTexto}
                onChange={(e) => setOcorrenciasTexto(e.target.value)}
                className="bg-slate-800"
                disabled={bloqueadoParaEdicao}
              />
            </div>
          </div>

          {/* DDS do dia */}
          <div className="rounded-md border border-slate-700 bg-slate-800/50 p-3">
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <Checkbox
                checked={ddsRealizado}
                onCheckedChange={(v) => setDdsRealizado(v === true)}
                disabled={bloqueadoParaEdicao}
              />
              DDS realizado hoje (registre também na aba Segurança)
            </label>
            {!ddsRealizado && (
              <p className="mt-1 text-xs text-amber-300">
                Sem DDS registrado → frente com status "sem DDS" no Painel.
              </p>
            )}
          </div>

          {/* Visita da fiscalização */}
          <details className="rounded-md border border-slate-700 bg-slate-800/50 p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-200">
              Visita da fiscalização (opcional)
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="vis-presentes" className="text-xs">
                  Presentes
                </Label>
                <Input
                  id="vis-presentes"
                  value={visitaPresentes}
                  onChange={(e) => setVisitaPresentes(e.target.value)}
                  className="bg-slate-900"
                  disabled={bloqueadoParaEdicao}
                />
              </div>
              <div>
                <Label htmlFor="vis-prazos" className="text-xs">
                  Prazos
                </Label>
                <Input
                  id="vis-prazos"
                  value={visitaPrazos}
                  onChange={(e) => setVisitaPrazos(e.target.value)}
                  className="bg-slate-900"
                  disabled={bloqueadoParaEdicao}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="vis-orient" className="text-xs">
                  Orientações
                </Label>
                <Textarea
                  id="vis-orient"
                  rows={2}
                  value={visitaOrientacoes}
                  onChange={(e) => setVisitaOrientacoes(e.target.value)}
                  className="bg-slate-900"
                  disabled={bloqueadoParaEdicao}
                />
              </div>
              <p className="text-xs text-amber-300 sm:col-span-2">
                Visita registrada → encaminhada automaticamente à Diretoria.
              </p>
            </div>
          </details>

          {/* Fotos */}
          <div>
            <Label htmlFor="rdo-fotos">Fotos</Label>
            <Input
              id="rdo-fotos"
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setFotos(e.target.files)}
              className="bg-slate-800"
              disabled={bloqueadoParaEdicao}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {!bloqueadoParaEdicao && (
              <Button onClick={salvar} disabled={salvando}>
                {salvando ? 'Salvando…' : rdoDoDia ? 'RDO já existe — use adendo' : 'Salvar RDO'}
              </Button>
            )}
            {rdoDoDia && !rdoDoDia.fechado && (
              <Button variant="secondary" onClick={() => fecharDia(rdoDoDia)}>
                Fechar o dia
              </Button>
            )}
          </div>

          {bloqueadoParaEdicao && (
            <div className="rounded-md border border-amber-800 bg-amber-950/40 p-3">
              <Label htmlFor="rdo-adendo">Adendo (dia fechado não é editado)</Label>
              <Textarea
                id="rdo-adendo"
                rows={3}
                value={textoAdendo}
                onChange={(e) => setTextoAdendo(e.target.value)}
                placeholder="Descreva o adendo (correção versionada, com autor e motivo)"
                className="mt-1 bg-slate-900"
              />
              <Button className="mt-2" onClick={salvar} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Registrar adendo'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de RDOs */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-white">RDOs registrados ({rdos.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rdos.length === 0 && (
            <p className="text-sm text-slate-400">Nenhum RDO para esta obra.</p>
          )}
          {rdos.map((r) => (
            <div key={r.id} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{dataBR(r.data)}</span>
                <Badge variant="outline" className="border-slate-600 text-slate-300">
                  {r.condicao_dia}
                </Badge>
                {r.fechado && (
                  <Badge className="bg-amber-900/50 text-amber-200 border-amber-700">Fechado</Badge>
                )}
                {r.adendo && (
                  <Badge variant="outline" className="border-slate-600 text-slate-300">
                    Adendo por {r.adendo_autor}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-slate-300">
                Manhã {r.clima_manha} ({r.chuva_manha_mm}mm) · Tarde {r.clima_tarde} (
                {r.chuva_tarde_mm}mm) · Noite {r.clima_noite} ({r.chuva_noite_mm}mm)
              </p>
              {r.servicos_producao && (
                <p className="text-slate-400">Produção: {r.servicos_producao}</p>
              )}
              {(r.efetivo_empreiteiro || []).length > 0 && (
                <p className="text-slate-400">
                  Efetivo empreiteiro:{' '}
                  {(r.efetivo_empreiteiro || [])
                    .map((l) => l.nome + ': ' + (l.quantidade ?? ''))
                    .join(' · ')}
                </p>
              )}
              {(r.visitas_fiscalizacao || []).map((v, i) => (
                <p key={i} className="text-sky-300/90">
                  Visita fiscalização: {v.presentes}
                </p>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

type ColaboradorComStatus = ReturnType<typeof marcarIntegracao>[number]
