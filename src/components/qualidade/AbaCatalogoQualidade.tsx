// Abas de catálogo do módulo QUALIDADE: Anomalias (AN-001..AN-166) e
// Origens de falha (OF-001..OF-026) — listagem com busca, edição de descrição,
// ativar/desativar e criação de itens novos (código sugerido automaticamente).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { CartaoEquip, Rotulo, inputCls, Vazio } from '@/components/equipamentos/uiEquip'
import { AZUL_QUAL, FaixaQual, Carregando } from '@/components/qualidade/uiQual'
import { ComboboxCatalogo } from '@/components/qualidade/ComboboxCatalogo'
import type { OpcaoCombobox } from '@/components/qualidade/ComboboxCatalogo'
import { podeGravar } from '@/lib/alcadas'
import { useAlcadas } from '@/contexts/AlcadasContext'
import DialogImportacaoCatalogoFvs from './DialogImportacaoCatalogoFvs'
import {
  listarCatalogo,
  criarCatalogo,
  atualizarCatalogo,
  type CatalogoItem,
} from '@/services/qualidade'

export type TipoCatalogo = 'anomalias' | 'origens'

const PREFIXO: Record<TipoCatalogo, string> = { anomalias: 'AN', origens: 'OF' }
const TITULO: Record<TipoCatalogo, string> = {
  anomalias: 'Catálogo de anomalias',
  origens: 'Catálogo de origens de falha',
}
const SUGESTAO: Record<TipoCatalogo, string> = {
  anomalias: 'AN-001 — dica: use o padrão AN-xxx do catálogo oficial',
  origens: 'OF-001 — dica: use o padrão OF-xxx do catálogo oficial',
}

export default function AbaCatalogoQualidade({ tipo }: { tipo: TipoCatalogo }) {
  const [itens, setItens] = useState<CatalogoItem[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [novoCodigo, setNovoCodigo] = useState('')
  const [novaDescricao, setNovaDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [importarAberto, setImportarAberto] = useState(false)
  const { nivel } = useAlcadas()
  // Alçada: o botão de importação só aparece para quem pode gravar no módulo
  // Qualidade (EDITAR/MODIFICAR) — masters Marlon/Carla sempre (padrão do app).
  const podeImportar = podeGravar(nivel('Qualidade'))

  const recarregar = useCallback(async () => {
    const rs = await listarCatalogo(tipo)
    setItens(rs)
    return rs
  }, [tipo])

  useEffect(() => {
    setCarregando(true)
    recarregar().finally(() => setCarregando(false))
  }, [recarregar])

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase()
    if (!t) return itens
    return itens.filter(
      (i) => i.codigo.toLowerCase().includes(t) || (i.descricao || '').toLowerCase().includes(t),
    )
  }, [itens, busca])

  const proximoCodigo = useMemo(() => {
    const prefixo = PREFIXO[tipo]
    let maior = 0
    for (const i of itens) {
      const m = String(i.codigo || '').match(/^AN-(\d+)$|^OF-(\d+)$/)
      const n = m ? parseInt(m[1] || m[2], 10) : NaN
      if (!isNaN(n) && n > maior) maior = n
    }
    return prefixo + '-' + String(maior + 1).padStart(3, '0')
  }, [itens, tipo])

  const criar = async () => {
    const codigo = novoCodigo.trim() || proximoCodigo
    if (!codigo) return
    if (itens.some((i) => i.codigo.toLowerCase() === codigo.toLowerCase())) {
      toast({ title: 'Já existe um item com o código ' + codigo + '.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await criarCatalogo(tipo, codigo, novaDescricao)
      await recarregar()
      setNovoCodigo('')
      setNovaDescricao('')
      toast({ title: 'Item ' + codigo + ' adicionado ao catálogo.' })
    } catch (err) {
      toast({
        title: 'Erro ao criar item',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const alternarAtivo = async (item: CatalogoItem) => {
    try {
      await atualizarCatalogo(tipo, item.id, { ativo: !item.ativo })
      await recarregar()
      toast({ title: 'Item ' + item.codigo + (item.ativo ? ' desativado.' : ' reativado.') })
    } catch (err) {
      toast({
        title: 'Erro ao atualizar item',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const salvarDescricao = async (item: CatalogoItem, descricao: string) => {
    if (descricao === (item.descricao || '')) return
    try {
      await atualizarCatalogo(tipo, item.id, { descricao })
      await recarregar()
      toast({ title: 'Descrição de ' + item.codigo + ' salva.' })
    } catch (err) {
      toast({
        title: 'Erro ao salvar descrição',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  if (carregando) return <Carregando />

  const ativos = itens.filter((i) => i.ativo).length

  return (
    <div className="space-y-3">
      <CartaoEquip className="p-0">
        <FaixaQual>
          <h3 className="text-sm font-bold uppercase tracking-wide">
            {TITULO[tipo]} ({ativos} ativos de {itens.length})
          </h3>
        </FaixaQual>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {podeImportar && (
              <Button
                type="button"
                variant="outline"
                className="border-sky-300 text-sky-800 hover:bg-sky-50"
                onClick={() => setImportarAberto(true)}
              >
                <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
                Importar planilha
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
            <div>
              <Rotulo htmlFor={'cat-cod-' + tipo}>Novo código</Rotulo>
              <input
                id={'cat-cod-' + tipo}
                className={inputCls}
                value={novoCodigo}
                onChange={(e) => setNovoCodigo(e.target.value)}
                placeholder={proximoCodigo}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor={'cat-desc-' + tipo}>Descrição</Rotulo>
              <input
                id={'cat-desc-' + tipo}
                className={inputCls}
                value={novaDescricao}
                onChange={(e) => setNovaDescricao(e.target.value)}
                placeholder={SUGESTAO[tipo]}
                autoComplete="off"
              />
            </div>
            <button
              type="button"
              disabled={salvando}
              onClick={criar}
              className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:opacity-60"
              style={{ backgroundColor: AZUL_QUAL }}
            >
              + Adicionar
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Itens do catálogo aparecem no combobox do passo “Classificação” da RNC. Itens sem
            descrição usam só o código.
          </p>
        </div>
      </CartaoEquip>

      <CartaoEquip>
        <Rotulo htmlFor={'cat-busca-' + tipo}>Buscar</Rotulo>
        <input
          id={'cat-busca-' + tipo}
          className={inputCls}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Código (AN-010) ou descrição…"
          autoComplete="off"
        />
      </CartaoEquip>

      <CartaoEquip className="p-0">
        {lista.length === 0 ? (
          <Vazio>Nenhum item encontrado com a busca atual.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100">
            {lista.map((i) => (
              <li key={i.id} className="px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded px-2 py-0.5 text-[11px] font-bold text-white"
                    style={{ backgroundColor: i.ativo ? AZUL_QUAL : '#94a3b8' }}
                  >
                    {i.codigo}
                  </span>
                  <input
                    aria-label={'Descrição de ' + i.codigo}
                    className={inputCls + ' max-w-md flex-1'}
                    defaultValue={i.descricao || ''}
                    onBlur={(e) => salvarDescricao(i, e.target.value.trim())}
                    placeholder="Sem descrição — clique para escrever"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => alternarAtivo(i)}
                    className="min-h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {i.ativo ? 'Desativar' : 'Reativar'}
                  </button>
                </div>
                {(i.criado_por || '') !== '' && (
                  <p className="mt-0.5 text-[11px] text-slate-400">Criado por {i.criado_por}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </CartaoEquip>

      <DialogImportacaoCatalogoFvs
        aberto={importarAberto}
        onAbrirMudou={setImportarAberto}
        aoImportar={() => void recarregar()}
      />
    </div>
  )
}

/** Opções do combobox de classificação: catálogo do banco + valores legados (compatibilidade). */
export async function opcoesDeCatalogo(
  tipo: TipoCatalogo,
  legados: readonly string[],
): Promise<OpcaoCombobox[]> {
  let itens: CatalogoItem[] = []
  try {
    itens = await listarCatalogo(tipo)
  } catch (_) {
    itens = []
  }
  const doBanco: OpcaoCombobox[] = itens
    .filter((i) => i.ativo)
    .map((i) => ({
      valor: i.codigo,
      rotulo: i.descricao ? i.codigo + ' — ' + i.descricao : i.codigo,
      detalhe: i.descricao ? undefined : 'sem descrição',
    }))
  const legado: OpcaoCombobox[] = legados.map((v) => ({ valor: v, rotulo: v + ' (legado)' }))
  return [...doBanco, ...legado]
}
