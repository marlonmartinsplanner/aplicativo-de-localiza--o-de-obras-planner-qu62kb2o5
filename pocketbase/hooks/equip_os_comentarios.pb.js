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
// Após gravar o comentário (POST), o RESPONSÁVEL da OS (equip_os.criado_por —
// o usuário criador, mesma fonte do filtro de responsável da Manutenção)
// recebe, quando NÃO é o próprio comentarista:
//   1) notificação in-app na coleção equip_os_notificacoes (mig 0050) —
//      aparece no sino do Navbar com badge de não lidas;
//   2) e-mail pt-BR pelo mailer nativo do PocketBase ($app.newMailClient(),
//      o mesmo serviço do "esqueci minha senha") quando o responsável tem
//      e-mail cadastrado.
// Falha em notificação ou e-mail NÃO aborta a gravação do comentário
// (try/catch + console.log) — o comentário volta 200 de qualquer forma.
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
  let os = null
  try {
    os = e.app.findRecordById('equip_os', osId)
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

  // ——— Notificar o RESPONSÁVEL da OS (in-app + e-mail) —————————————————
  // Helpers declarados DENTRO do callback: o JSVM roda callbacks em pool de
  // VMs separadas — função de topo referenciada aqui dentro não existe.
  const escaparHtml = function (s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  const notificarResponsavel = function () {
    // Responsável da OS = usuário que a criou (equip_os.criado_por — o mesmo
    // critério do filtro de responsável da Manutenção, v0.0.174).
    const respId = String(os.get('criado_por') || '').trim()
    if (!respId || respId === String(auth.id)) {
      // sem responsável, ou o próprio comentarista É o responsável — nada a fazer
      return
    }

    // dados do responsável (nome, e-mail) — sem eles, sem e-mail
    let respNome = respId
    let respEmail = ''
    try {
      const resp = e.app.findRecordById('users', respId)
      respNome = String(resp.get('name') || '') || respNome
      respEmail = String(resp.get('email') || '').trim()
    } catch (_) {
      // responsável inexistente (usuário apagado) — segue sem e-mail
    }

    // identificação da OS para a notificação/e-mail
    // Preferências do responsável (mig 0054): sem linha = tudo ligado.
    const prefPermite = (uid, chave) => {
      try {
        const p = e.app.findFirstRecordByFilter('notificacao_preferencias', 'usuario = {:u}', {
          u: uid,
        })
        return p.get(chave) !== false
      } catch (_) {
        return true
      }
    }

    const osNumero = String(os.get('numero') || '').trim()
    const osTipo = String(os.get('tipo') || '').trim()

    // equipamento da OS (descrição é o que o time reconhece; código CAF como reforço)
    let equipamento = ''
    try {
      const ativoId = String(os.get('ativo') || '').trim()
      if (ativoId) {
        const ativo = e.app.findRecordById('equip_ativos', ativoId)
        const desc = String(ativo.get('descricao') || '').trim()
        const caf = String(ativo.get('codigo_caf') || '').trim()
        equipamento = desc ? (caf ? desc + ' (' + caf + ')' : desc) : caf
      }
    } catch (_) {}

    const dataHora = new Date().toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    // ——— 1) Notificação in-app ————————————————————————————————————————
    try {
      const colNotif = e.app.findCollectionByNameOrId('equip_os_notificacoes')
      const notif = new Record(colNotif)
      notif.set('usuario_destino', respId)
      notif.set('os', osId)
      notif.set('os_numero', osNumero || String(os.id))
      notif.set('equipamento', equipamento)
      notif.set('autor_comentario', auth.id)
      notif.set('autor_nome', autorNome)
      notif.set('comentario_id', String(reg.id))
      notif.set('comentario', texto)
      notif.set('lida', false)
      if (prefPermite(respId, 'os_comentario_sino')) e.app.save(notif)
    } catch (errN) {
      console.log('[os-comentarios] falha ao gravar notificação in-app: ' + errN)
    }

    // ——— 2) E-mail para o responsável —————————————————————————————————
    if (!prefPermite(respId, 'os_comentario_email')) return
    if (!respEmail) {
      console.log('[os-comentarios] responsável ' + respId + ' sem e-mail — e-mail não enviado')
      return
    }

    const assunto = 'Novo comentário na OS ' + (osNumero || String(os.id))
    const linhaOs = 'OS ' + (osNumero || String(os.id)) + (osTipo ? ' (' + osTipo + ')' : '')

    const mensagem = new MailerMessage({
      from: {
        address: $app.settings().meta.senderAddress,
        name: $app.settings().meta.senderName,
      },
      to: [{ address: respEmail }],
      subject: assunto,
      html:
        '<p>Olá, ' +
        escaparHtml(respNome) +
        '.</p>' +
        '<p><strong>' +
        escaparHtml(autorNome) +
        '</strong> comentou na ' +
        escaparHtml(linhaOs) +
        '</p>' +
        (equipamento ? '<p>Equipamento: ' + escaparHtml(equipamento) + '</p>' : '') +
        '<blockquote style="border-left:3px solid #cbd5e1;margin:8px 0;padding:4px 12px;color:#334155">' +
        escaparHtml(texto) +
        '</blockquote>' +
        '<p style="color:#64748b;font-size:12px">' +
        escaparHtml(dataHora) +
        ' (horário de Brasília) · Planner Engenharia — Gestão de Obras</p>',
      text:
        'Olá, ' +
        respNome +
        '.\n\n' +
        autorNome +
        ' comentou na ' +
        linhaOs +
        '\n' +
        (equipamento ? 'Equipamento: ' + equipamento + '\n' : '') +
        '\n"' +
        texto +
        '"\n\n' +
        dataHora +
        ' (horário de Brasília)\nPlanner Engenharia — Gestão de Obras',
    })

    try {
      // Mailer nativo do PocketBase (o mesmo da recuperação de senha) — o
      // serviço SMTP já configurado no backend; nada de segredo novo aqui.
      $app.newMailClient().send(mensagem)
    } catch (errMail) {
      // e-mail que falha NÃO aborta a gravação do comentário nem a notificação
      console.log('[os-comentarios] falha ao enviar e-mail para ' + respEmail + ': ' + errMail)
    }
  }

  // Falha em qualquer etapa NÃO aborta o comentário (try/catch + log).
  try {
    notificarResponsavel()
  } catch (errN) {
    console.log('[os-comentarios] falha ao notificar responsável da OS ' + osId + ': ' + errN)
  }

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
