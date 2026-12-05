import pb from '../lib/pocketbase/client'
import type {
  Perfil,
  Colaborador,
  Integracao,
  TemaDds,
  Dds,
  PresencaDds,
  Apr,
  Epi,
  EpiInspecao,
  Acidente,
  Ocorrencia,
  Rdo,
  RotinaPrazo,
  ConfigRdo,
  FrenteObra,
} from '../types/rotina'

// ----------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------

function tratarErro(erro: unknown, acao: string): never {
  console.error('[rotina] ' + acao, erro)
  throw erro
}

/** Arquivo de imagem → URL para <img src>. */
export function urlArquivo(
  registro: { id: string; collectionName?: string; collectionId?: string },
  nome: string,
): string {
  const col = registro.collectionName || registro.collectionId || ''
  if (!col || !nome) return ''
  return pb.files.getURL(registro as never, nome)
}

// ----------------------------------------------------------------------
// Perfis
// ----------------------------------------------------------------------
export async function listarPerfis(): Promise<Perfil[]> {
  return pb.collection('perfis').getFullList<Perfil>({ sort: 'nome' })
}

export async function criarPerfil(dados: Partial<Perfil>): Promise<Perfil> {
  return pb.collection('perfis').create<Perfil>(dados)
}

// ----------------------------------------------------------------------
// Colaboradores e integrações
// ----------------------------------------------------------------------
export async function listarColaboradores(somenteAtivos = false): Promise<Colaborador[]> {
  const filtro = somenteAtivos ? 'ativo = true' : ''
  return pb.collection('colaboradores').getFullList<Colaborador>({ filter: filtro, sort: 'nome' })
}

export async function criarColaborador(dados: Partial<Colaborador>): Promise<Colaborador> {
  return pb.collection('colaboradores').create<Colaborador>(dados)
}

export async function atualizarColaborador(
  id: string,
  dados: Partial<Colaborador>,
): Promise<Colaborador> {
  return pb.collection('colaboradores').update<Colaborador>(id, dados)
}

export async function listarIntegracoes(): Promise<Integracao[]> {
  return pb
    .collection('integracoes')
    .getFullList<Integracao>({ expand: 'colaborador', sort: '-data' })
}

export async function criarIntegracao(dados: Partial<Integracao>): Promise<Integracao> {
  return pb.collection('integracoes').create<Integracao>(dados)
}

// ----------------------------------------------------------------------
// DDS
// ----------------------------------------------------------------------
export async function listarTemasDds(): Promise<TemaDds[]> {
  return pb.collection('temas_dds').getFullList<TemaDds>({ filter: 'ativo = true', sort: 'tema' })
}

export async function criarTemaDds(dados: Partial<TemaDds>): Promise<TemaDds> {
  return pb.collection('temas_dds').create<TemaDds>(dados)
}

export async function listarDds(obraId?: string): Promise<Dds[]> {
  return pb.collection('dds').getFullList<Dds>({
    expand: 'tema',
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data',
  })
}

export async function criarDds(dados: Partial<Dds>, fotos?: File[]): Promise<Dds> {
  if (fotos && fotos.length > 0) {
    // PocketBase: campos file (dds.foto) exigem multipart/form-data com os arquivos
    const fd = new FormData()
    for (const [k, v] of Object.entries(dados)) {
      if (v === undefined || v === null) continue
      fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
    }
    for (const f of fotos) fd.append('foto', f, f.name)
    return pb.collection('dds').create<Dds>(fd)
  }
  return pb.collection('dds').create<Dds>(dados)
}

export async function criarPresenca(dados: Partial<PresencaDds>): Promise<PresencaDds> {
  return pb.collection('presencas_dds').create<PresencaDds>(dados)
}

export async function listarPresencas(ddsId: string): Promise<PresencaDds[]> {
  return pb
    .collection('presencas_dds')
    .getFullList<PresencaDds>({ filter: `dds = "${ddsId}"`, sort: 'nome' })
}

// ----------------------------------------------------------------------
// APR
// ----------------------------------------------------------------------
export async function listarAprs(obraId?: string): Promise<Apr[]> {
  return pb.collection('aprs').getFullList<Apr>({
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data',
  })
}

export async function aprovarApr(id: string, aprovadaPor: string): Promise<Apr> {
  return pb.collection('aprs').update<Apr>(id, {
    status: 'Aprovada',
    responsaveis: aprovadaPor,
  })
}

export async function criarApr(dados: Partial<Apr>): Promise<Apr> {
  return pb.collection('aprs').create<Apr>(dados)
}

export async function atualizarApr(id: string, dados: Partial<Apr>): Promise<Apr> {
  return pb.collection('aprs').update<Apr>(id, dados)
}

// ----------------------------------------------------------------------
// EPI/EPC
// ----------------------------------------------------------------------
export async function listarEpis(obraId?: string): Promise<Epi[]> {
  return pb.collection('epis').getFullList<Epi>({
    expand: 'colaborador,obra',
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data_entrega',
  })
}

export async function criarEpi(dados: Partial<Epi>): Promise<Epi> {
  return pb.collection('epis').create<Epi>(dados)
}

export async function listarInspecoesEpc(obraId?: string): Promise<EpiInspecao[]> {
  return pb.collection('epis_inspecao').getFullList<EpiInspecao>({
    expand: 'epi',
    filter: obraId ? `epi.obra = "${obraId}"` : '',
    sort: '-data',
  })
}

export async function criarInspecaoEpc(dados: Partial<EpiInspecao>): Promise<EpiInspecao> {
  return pb.collection('epis_inspecao').create<EpiInspecao>(dados)
}

// ----------------------------------------------------------------------
// Acidentes
// ----------------------------------------------------------------------
export async function listarAcidentes(obraId?: string): Promise<Acidente[]> {
  return pb.collection('acidentes').getFullList<Acidente>({
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data',
  })
}

export async function criarAcidente(dados: Partial<Acidente>): Promise<Acidente> {
  return pb.collection('acidentes').create<Acidente>(dados)
}

// ----------------------------------------------------------------------
// Ocorrências
// ----------------------------------------------------------------------
export async function listarOcorrencias(obraId?: string): Promise<Ocorrencia[]> {
  return pb.collection('ocorrencias').getFullList<Ocorrencia>({
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data',
  })
}

/** Próximo número sequencial: 000100, 000101, ... */
export async function proximoNumeroOcorrencia(): Promise<string> {
  const ultima = await pb.collection('ocorrencias').getList<Ocorrencia>(1, 1, { sort: '-numero' })
  const atual = ultima.items[0]?.numero
  const n = atual ? parseInt(atual, 10) + 1 : 100
  return String(n).padStart(6, '0')
}

export async function criarOcorrencia(dados: Partial<Ocorrencia>): Promise<Ocorrencia> {
  return pb.collection('ocorrencias').create<Ocorrencia>(dados)
}

export async function atualizarOcorrencia(
  id: string,
  dados: Partial<Ocorrencia>,
): Promise<Ocorrencia> {
  return pb.collection('ocorrencias').update<Ocorrencia>(id, dados)
}

// ----------------------------------------------------------------------
// RDO
// ----------------------------------------------------------------------
export async function listarRdos(obraId?: string): Promise<Rdo[]> {
  return pb.collection('rdos').getFullList<Rdo>({
    filter: obraId ? `obra = "${obraId}"` : '',
    sort: '-data',
  })
}

export async function buscarRdo(obraId: string, dataISO: string): Promise<Rdo | undefined> {
  const lista = await pb.collection('rdos').getList<Rdo>(1, 1, {
    filter: `obra = "${obraId}" && data >= "${dataISO.slice(0, 10)} 00:00:00" && data <= "${dataISO.slice(0, 10)} 23:59:59"`,
  })
  return lista.items[0]
}

export async function criarRdo(dados: Partial<Rdo>, fotos?: File[]): Promise<Rdo> {
  // `fotos` é campo de arquivo no PocketBase — precisa ir como FormData, não no JSON.
  if (fotos && fotos.length > 0) {
    const form = new FormData()
    for (const [chave, valor] of Object.entries(dados)) {
      if (valor === undefined || valor === null) continue
      if (typeof valor === 'object') form.append(chave, JSON.stringify(valor))
      else form.append(chave, String(valor))
    }
    for (const f of fotos) form.append('fotos', f)
    return pb.collection('rdos').create<Rdo>(form)
  }
  return pb.collection('rdos').create<Rdo>(dados)
}

export async function atualizarRdo(id: string, dados: Partial<Rdo>): Promise<Rdo> {
  return pb.collection('rdos').update<Rdo>(id, dados)
}

// ----------------------------------------------------------------------
// Rotinas de prazo + config de frentes
// ----------------------------------------------------------------------
export async function listarRotinas(): Promise<RotinaPrazo[]> {
  return pb
    .collection('rotinas_prazo')
    .getFullList<RotinaPrazo>({ filter: 'ativo = true', sort: 'codigo' })
}

export async function atualizarRotina(
  id: string,
  dados: Partial<RotinaPrazo>,
): Promise<RotinaPrazo> {
  return pb.collection('rotinas_prazo').update<RotinaPrazo>(id, dados)
}

export async function buscarConfigRdo(obraId: string): Promise<ConfigRdo | undefined> {
  const lista = await pb
    .collection('config_rdo')
    .getList<ConfigRdo>(1, 1, { filter: `obra = "${obraId}"` })
  return lista.items[0]
}

export async function salvarConfigRdo(obraId: string, frentes: FrenteObra[]): Promise<ConfigRdo> {
  const atual = await buscarConfigRdo(obraId)
  if (atual) {
    return pb.collection('config_rdo').update<ConfigRdo>(atual.id, { frentes })
  }
  return pb.collection('config_rdo').create<ConfigRdo>({ obra: obraId, frentes })
}

// ----------------------------------------------------------------------
// Log de auditoria
// ----------------------------------------------------------------------
export type DadosLogAuditoria = {
  modulo: string
  colecao?: string
  registro_id?: string
  acao: 'criar' | 'editar' | 'excluir' | 'adendo' | 'aprovar' | 'encaminhar'
  quem: string
  quem_email?: string
  o_que: string
  valor_anterior?: string
  valor_novo?: string
}

export async function gravarLogAuditoria(dados: DadosLogAuditoria): Promise<void> {
  try {
    await pb.collection('log_auditoria').create(dados)
  } catch (erro) {
    // falha de log nunca bloqueia a ação do usuário, mas fica visível no console
    console.error('[rotina] falha ao gravar log de auditoria', erro)
  }
}
