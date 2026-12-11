/** FichaDds — ficha/impressão do DDS com o anexo (foto/PDF do DDS assinado) no lugar da assinatura. */
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { dataHoraBR, urlAnexoDdsSst } from '@/services/seguranca'
import type { DdsSst, PresencaDds } from '@/types/seguranca'
import { Rotulo } from './uiSst'

interface Props {
  dds: DdsSst | null
  open: boolean
  onOpenChange: (v: boolean) => void
}

export function FichaDds({ dds, open, onOpenChange }: Props) {
  if (!dds) return null
  const urlAnexo = urlAnexoDdsSst(dds)
  const nomeAnexo = dds.anexo ? decodeURIComponent(dds.anexo) : ''
  const ehImagem = /\.(jpe?g|png)$/i.test(dds.anexo || '')
  const presencas: PresencaDds[] = (() => {
    if (Array.isArray(dds.presencas)) return dds.presencas
    try {
      return JSON.parse((dds.presencas as string) || '[]')
    } catch {
      return []
    }
  })()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle>
            DDS de {dataHoraBR(dds.data + 'T' + (dds.hora || '00:00') + ':00')}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div id="impressao-dds" className="space-y-3">
            <CabecalhoImpressao
              titulo="Diálogo Diário de Segurança (DDS)"
              subtitulo="Formulário FOR-SST-06 · rev.00"
            />
            <div className="grid grid-cols-2 gap-1 text-xs">
              <span>
                <strong>Obra:</strong> {obra(dds)}
              </span>
              <span>
                <strong>Data/hora:</strong>{' '}
                {dataHoraBR(dds.data + 'T' + (dds.hora || '00:00') + ':00')}
              </span>
              <span>
                <strong>Condutor:</strong> {dds.condutor}
                {dds.condutor_funcao ? ` — ${dds.condutor_funcao}` : ''}
              </span>
              <span>
                <strong>Encarregado:</strong> {dds.encarregado || '—'}
              </span>
              <span>
                <strong>Duração:</strong> {dds.duracao_min || '—'} min
              </span>
              <span>
                <strong>Participantes:</strong> {dds.participantes || presencas.length}
              </span>
            </div>
            <div className="text-xs">
              <Rotulo>Tema</Rotulo>
              <p className="text-sm text-slate-800">
                {nomeTema(dds)}
                {dds.tema_critico ? ' — TEMA CRÍTICO' : ''}
              </p>
              <Rotulo className="mt-2">Desenvolvimento</Rotulo>
              <p className="whitespace-pre-wrap text-sm text-slate-800">
                {dds.desenvolvimento || '—'}
              </p>
              {dds.material_usado && (
                <>
                  <Rotulo className="mt-2">Material usado</Rotulo>
                  <p className="text-sm text-slate-800">{dds.material_usado}</p>
                </>
              )}
            </div>
            {presencas.length > 0 && (
              <div>
                <Rotulo>Presenças</Rotulo>
                <ul className="mt-1 list-inside list-disc text-xs text-slate-800">
                  {presencas.map((p, i) => (
                    <li key={i}>
                      {p.nome} {p.empresa ? `· ${p.empresa}` : ''} {p.funcao ? `· ${p.funcao}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <Rotulo>Anexo do DDS assinado {dds.assinada ? '(assinado)' : ''}</Rotulo>
              {urlAnexo ? (
                <div className="mt-1">
                  {ehImagem ? (
                    <a href={urlAnexo} target="_blank" rel="noreferrer">
                      <img
                        src={urlAnexo}
                        alt={`Anexo do DDS ${dds.data}`}
                        width={320}
                        height={240}
                        className="max-h-56 w-auto rounded border border-slate-200"
                      />
                    </a>
                  ) : (
                    <p className="text-sm text-slate-800">📄 {nomeAnexo}</p>
                  )}
                  <a
                    href={urlAnexo}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-blue-700 underline"
                  >
                    Abrir anexo em nova aba / baixar
                  </a>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Sem anexo (DDS antigo, sem arquivo gravado).
                </p>
              )}
            </div>
            {dds.cancelado && (
              <p className="text-xs font-semibold text-red-700">
                CANCELADO — {dds.cancelamento_justificativa}
              </p>
            )}
            <ImagemAssinaturaImpressa
              registro={dds}
              rotulo="Assinatura do condutor (risco)"
              legenda={dds.condutor}
            />
          </div>
          <div className="flex justify-end print:hidden">
            <Button variant="outline" onClick={() => window.print()} className="border-slate-300">
              Imprimir ficha
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function obra(d: DdsSst): string {
  return (typeof d.obra === 'object' ? d.obra?.nome : '') || '—'
}

function nomeTema(d: DdsSst): string {
  if (typeof d.tema === 'object') return d.tema?.titulo || '—'
  return '—'
}
