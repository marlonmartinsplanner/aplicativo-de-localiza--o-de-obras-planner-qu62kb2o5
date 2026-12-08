// Etapas 1–6 do formulário RNC — componentes puros controlados pelo wrapper AbaRnc.
import { useEffect, useRef, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { CartaoEquip, Rotulo, inputCls } from '@/components/equipamentos/uiEquip'
import {
  AZUL_QUAL,
  VERMELHO_NC,
  FaixaQual,
  BadgeCriticidade,
  SeloReincidente,
  anexarFoto,
  urlArquivoDe,
} from '@/components/qualidade/uiQual'
import {
  CRITICIDADES,
  SISTEMAS,
  ORIGENS_RNC,
  TIPOS_ACAO,
  ORIGENS_FALHA,
  ANOMALIAS,
  METODOS_EFICACIA,
  M_SEIS,
} from '@/utils/regrasQualidade'
import { opcoesDeCatalogo } from '@/components/qualidade/AbaCatalogoQualidade'
import { ComboboxCatalogo } from '@/components/qualidade/ComboboxCatalogo'
import type { OpcaoCombobox } from '@/components/qualidade/ComboboxCatalogo'
import type { AcaoPlano, Causa6M, Rnc } from '@/types/qualidade'

export interface ComumPasso {
  rnc: Partial<Rnc>
  set: (p: Partial<Rnc>) => void
  obras: { id: string; nome: string }[]
  reincidente: boolean
  salvar: () => Promise<void>
}

/** Selo ✓ da etapa concluída (na navegação). */
export function MarcaOk({ feito }: { feito: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={
        'inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white ' +
        (feito ? '' : 'opacity-0')
      }
      style={{ backgroundColor: feito ? '#15803d' : 'transparent' }}
    >
      ✓
    </span>
  )
}

/** Anexo de fotos com compressão e legenda — grava direto no registro da RNC. */
export function FotosRnc({ rnc, aoCarregar }: { rnc: Partial<Rnc>; aoCarregar: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const nomes = rnc.fotos || []
  const urls = rnc.id
    ? nomes.map((n) => urlArquivoDe({ collectionId: rnc.collectionId, id: rnc.id }, n))
    : []
  return (
    <div>
      <Rotulo htmlFor="rnc-foto">Fotos da não conformidade</Rotulo>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={ref}
          id="rnc-foto"
          type="file"
          accept="image/*"
          className="min-h-11 max-w-xs text-sm"
          disabled={!rnc.id}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f || !rnc.id) return
            if (f.size > 8 * 1024 * 1024) {
              toast({ title: 'Foto maior que 8 MB', variant: 'destructive' })
              return
            }
            try {
              await anexarFoto('qual_rnc', rnc.id, f)
              aoCarregar()
              toast({ title: 'Foto anexada.' })
            } catch (err) {
              toast({
                title: 'Erro ao anexar foto',
                description: String((err as Error).message),
                variant: 'destructive',
              })
            }
          }}
        />
        {!rnc.id && <p className="text-xs text-slate-500">Salve a RNC para poder anexar fotos.</p>}
      </div>
      {urls.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {urls.map((u, i) => (
            <figure key={i} className="rounded border border-slate-200 p-1">
              <img
                src={u}
                alt={'Foto ' + (i + 1) + ' da RNC'}
                width={320}
                height={240}
                className="h-24 w-full rounded object-cover"
              />
              <figcaption className="text-[11px] text-slate-500">Foto {i + 1}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}

function Gut({
  letra,
  valor,
  aoTrocar,
}: {
  letra: string
  valor: number
  aoTrocar: (v: number) => void
}) {
  return (
    <div>
      <Rotulo htmlFor={'gut-' + letra}>{letra} (1 a 5)</Rotulo>
      <select
        id={'gut-' + letra}
        className={inputCls}
        value={valor}
        onChange={(e) => aoTrocar(Number(e.target.value))}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </div>
  )
}

// ============================================================== etapa 1
export function PassoAbertura({ rnc, set, obras }: ComumPasso) {
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">1 · Abertura</h3>
        <span className="text-xs text-white/80">Dados gerais da não conformidade</span>
      </FaixaQual>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div>
          <Rotulo htmlFor="rnc-obra">Obra *</Rotulo>
          <select
            id="rnc-obra"
            className={inputCls}
            value={rnc.obra || ''}
            onChange={(e) => set({ obra: e.target.value })}
          >
            <option value="">—</option>
            {obras.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Rotulo htmlFor="rnc-local">Local (frente, trecho, estaca)</Rotulo>
          <input
            id="rnc-local"
            className={inputCls}
            value={rnc.local || ''}
            onChange={(e) => set({ local: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-objeto">Objeto</Rotulo>
          <select
            id="rnc-objeto"
            className={inputCls}
            value={rnc.objeto || 'Serviço'}
            onChange={(e) => set({ objeto: e.target.value as 'Serviço' | 'Insumo' })}
          >
            <option>Serviço</option>
            <option>Insumo</option>
          </select>
        </div>
        <div>
          <Rotulo htmlFor="rnc-servico">Serviço</Rotulo>
          <input
            id="rnc-servico"
            className={inputCls}
            value={rnc.servico || ''}
            onChange={(e) => set({ servico: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-emp">Empreiteiro / executor</Rotulo>
          <input
            id="rnc-emp"
            className={inputCls}
            value={rnc.empreiteiro || ''}
            onChange={(e) => set({ empreiteiro: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-origem">Origem da RNC</Rotulo>
          <select
            id="rnc-origem"
            className={inputCls}
            value={rnc.origem || ORIGENS_RNC[0]}
            onChange={(e) => set({ origem: e.target.value })}
          >
            {ORIGENS_RNC.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
        <div>
          <Rotulo htmlFor="rnc-tipo">Tipo de ação</Rotulo>
          <select
            id="rnc-tipo"
            className={inputCls}
            value={rnc.tipo_acao || TIPOS_ACAO[0]}
            onChange={(e) => set({ tipo_acao: e.target.value })}
          >
            {TIPOS_ACAO.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <Rotulo htmlFor="rnc-sistema">Sistema</Rotulo>
          <select
            id="rnc-sistema"
            className={inputCls}
            value={rnc.sistema || SISTEMAS[0]}
            onChange={(e) => set({ sistema: e.target.value })}
          >
            {SISTEMAS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <Rotulo htmlFor="rnc-requisito">Requisito não atendido (padrão / norma)</Rotulo>
          <input
            id="rnc-requisito"
            className={inputCls}
            value={rnc.requisito || ''}
            onChange={(e) => set({ requisito: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Rotulo htmlFor="rnc-desc">Descrição da não conformidade *</Rotulo>
          <textarea
            id="rnc-desc"
            className={inputCls}
            rows={4}
            value={rnc.descricao || ''}
            onChange={(e) => set({ descricao: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <FotosRnc rnc={rnc} aoCarregar={() => set({})} />
        </div>
      </div>
    </CartaoEquip>
  )
}

// ============================================================== etapa 2
export function PassoClassificacao({ rnc, set, reincidente }: ComumPasso) {
  const g = rnc.gut_g || 1
  const u = rnc.gut_u || 1
  const t = rnc.gut_t || 1
  const produto = g * u * t
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">2 · Classificação</h3>
        {reincidente && <SeloReincidente />}
      </FaixaQual>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div>
          <Rotulo htmlFor="rnc-crit">Criticidade</Rotulo>
          <select
            id="rnc-crit"
            className={inputCls}
            value={rnc.criticidade || 'Médio'}
            onChange={(e) => set({ criticidade: e.target.value as Rnc['criticidade'] })}
          >
            {CRITICIDADES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            O prazo de tratamento é definido pelo servidor conforme a criticidade (Crítico 5 · Médio
            15 · Mínimo 30 dias).
          </p>
        </div>
        <div>
          <Rotulo htmlFor="rnc-of">Origem da falha</Rotulo>
          <ComboboxOrigemFalha
            valor={rnc.origem_falha}
            aoTrocar={(v) => set({ origem_falha: v })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-anom">Anomalia</Rotulo>
          <ComboboxAnomalia valor={rnc.anomalia} aoTrocar={(v) => set({ anomalia: v })} />
        </div>
        <div className="sm:col-span-2">
          <p className="text-sm font-semibold text-slate-700">GUT — prioridade</p>
          <div className="mt-1 grid grid-cols-3 gap-2">
            <Gut letra="G" valor={g} aoTrocar={(v) => set({ gut_g: v })} />
            <Gut letra="U" valor={u} aoTrocar={(v) => set({ gut_u: v })} />
            <Gut letra="T" valor={t} aoTrocar={(v) => set({ gut_t: v })} />
          </div>
          <p className="mt-2 text-sm">
            Produto G×U×T:{' '}
            <span
              className="rounded px-2 py-0.5 font-bold text-white"
              style={{ backgroundColor: produto >= 60 ? VERMELHO_NC : AZUL_QUAL }}
            >
              {produto}
            </span>{' '}
            <BadgeCriticidade c={rnc.criticidade || 'Médio'} />
          </p>
        </div>
      </div>
    </CartaoEquip>
  )
}

/** Opções do catálogo de origens de falha + valores legados; carrega do banco uma vez. */
export function ComboboxOrigemFalha({
  valor,
  aoTrocar,
  disabled,
}: {
  valor?: string
  aoTrocar: (v: string) => void
  disabled?: boolean
}) {
  const [opcoes, setOpcoes] = useState<OpcaoCombobox[]>(
    ORIGENS_FALHA.map((v) => ({ valor: v, rotulo: v + ' (legado)' })),
  )
  useEffect(() => {
    let vivo = true
    opcoesDeCatalogo('origens', ORIGENS_FALHA).then((rs) => {
      if (vivo) setOpcoes(rs)
    })
    return () => {
      vivo = false
    }
  }, [])
  return (
    <ComboboxCatalogo
      id="rnc-of"
      valor={valor || ''}
      opcoes={opcoes}
      aoTrocar={aoTrocar}
      placeholder={ORIGENS_FALHA[0]}
      placeholderBusca="Buscar origem (código ou texto)…"
      disabled={disabled}
    />
  )
}

/** Opções do catálogo de anomalias + valores legados; carrega do banco uma vez. */
export function ComboboxAnomalia({
  valor,
  aoTrocar,
  disabled,
}: {
  valor?: string
  aoTrocar: (v: string) => void
  disabled?: boolean
}) {
  const [opcoes, setOpcoes] = useState<OpcaoCombobox[]>(
    ANOMALIAS.map((v) => ({ valor: v, rotulo: v + ' (legado)' })),
  )
  useEffect(() => {
    let vivo = true
    opcoesDeCatalogo('anomalias', ANOMALIAS).then((rs) => {
      if (vivo) setOpcoes(rs)
    })
    return () => {
      vivo = false
    }
  }, [])
  return (
    <ComboboxCatalogo
      id="rnc-anom"
      valor={valor || ''}
      opcoes={opcoes}
      aoTrocar={aoTrocar}
      placeholder={ANOMALIAS[0]}
      placeholderBusca="Buscar anomalia (código ou texto)…"
      disabled={disabled}
    />
  )
}

// ============================================================== etapa 3
export function PassoContencao({ rnc, set }: ComumPasso) {
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">3 · Ação de contenção</h3>
      </FaixaQual>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Rotulo htmlFor="rnc-cont-desc">Descrição da contenção</Rotulo>
          <textarea
            id="rnc-cont-desc"
            className={inputCls}
            rows={3}
            value={rnc.contencao_descricao || rnc.contencao_acao || ''}
            onChange={(e) => set({ contencao_acao: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-cont-resp">Responsável</Rotulo>
          <input
            id="rnc-cont-resp"
            className={inputCls}
            value={rnc.contencao_resp || ''}
            onChange={(e) => set({ contencao_resp: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-cont-prazo">Prazo</Rotulo>
          <input
            id="rnc-cont-prazo"
            type="date"
            className={inputCls}
            value={(rnc.contencao_prazo || '').slice(0, 10)}
            onChange={(e) => set({ contencao_prazo: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={rnc.contencao_aprovada === true}
              onChange={(e) => set({ contencao_aprovada: e.target.checked })}
            />
            Contenção aprovada pelo gestor
          </label>
        </div>
      </div>
    </CartaoEquip>
  )
}

const SEIS_VAZIO: Causa6M[] = M_SEIS.map((m) => ({ m, resposta: 'Não', desvios: '' }))

// ============================================================== etapa 4
export function PassoCausaRaiz({ rnc, set }: ComumPasso) {
  const causas: Causa6M[] =
    rnc.causas_6m && rnc.causas_6m.length === M_SEIS.length
      ? (rnc.causas_6m as Causa6M[])
      : SEIS_VAZIO
  const trocar = (idx: number, campo: 'resposta' | 'desvios', valor: string) => {
    const novas = causas.map((c, k) => (k === idx ? { ...c, [campo]: valor } : c))
    set({ causas_6m: novas })
  }
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">4 · Causa raiz</h3>
      </FaixaQual>
      <div className="p-4">
        <p className="mb-2 text-sm font-semibold text-slate-700">
          Diagrama 6M — marca “Sim” onde houve desvio
        </p>
        <div className="space-y-2">
          {causas.map((c, idx) => (
            <div
              key={c.m}
              className="flex flex-col gap-2 rounded-md border border-slate-200 p-2 sm:flex-row sm:items-center"
            >
              <span className="w-32 text-sm font-semibold text-slate-800">{c.m}</span>
              <div className="flex gap-1">
                {(['Sim', 'Não'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={c.resposta === v}
                    aria-label={c.m + ': ' + v}
                    className={
                      'min-h-11 flex-1 rounded-md border-2 px-4 text-sm font-bold ' +
                      (c.resposta === v
                        ? v === 'Sim'
                          ? 'border-transparent text-white'
                          : 'border-slate-500 bg-slate-600 text-white'
                        : 'border-slate-300 bg-white text-slate-600')
                    }
                    style={c.resposta === v && v === 'Sim' ? { backgroundColor: VERMELHO_NC } : {}}
                    onClick={() => trocar(idx, 'resposta', v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <input
                className={inputCls + ' flex-1'}
                placeholder={'Desvios em ' + c.m.toLowerCase()}
                aria-label={'Desvios em ' + c.m}
                value={c.desvios}
                onChange={(e) => trocar(idx, 'desvios', e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="mt-3">
          <Rotulo htmlFor="rnc-5pq">5 Porquês</Rotulo>
          <textarea
            id="rnc-5pq"
            className={inputCls}
            rows={4}
            placeholder={'1. …\n2. …'}
            value={rnc.cinco_porques || ''}
            onChange={(e) => set({ cinco_porques: e.target.value })}
          />
        </div>
      </div>
    </CartaoEquip>
  )
}

function acaoVazia(): AcaoPlano {
  return {
    oque: '',
    porque: '',
    quem: '',
    quando: '',
    onde: '',
    como: '',
    quanto: 0,
    status: 'Pendente',
  }
}

// ============================================================== etapa 5
export function PassoPlano({ rnc, set }: ComumPasso) {
  const plano: AcaoPlano[] = (rnc.plano as AcaoPlano[] | null) || []
  const trocar = (idx: number, campo: keyof AcaoPlano, valor: string | number) => {
    const plano2 = plano.map((a, k) => (k === idx ? { ...a, [campo]: valor } : a))
    set({ plano: plano2 })
  }
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">5 · Plano de ação 5W2H</h3>
      </FaixaQual>
      <div className="space-y-3 p-4">
        {plano.length === 0 && (
          <p className="text-sm text-slate-500">Nenhuma ação — adicione a primeira abaixo.</p>
        )}
        {plano.map((a, idx) => (
          <div key={idx} className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-slate-500">Ação {idx + 1}</span>
              <select
                className={inputCls + ' max-w-44'}
                aria-label={'Status da ação ' + (idx + 1)}
                value={a.status}
                onChange={(e) => trocar(idx, 'status', e.target.value as AcaoPlano['status'])}
              >
                <option>Pendente</option>
                <option>Em andamento</option>
                <option>Concluída</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ['oque', 'O quê?'],
                  ['porque', 'Por quê?'],
                  ['quem', 'Quem?'],
                  ['quando', 'Quando? (dd/mm/aaaa)'],
                  ['onde', 'Onde?'],
                  ['como', 'Como?'],
                ] as const
              ).map(([campo, rotulo]) => (
                <div key={campo}>
                  <Rotulo htmlFor={'pl-' + idx + '-' + campo}>{rotulo}</Rotulo>
                  <input
                    id={'pl-' + idx + '-' + campo}
                    className={inputCls}
                    value={String(a[campo] ?? '')}
                    onChange={(e) => trocar(idx, campo, e.target.value)}
                  />
                </div>
              ))}
              <div>
                <Rotulo htmlFor={'pl-' + idx + '-quanto'}>Quanto? (R$)</Rotulo>
                <input
                  id={'pl-' + idx + '-quanto'}
                  className={inputCls}
                  inputMode="decimal"
                  value={String(a.quanto ?? 0)}
                  onChange={(e) =>
                    trocar(idx, 'quanto', Number(e.target.value.replace(',', '.')) || 0)
                  }
                />
              </div>
            </div>
            <button
              type="button"
              className="mt-2 min-h-11 rounded-md border border-red-300 px-3 text-sm font-semibold text-red-700"
              onClick={() => set({ plano: plano.filter((_, k) => k !== idx) })}
            >
              Remover ação
            </button>
          </div>
        ))}
        <button
          type="button"
          className="min-h-11 rounded-md px-4 text-sm font-semibold text-white"
          style={{ backgroundColor: AZUL_QUAL }}
          onClick={() => set({ plano: [...plano, acaoVazia()] })}
        >
          + Adicionar ação
        </button>
      </div>
    </CartaoEquip>
  )
}

// ============================================================== etapa 6
export function PassoEficacia({ rnc, set }: ComumPasso) {
  const naoEficaz = rnc.eficacia_resultado === 'Não eficaz'
  return (
    <CartaoEquip className="p-0">
      <FaixaQual>
        <h3 className="text-sm font-bold uppercase tracking-wide">6 · Verificação de eficácia</h3>
      </FaixaQual>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div>
          <Rotulo htmlFor="rnc-ef-met">Método de verificação</Rotulo>
          <select
            id="rnc-ef-met"
            className={inputCls}
            value={rnc.eficacia_metodo || METODOS_EFICACIA[0]}
            onChange={(e) => set({ eficacia_metodo: e.target.value })}
          >
            {METODOS_EFICACIA.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <Rotulo htmlFor="rnc-ef-resp">Responsável</Rotulo>
          <input
            id="rnc-ef-resp"
            className={inputCls}
            value={rnc.eficacia_resp || ''}
            onChange={(e) => set({ eficacia_resp: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-ef-data">Data da verificação</Rotulo>
          <input
            id="rnc-ef-data"
            type="date"
            className={inputCls}
            value={(rnc.eficacia_data || '').slice(0, 10)}
            onChange={(e) => set({ eficacia_data: e.target.value })}
          />
        </div>
        <div>
          <Rotulo htmlFor="rnc-ef-res">Resultado</Rotulo>
          <select
            id="rnc-ef-res"
            className={inputCls}
            value={rnc.eficacia_resultado || ''}
            onChange={(e) => set({ eficacia_resultado: e.target.value })}
          >
            <option value="">—</option>
            <option>Eficaz</option>
            <option>Não eficaz</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <Rotulo htmlFor="rnc-ef-ev">Evidências / observações</Rotulo>
          <textarea
            id="rnc-ef-ev"
            className={inputCls}
            rows={3}
            value={rnc.eficacia_evidencias || ''}
            onChange={(e) => set({ eficacia_evidencias: e.target.value })}
          />
        </div>
        {naoEficaz && (
          <div className="rounded-md border-2 border-red-300 bg-red-50 p-3 sm:col-span-2">
            <p className="text-sm font-semibold text-red-800">
              Eficácia “Não eficaz”: ao salvar, uma nova RNC vinculada é aberta automaticamente (o
              servidor numera e define o prazo).
            </p>
          </div>
        )}
      </div>
    </CartaoEquip>
  )
}
