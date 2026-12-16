// Folha de impressão da OS de equipamento — conteúdo puro (sem CSS de print).
// Reusada em dois lugares, com o MESMO visual:
//  - DialogOS (folha individual #impressao-os-equip);
//  - AbaManutencao (exportação múltipla #impressao-os-equip-multi, uma folha
//    por OS selecionada, com quebra de página entre elas).
// Inclui logo Planner (CabecalhoImpressao), dados da OS, fotos anexas e
// assinatura a risco impressa (ImagemAssinaturaImpressa).
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { dataHoraBR, moedaBR } from '@/components/equipamentos/uiEquip'
import { fotosOS } from '@/components/equipamentos/fotosOS'
import { SecaoComentariosOS } from '@/components/equipamentos/SecaoComentariosOS'
import type { ComentarioOS } from '@/services/equipamentos'
import type { Ativo, OrdemServico } from '@/types/equipamentos'

interface Props {
  os: OrdemServico
  ativo?: Ativo
  /** Assinatura a risco impressa na folha (estado atual no diálogo; na lista,
   *  o valor gravado da OS). */
  assinatura?: string
  /** Comentários já carregados (histórico da OS) para saírem impressos. */
  comentarios?: ComentarioOS[]
}

export function FolhaOSEquip({ os, ativo, assinatura, comentarios }: Props) {
  const fotosImpressao = fotosOS(os)
  return (
    <>
      <CabecalhoImpressao titulo="Ordem de Serviço — Equipamentos" subtitulo={os.numero} />
      <div className="mt-3 space-y-1 text-[13px] text-slate-900">
        <p className="font-semibold">
          {os.numero} — {os.tipo} · {os.status}
          {os.ativo_parado ? ' · ATIVO PARADO' : ''}
        </p>
        <p>{ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Ativo não vinculado'}</p>
        <p>
          Aberta em {dataHoraBR(os.aberta_em)}
          {os.concluida_em ? ` · concluída em ${dataHoraBR(os.concluida_em)}` : ''}
          {os.executor ? ` · Executor: ${os.executor}` : ''}
        </p>
        <p className="whitespace-pre-line">Problema: {os.problema || '—'}</p>
        <p className="whitespace-pre-line">Solução aplicada: {os.solucao || '—'}</p>
        <p>
          Causa: {os.causa || '—'} · Peças: {os.pecas || '—'} · Horas:{' '}
          {os.horas != null ? String(os.horas) : '—'} · Custo:{' '}
          {os.custo != null ? moedaBR(os.custo) : '—'}
        </p>
        {fotosImpressao.length > 0 && (
          <div>
            <p className="font-semibold">Fotos da OS</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {fotosImpressao.map((f, i) => (
                <img
                  key={f.nome}
                  src={f.url}
                  alt={`Foto ${i + 1} da OS ${os.numero}`}
                  width={90}
                  height={90}
                  className="h-[22mm] w-[22mm] rounded border border-slate-300 object-cover"
                />
              ))}
            </div>
          </div>
        )}
        <ImagemAssinaturaImpressa
          registro={{ assinatura_risco: assinatura || '' }}
          rotulo="Assinatura do responsável pela OS (risco)"
        />
        {comentarios && comentarios.length > 0 && (
          <div className="mt-3 border-t border-slate-200 pt-2">
            <SecaoComentariosOS
              osId={os.id}
              numero={os.numero}
              podeComentar={false}
              comentarios={comentarios}
              soImpressao
            />
          </div>
        )}
      </div>
    </>
  )
}
