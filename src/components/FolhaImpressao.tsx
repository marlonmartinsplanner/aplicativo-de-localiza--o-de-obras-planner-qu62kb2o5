// Folha de impressão dos módulos Equipamentos (OS, Medição, Contrato de
// Locação) — painel branco exibido só na impressão, com CSS @media print que
// esconde todo o resto da página (padrão do bloco #impressao-os-sst da OS de
// Segurança, v0.0.129). Cabeçalho com a logo Planner + rodapé com a assinatura
// manuscrita gravada no registro (ImagemAssinaturaImpressa).
import type { ReactNode } from 'react'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { assinaturaDe } from '@/services/assinaturas'

interface Props {
  /** Id do elemento que contém a folha — precisa ser único no módulo. */
  idImpressao: string
  titulo: string
  subtitulo?: string
  /** Registro da ficha — de onde sai o campo assinatura_risco. */
  registro: unknown
  rotuloAssinatura?: string
  /** Botões/observação mostrados na tela e escondidos na impressão. */
  barraAcoes?: ReactNode
  children: ReactNode
}

export function FolhaImpressao({
  idImpressao,
  titulo,
  subtitulo,
  registro,
  rotuloAssinatura = 'Assinatura (risco)',
  barraAcoes,
  children,
}: Props) {
  return (
    <div id={idImpressao}>
      {/* Bloco de ações — some na impressão */}
      {barraAcoes && <div className="print:hidden">{barraAcoes}</div>}

      {/* Folha impressa — some na tela */}
      <div className="hidden print:block" role="figure" aria-label={'Impressão — ' + titulo}>
        <CabecalhoImpressao titulo={titulo} subtitulo={subtitulo} />
        <div className="mt-3 space-y-2 text-[13px] text-slate-900">{children}</div>
        <div className="mt-6 flex justify-end border-t border-slate-300 pt-2">
          <ImagemAssinaturaImpressa registro={registro} rotulo={rotuloAssinatura} />
        </div>
      </div>
    </div>
  )
}

export default FolhaImpressao
