/// <reference path="../pb_data/types.d.ts" />
// Hook — COMENTÁRIOS das OS de equipamentos (histórico imutável).
//
// Rotas (prefixo /backend/v1/ do app — /api/ é recusado no deploy):
//   GET  /backend/v1/planner/os-comentarios?os=<id>  — lista de comentários da
//     OS, ordem cronológica (mais antigo primeiro), autor resolvido (nome).
//   POST /backend/v1/planner/os-comentarios          — grava um comentário.
//
// Gravação (POST) exige a MESMA alçada de edição em Equipamentos do diálogo da
// OS e do hook equip_os_permissoes.pb.js (v0.0.176):
//   1) master (e-mail Marlon/Carla) -> pode;
//   2) permissoes['Equipamentos'] (JSON granular, mig 0035) quando existir ->
//      pode se `editar` ou `criar` marcados;
//   3) sem granular, nível antigo alcadas['Equipamentos'] (mig 0027) — LER/
//      NAO_ACESSAR/BLOQUEAR negam; SEM registro de alçada o default do app é
//      MODIFICAR -> pode.
//
// O autor vem SEMPRE de e.requestInfo().auth (nunca do corpo do pedido) e a
// escrita na coleção é bloqueada pela API (regras null, mig 0049) — este hook
// é o único caminho. Comentários gravados não podem ser editados nem excluídos
// (histórico imutável — não há rota de update/delete).
//
// Runtime goja do PocketBase (JSVM): NADA no escopo do arquivo — cada callback
// carrega seus próprios helpers internos. Sempre record.id (nunca .getId()).

routerAdd('GET', '/backend/v1/planner/os-comentarios', (e) => {
  const auth = e.requestInfo().auth || null
  if (!auth) {
    throw new ForbiddenError('Autentique-se para ver os comentários.')
  }

  const osId = String(e.request.url.query().get('os') || '').trim()
  if (!osId) {
    throw new BadRequestError('Informe a OS (parâmetro os).')
  }

  // Nome do autor (fallback id) — helper local do callback.
  const nomeAutor = function (id) {
    try {
      const u = e.app.findRecordById('users', id)
      return String(u.get('name') || '') || id
    } catch (_) {
      return id
    }
  }

  // mais antigo primeiro — ordem cronológica de leitura (rastro de andamento)
  const registros = e.app.findRecordsByFilter(
    'equip_os_comentarios',
    'os = {:os}',
    'created, id',
    500,
    0,
    { os: osId },
  )

  const comentarios = registros.map(function (r) {
    const autorId = String(r.get('autor') || '')
    return {
      id: String(r.id),
      os: String(r.get('os') || ''),
      autor: autorId,
      autor_nome: nomeAutor(autorId),
      texto: String(r.get('texto') || ''),
      created: String(r.get('created') || ''),
    }
  })

  return e.json(200, { comentarios })
})

routerAdd('POST', '/backend/v1/planner/os-comentarios', (e) => {
  const auth = e.requestInfo().auth || null
  if (!auth) {
    throw new ForbiddenError('Autentique-se para comentar na OS.')
  }

  // Alçada de edição em Equipamentos — MESMA lógica de equip_os_permissoes.pb.js
  // (e do frontend src/lib/alcadas.ts). Helper local do callback (JSVM não vê
  // declarações de topo dentro dos callbacks).
  const podeEditarEquipamentos = function () {
    try {
      const email = String(auth.email || '').toLowerCase()
      if (
        email === 'marlon_martins@construtoraplanner.com.br' ||
        email === 'carla_martins@construtoraplanner.com.br'
      ) {
        return true
      }

      // registro de alçadas do usuário (um por usuário, índice único)
      let al = null
      try {
        al = e.app.findFirstRecordByFilter('alcadas_abas', 'usuario = {:u}', { u: auth.id })
      } catch (_) {
        al = null
      }
      if (!al) {
        // sem registro de alçada: default do app é MODIFICAR -> pode
        return true
      }

      const aba = 'Equipamentos'

      const lerJson = function (campo) {
        try {
          const bruto = al.getString(campo) || ''
          if (!bruto) return null
          const v = JSON.parse(bruto)
          return v && typeof v === 'object' ? v : null
        } catch (_) {
          return null
        }
      }

      // nível antigo (JSON `alcadas`): negam ANTES da granular (mesma
      // prioridade de permsEfetivas(): granular só vale quando o nível permite)
      const niveis = lerJson('alcadas')
      const nivel = niveis ? niveis[aba] : null
      if (nivel === 'NAO_ACESSAR' || nivel === 'BLOQUEAR' || nivel === 'LER') {
        return false
      }

      // permissões granulares (JSON `permissoes`) têm prioridade sobre o default
      const perms = lerJson('permissoes')
      if (perms && perms[aba]) {
        const p = perms[aba]
        return !!(p.editar || p.criar)
      }

      // sem nível marcado: default do app é MODIFICAR -> pode
      return true
    } catch (err) {
      console.log('[os-comentarios] falha ao avaliar alçada de ' + auth.id + ': ' + err)
      return false
    }
  }

  if (!podeEditarEquipamentos()) {
    throw new ForbiddenError(
      'Sem alçada de edição em Equipamentos: você pode consultar os comentários, mas não comentar.',
    )
  }

  const corpo = e.requestInfo().body || {}
  const osId = String(corpo.os || '').trim()
  const texto = String(corpo.texto || '').trim()
  if (!osId) {
    throw new BadRequestError('Informe a OS do comentário.')
  }
  if (!texto) {
    throw new BadRequestError('O comentário não pode ficar vazio.')
  }
  if (texto.length > 2000) {
    throw new BadRequestError('Comentário muito longo (máximo de 2000 caracteres).')
  }

  // a OS precisa existir (valida antes de gravar)
  try {
    e.app.findRecordById('equip_os', osId)
  } catch (_) {
    throw new NotFoundError('OS não encontrada.')
  }

  // Padrão do projeto: new Record(colecao), NUNCA new Record('nome') — uma
  // string no construtor estoura a ponte Go→JS e derruba o endpoint com 500.
  const col = e.app.findCollectionByNameOrId('equip_os_comentarios')
  const reg = new Record(col)
  reg.set('os', osId)
  reg.set('autor', auth.id) // autor SEMPRE do token, nunca do cliente
  reg.set('texto', texto)
  e.app.save(reg)

  // Nome do autor (fallback id) — helper local do callback.
  let autorNome = String(auth.id)
  try {
    const u = e.app.findRecordById('users', auth.id)
    autorNome = String(u.get('name') || '') || autorNome
  } catch (_) {}

  return e.json(200, {
    comentario: {
      id: String(reg.id),
      os: osId,
      autor: String(auth.id),
      autor_nome: autorNome,
      texto: texto,
      created: String(reg.get('created') || ''),
    },
  })
})
