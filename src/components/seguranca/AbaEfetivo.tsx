/** AbaEfetivo — apontamento diário de efetivo por função (própria × terceiro × horas). */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { DialogImportacaoEfetivo } from './DialogImportacaoEfetivo'
import {
  itensDe,
  criarEfetivo,
  atualizarEfetivo,
  listarEfetivo,
  hojeISO,
  dataBR,
} from '@/services/seguranca'
import { listarFuncoes } from '@/services/seguranca'
import { listarObras } from '@/services/obras'
import type { EfetivoDiario, FuncaoSst, ItemEfetivo } from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, Carregando, baixarCsv } from './uiSst'
import { CabecalhoSst } from './CabecalhoSst'

const CLIMAS = ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento'] as const

export default function AbaEfetivo() {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const nivelAba = nivel('Segurança')
  // Alçada: gravar exige EDITAR/MODIFICAR na aba; alterar um registro existente
  // só pelo criador, superior do setor (papel Segurança/RH) ou master (e-mail).
  const podeSalvarAba = podeGravar(nivelAba)
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }
  const [registros, setRegistros] = useState<EfetivoDiario[]>([])
  const [funcoes, setFuncoes] = useState<FuncaoSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [aberto, setAberto] = useState(false)
  const [importacaoAberta, setImportacaoAberta] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editandoCriadoPor, setEditandoCriadoPor] = useState<string>('')
  const [mes, setMes] = useState(hojeISO().slice(0, 7))

  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [clima, setClima] = useState<(typeof CLIMAS)[number]>('Sol')
  const [frente, setFrente] = useState('')
  const [observacao, setObservacao] = useState('')
  const [itens, setItens] = useState<ItemEfetivo[]>([])

  async function carregar() {
    setCarregando(true)
    try {
      const [regs, fns, obs] = await Promise.all([listarEfetivo(), listarFuncoes(), listarObras()])
      setRegistros(regs)
      setFuncoes(fns)
      setObras(obs.map((o) => ({ id: o.id, nome: o.nome })))
      if (obs.length) setObraId((atual) => atual || obs[0].id)
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function abrirNovo() {
    setEditandoId(null)
    setEditandoCriadoPor('')
    setData(hojeISO())
    setClima('Sol')
    setFrente('')
    setObservacao('')
    setItens(funcoes.map((f) => ({ funcao: f.nome, proprio: 0, terceiro: 0, horas: 8 })))
    setAberto(true)
  }

  function abrirEdicao(r: EfetivoDiario) {
    setEditandoId(r.id)
    setObraId(typeof r.obra === 'object' ? r.obra?.id || '' : r.obra)
    setData(r.data?.slice(0, 10) || hojeISO())
    setClima(r.clima)
    setFrente(r.frente || '')
    setObservacao(r.observacao || '')
    setItens(itensDe(r))
    setEditandoCriadoPor(r.criado_por || '')
    setAberto(true)
  }

  /** Mescla a planilha no rascunho aberto por função (preserva as demais). */
  function aplicarImportacao(novos: ItemEfetivo[]) {
    setItens((old) => {
      const base = old.length
        ? old
        : funcoes.map((f) => ({ funcao: f.nome, proprio: 0, terceiro: 0, horas: 8 }))
      const mapa = new Map(base.map((i) => [i.funcao, i]))
      novos.forEach((n) => {
        const atual = mapa.get(n.funcao) || { funcao: n.funcao, proprio: 0, terceiro: 0, horas: 8 }
        mapa.set(n.funcao, {
          ...atual,
          proprio: n.proprio,
          terceiro: n.terceiro,
          horas: n.horas || atual.horas || 8,
        })
      })
      return Array.from(mapa.values())
    })
    setAberto(true)
  }

  const totalDia = itens.reduce((acc, i) => acc + (i.proprio || 0) + (i.terceiro || 0), 0)

  async function salvar() {
    if (!obraId || itens.every((i) => !(i.proprio || 0) && !(i.terceiro || 0))) {
      toast({
        title: 'Informe a obra e o efetivo de pelo menos uma função',
        variant: 'destructive',
      })
      return
    }
    const dados = {
      obra: obraId,
      data,
      clima,
      frente: frente.trim(),
      itens,
      observacao: observacao.trim(),
    }
    try {
      if (editandoId) {
        await atualizarEfetivo(editandoId, {
          ...(dados as Record<string, unknown>),
          criado_por: editandoCriadoPor,
        })
        toast({ title: 'Apontamento atualizado' })
      } else {
        await criarEfetivo({
          ...(dados as Record<string, unknown>),
          criado_por: usuario?.name || usuario?.email || '',
        })
        toast({
          title: 'Efetivo lançado',
          description: `${totalDia} pessoas no dia.`,
        })
      }
      setAberto(false)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  // ---------- relatório mensal (função × dias do mês)
  const doMes = useMemo(
    () => registros.filter((r) => r.data?.slice(0, 7) === mes),
    [registros, mes],
  )
  const diasDoMes = useMemo(() => {
    const [y, m] = mes.split('-').map(Number)
    return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => i + 1)
  }, [mes])

  const tabela = useMemo(() => {
    const mapa = new Map<string, number[]>()
    doMes.forEach((r) => {
      const dia = Number(r.data?.slice(8, 10))
      itensDe(r).forEach((i) => {
        const total = (i.proprio || 0) + (i.terceiro || 0)
        if (!total) return
        if (!mapa.has(i.funcao)) mapa.set(i.funcao, Array(diasDoMes.length + 2).fill(0))
        mapa.get(i.funcao)![dia - 1] += total
      })
    })
    return Array.from(mapa.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [doMes, diasDoMes])

  const totalPorDia = useMemo(
    () => diasDoMes.map((_, idx) => tabela.reduce((acc, [, vals]) => acc + (vals[idx] || 0), 0)),
    [tabela, diasDoMes],
  )
  const comEfetivo = totalPorDia.filter((t) => t > 0)
  const media = comEfetivo.length ? comEfetivo.reduce((a, b) => a + b, 0) / comEfetivo.length : 0

  function exportarMes() {
    const linha1 = [`Relatório de efetivo — ${mes}`]
    const cab = ['Função', ...diasDoMes.map((d) => String(d).padStart(2, '0')), 'Total', 'Média']
    const linhas = tabela.map(([fn, vals]) => {
      const tot = vals.slice(0, diasDoMes.length).reduce((a, b) => a + b, 0)
      return [
        fn,
        ...vals.slice(0, diasDoMes.length).map(String),
        String(tot),
        (tot / diasDoMes.length).toFixed(1),
      ]
    })
    baixarCsv(
      'efetivo-' + mes + '.csv',
      [linha1, cab, ...linhas, totalPorDia].map((linha) => linha.join(';')).join('\r\n') + '\r\n',
    )
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="mes-efetivo" className="text-sm text-slate-700">
            Mês do relatório
          </Label>
          <Input
            id="mes-efetivo"
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="mt-1 w-40 bg-white"
          />
        </div>
        <Button
          onClick={abrirNovo}
          disabled={!podeSalvarAba}
          className="bg-blue-700 hover:bg-blue-800"
        >
          + Lançar efetivo do dia
        </Button>
        <Button
          variant="outline"
          onClick={() => setImportacaoAberta(true)}
          disabled={!podeSalvarAba}
          className="border-blue-700 text-blue-700"
        >
          Importar planilha
        </Button>
        <Button variant="outline" onClick={exportarMes} className="border-blue-700 text-blue-700">
          Exportar CSV
        </Button>
        <Button variant="outline" onClick={() => window.print()} className="border-slate-300">
          Imprimir relatório
        </Button>
      </div>

      {/* PDF/relatório */}
      <div className="hidden print:block">
        <CabecalhoSst
          codigo="FOR-SST-EFETIVO"
          revisao="rev.00"
          titulo={`Relatório mensal de efetivo — ${mes}`}
        />
        <div className="mt-2 grid grid-cols-2 gap-1 text-xs md:grid-cols-3">
          <span>
            <strong>Obra:</strong> {obras.find((o) => o.id === obraId)?.nome || '—'}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white print:border-0">
        <table className="w-full min-w-[720px] text-[11px]">
          <thead>
            <tr className="border-b bg-slate-100 text-left">
              <th className="sticky left-0 bg-slate-100 px-2 py-1">Função</th>
              {diasDoMes.map((d) => (
                <th key={d} className="px-1 py-1 text-center">
                  {String(d).padStart(2, '0')}
                </th>
              ))}
              <th className="px-2 py-1 text-center">Média</th>
            </tr>
          </thead>
          <tbody>
            {tabela.map(([fn, vals]) => (
              <tr key={fn} className="border-b">
                <td className="sticky left-0 bg-white px-2 py-1 font-medium">{fn}</td>
                {vals.slice(0, diasDoMes.length).map((v, i) => (
                  <td
                    key={i}
                    className={'px-1 py-1 text-center ' + (v ? 'text-slate-800' : 'text-slate-300')}
                  >
                    {v || '·'}
                  </td>
                ))}
                <td className="px-2 py-1 text-center font-semibold">
                  {(
                    vals.slice(0, diasDoMes.length).reduce((a, b) => a + b, 0) / diasDoMes.length
                  ).toFixed(1)}
                </td>
              </tr>
            ))}
            {tabela.length === 0 && (
              <tr>
                <td colSpan={diasDoMes.length + 2} className="px-2 py-4 text-center text-slate-500">
                  Sem apontamentos em {mes}.
                </td>
              </tr>
            )}
            <tr className="bg-slate-100 font-bold">
              <td className="sticky left-0 bg-slate-100 px-2 py-1">Total por dia</td>
              {totalPorDia.map((t, i) => (
                <td key={i} className="px-1 py-1 text-center">
                  {t || '·'}
                </td>
              ))}
              <td className="px-2 py-1 text-center">{media.toFixed(1)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {registros.slice(0, 12).map((r) => (
          <CartaoEquip
            key={r.id}
            titulo={dataBR(r.data) + ' — ' + (r.clima || '')}
            acao={
              <Button
                size="sm"
                variant="outline"
                onClick={() => abrirEdicao(r)}
                disabled={!podeEditarRegistro(r.criado_por)}
                className="border-blue-700 text-blue-700"
              >
                Editar
              </Button>
            }
          >
            <Rotulo>Obra</Rotulo>
            <p className="text-sm text-slate-800">
              {(typeof r.obra === 'object' ? r.obra?.nome : '') || '—'}
            </p>
            <Rotulo className="mt-1">Frente</Rotulo>
            <p className="text-sm text-slate-800">{r.frente || '—'}</p>
            <p className="mt-1 text-xs text-slate-600">
              {itensDe(r)
                .map((i) => `${i.funcao}: ${i.proprio}p/${i.terceiro}t · ${i.horas || 8}h`)
                .join(' · ') || 'sem itens'}
            </p>
          </CartaoEquip>
        ))}
      </div>

      <DialogImportacaoEfetivo
        open={importacaoAberta}
        onOpenChange={setImportacaoAberta}
        onImportados={aplicarImportacao}
      />

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar' : 'Lançar'} efetivo diário</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="ef-obra">Obra *</Label>
                <select
                  id="ef-obra"
                  value={obraId}
                  onChange={(e) => setObraId(e.target.value)}
                  className={inputCls + ' mt-1'}
                >
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="ef-data">Data *</Label>
                <Input
                  id="ef-data"
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="ef-clima">Clima</Label>
                <select
                  id="ef-clima"
                  value={clima}
                  onChange={(e) => setClima(e.target.value as typeof clima)}
                  className={inputCls + ' mt-1'}
                >
                  {CLIMAS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="ef-frente">Frente de serviço</Label>
                <Input
                  id="ef-frente"
                  value={frente}
                  onChange={(e) => setFrente(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <div>
              <Rotulo>Efetivo por função (própria × terceiro × horas)</Rotulo>
              <div className="mt-1 max-h-56 space-y-1 overflow-y-auto rounded border border-slate-200 p-2">
                <div className="grid grid-cols-[1fr_repeat(3,64px)] items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span>Função</span>
                  <span className="text-center">Própria</span>
                  <span className="text-center">Terceiro</span>
                  <span className="text-center">Horas</span>
                </div>
                {itens.map((it, idx) => (
                  <div
                    key={it.funcao}
                    className="grid grid-cols-[1fr_repeat(3,64px)] items-center gap-2 text-sm"
                  >
                    <span className="truncate text-slate-800" title={it.funcao}>
                      {it.funcao}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      aria-label={`Própria em ${it.funcao}`}
                      value={it.proprio || 0}
                      onChange={(e) =>
                        setItens((old) =>
                          old.map((o, i) =>
                            i === idx ? { ...o, proprio: Number(e.target.value) } : o,
                          ),
                        )
                      }
                    />
                    <Input
                      type="number"
                      min={0}
                      aria-label={`Terceiro em ${it.funcao}`}
                      value={it.terceiro || 0}
                      onChange={(e) =>
                        setItens((old) =>
                          old.map((o, i) =>
                            i === idx ? { ...o, terceiro: Number(e.target.value) } : o,
                          ),
                        )
                      }
                    />
                    <Input
                      type="number"
                      min={1}
                      max={24}
                      aria-label={`Horas em ${it.funcao}`}
                      value={it.horas || 8}
                      onChange={(e) =>
                        setItens((old) =>
                          old.map((o, i) =>
                            i === idx ? { ...o, horas: Number(e.target.value) } : o,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
                {itens.length === 0 && (
                  <p className="py-2 text-center text-xs text-slate-500">
                    Nenhuma função cadastrada — importe pela planilha ou cadastre funções na aba
                    Colaboradores.
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Total do dia: <strong>{totalDia}</strong> pessoas.
              </p>
            </div>
            <div>
              <Label htmlFor="ef-obs">Observação</Label>
              <Input
                id="ef-obs"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={!podeSalvarAba}
              className="bg-blue-700 hover:bg-blue-800"
            >
              Salvar apontamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
