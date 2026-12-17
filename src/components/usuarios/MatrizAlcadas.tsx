import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import {
  ABAS_APP,
  ehMaster,
  nivelDePerms,
  nivelEfetivo,
  PERMS_NENHUMA,
  permsDeNivel,
  type AlcadasPorAba,
  type PermsAba,
  type PermissoesPorAba,
} from '@/lib/alcadas'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { ShieldAlert, Loader2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

const PERMISSOES_ABA = [
  { chave: 'ler', rotulo: 'Acessar/Ler' },
  { chave: 'editar', rotulo: 'Editar' },
  { chave: 'criar', rotulo: 'Criar' },
  { chave: 'excluir', rotulo: 'Excluir' },
] as const

interface Props {
  idUsuario: string
  nomeUsuario: string
  emailUsuario: string
  /** Só MASTER pode alterar — para os demais a matriz fica somente leitura. */
  editavel: boolean
  aoSalvo?: () => void
}

/** Marca o usuário como sem acesso a uma aba (zera as 4 permissões). */
function semAcesso(p: PermsAba): boolean {
  return !p.ler && !p.editar && !p.criar && !p.excluir
}

export function MatrizAlcadas({ idUsuario, nomeUsuario, emailUsuario, editavel, aoSalvo }: Props) {
  const [marcas, setMarcas] = useState<PermissoesPorAba>({})
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const r = await pb.collection('alcadas_abas').getFirstListItem(`usuario = "${idUsuario}"`)
      const gravadas = (r.permissoes || {}) as PermissoesPorAba
      const legadas = (r.alcadas || {}) as AlcadasPorAba
      // Aba sem marca granular herda o nível antigo (radio) — mostra como ficará.
      const completas: PermissoesPorAba = {}
      ABAS_APP.forEach((aba) => {
        completas[aba] = gravadas[aba]
          ? { ...PERMS_NENHUMA, ...gravadas[aba] }
          : permsDeNivel(nivelEfetivo(legadas, aba, emailUsuario))
      })
      setMarcas(completas)
    } catch {
      // Sem registro ainda: mostra as permissões padrão até o master gravar.
      // "Usuários e alçadas de acesso" é exclusivo dos masters — para os
      // demais o padrão é "Sem acesso".
      const padrao: PermissoesPorAba = {}
      ABAS_APP.forEach((aba) => {
        padrao[aba] =
          aba === 'Usuários' && !ehMaster(emailUsuario)
            ? { ...PERMS_NENHUMA }
            : permsDeNivel('MODIFICAR')
      })
      setMarcas(padrao)
    } finally {
      setCarregando(false)
    }
  }, [idUsuario, emailUsuario])

  useEffect(() => {
    carregar()
  }, [carregar])

  const marcar = (aba: (typeof ABAS_APP)[number], perm: keyof PermsAba, valor: boolean) => {
    setMarcas((atual) => {
      const daAba: PermsAba = {
        ler: false,
        editar: false,
        criar: false,
        excluir: false,
        ...(atual[aba] || {}),
      }
      daAba[perm] = valor
      // "Sem acesso" zera tudo; conceder qualquer outra marca implica acesso.
      if (perm === 'ler' && !valor) {
        daAba.editar = false
        daAba.criar = false
        daAba.excluir = false
      }
      if (perm !== 'ler' && valor) daAba.ler = true
      return { ...atual, [aba]: daAba }
    })
  }

  const salvar = async () => {
    setSalvando(true)
    try {
      // Grava também o nível legado, para as telas que leem `alcadas`.
      const alcadasNivel: AlcadasPorAba = {}
      Object.entries(marcas).forEach(([aba, p]) => {
        alcadasNivel[aba as (typeof ABAS_APP)[number]] = nivelDePerms(p as PermsAba)
      })
      // "Usuários e alçadas de acesso" é exclusivo dos masters: para um não
      // master o nível gravado é sempre "sem acesso", venha do que vier.
      const marcasEfetivas: PermissoesPorAba = { ...marcas }
      if (!ehMaster(emailUsuario)) {
        marcasEfetivas['Usuários'] = { ...PERMS_NENHUMA }
        alcadasNivel['Usuários'] = 'NAO_ACESSAR'
      }
      const existente = await pb
        .collection('alcadas_abas')
        .getFirstListItem(`usuario = "${idUsuario}"`)
        .catch(() => null)
      if (existente) {
        await pb.collection('alcadas_abas').update(existente.id, {
          permissoes: marcasEfetivas,
          alcadas: alcadasNivel,
        })
      } else {
        await pb.collection('alcadas_abas').create({
          usuario: idUsuario,
          permissoes: marcasEfetivas,
          alcadas: alcadasNivel,
        })
      }
      toast({ title: 'Alçadas salvas', description: `${nomeUsuario} atualizado.` })
      aoSalvo?.()
    } catch (e) {
      toast({
        title: 'Erro ao salvar alçadas.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando alçadas…
      </div>
    )
  }

  // Master da lista: linhas travadas (acesso fixo total).
  const fixo = ehMaster(emailUsuario)
  // Aba Usuários de um não-master: sempre "Sem acesso" (exclusivo dos masters).
  const travaUsuarios = !fixo

  return (
    <div>
      {!editavel && (
        <p className="mb-3 flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Somente usuários MASTER (Marlon e Carla Martins) podem alterar as alçadas — visualização
          somente leitura.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Permissões de {nomeUsuario} por módulo do app</caption>
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="pb-2">
                Módulo
              </th>
              {PERMISSOES_ABA.map((p) => (
                <th key={p.chave} scope="col" className="pb-2 text-center">
                  {p.rotulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ABAS_APP.map((aba) => {
              const perms: PermsAba = {
                ler: false,
                editar: false,
                criar: false,
                excluir: false,
                ...(marcas[aba] as PermsAba | undefined),
              }
              const exclusivaMaster = aba === 'Usuários' && travaUsuarios
              const fixa = fixo || exclusivaMaster
              const permsRender = exclusivaMaster ? { ...PERMS_NENHUMA } : perms
              return (
                <tr key={aba} className={semAcesso(permsRender) && !fixa ? 'opacity-60' : ''}>
                  <th scope="row" className="py-2 text-left font-medium text-slate-800">
                    {aba}
                    {fixo ? (
                      <Badge className="ml-2 bg-slate-900 text-white">MASTER</Badge>
                    ) : exclusivaMaster ? (
                      <Badge variant="secondary" className="ml-2">
                        Exclusivo dos masters
                      </Badge>
                    ) : (
                      semAcesso(perms) && (
                        <Badge variant="secondary" className="ml-2">
                          Sem acesso
                        </Badge>
                      )
                    )}
                  </th>
                  {PERMISSOES_ABA.map((p) => (
                    <td key={p.chave} className="py-2 text-center">
                      <Checkbox
                        checked={fixa ? !!permsRender[p.chave] : !!perms[p.chave]}
                        disabled={!editavel || salvando || fixa}
                        onCheckedChange={(v) => marcar(aba, p.chave, v === true)}
                        aria-label={`${p.rotulo} em ${aba}`}
                      />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          “Acessar/Ler” desmarcado esconde a aba por completo (“Sem acesso”). Marcar Editar, Criar
          ou Excluir marca o acesso automaticamente.
        </p>
        {editavel && !fixo && (
          <Button className="min-h-11" disabled={salvando} onClick={salvar}>
            {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar alçadas
          </Button>
        )}
        {fixo && (
          <p className="text-xs text-slate-500">Usuário MASTER — alçadas fixas de acesso total.</p>
        )}
      </div>
    </div>
  )
}
