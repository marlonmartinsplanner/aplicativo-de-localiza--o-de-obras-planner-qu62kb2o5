/// <reference path="../pb_data/types.d.ts" />
// Hook — EDITAÇÃO DE OS DE EQUIPAMENTOS (equip_os) no SERVIDOR.
//
// Regra (v0.0.176, pedido "Permitir edição de ordens de serviço"): editar uma
// OS existente exige alçada de gravação na aba EQUIPAMENTOS — EDITAR ou
// MODIFICAR (ou ser master: Marlon/Carla Martins). NÃO é mais exigido ser o
// criador da OS ou o superior do setor.
//
// Espelha exatamente a lógica do frontend (src/lib/alcadas.ts):
//   1) master (e-mail)        -> pode editar;
//   2) permissoes['Equipamentos'] (JSON granular, mig 0035) quando existir ->
//      pode editar se `editar` ou `criar` marcados;
//   3) sem granular, nível antigo alcadas['Equipamentos'] (mig 0027);
//      SEM registro de alçada o default é MODIFICAR (nivelPadrao()) -> pode.
//
// Usa onRecordUpdateRequest (só chamadas HTTP): o app.save() interno do hook
// equipamentos.pb.js (propagação de obra na transferência do ativo) NÃO passa
// por aqui e segue intacto. Criação de OS não é bloqueada aqui — a regra de
// create da coleção (por papel) continua valendo.

onRecordUpdateRequest('equip_os', (e) => {
  const auth = e.requestInfo().auth || null
  if (!auth) {
    throw new ForbiddenError('Autentique-se para editar a OS.')
  }

  const podeEditar = (function () {
    try {
      // 1) master por e-mail (mesma lista do frontend, MASTERS em alcadas.ts)
      const email = String(auth.email || '').toLowerCase()
      if (
        email === 'marlon_martins@construtoraplanner.com.br' ||
        email === 'carla_martins@construtoraplanner.com.br'
      ) {
        return true
      }

      // 2) registro de alçadas do usuário (um por usuário, índice único)
      let al = null
      try {
        al = e.app.findFirstRecordByFilter('alcadas_abas', 'usuario = {:u}', { u: auth.id })
      } catch (_) {
        al = null
      }
      if (!al) {
        // sem registro de alçada: default do app é MODIFICAR -> pode editar
        return true
      }

      const aba = 'Equipamentos'

      // 3) permissões granulares (JSON `permissoes`) têm prioridade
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

      // 4) nível antigo (JSON `alcadas`): EDITAR ou MODIFICAR podem gravar
      //    — calculado primeiro (mesma prioridade de permsEfetivas():
      //    granular só vale quando o nível permite acesso).
      const niveis = lerJson('alcadas')
      const nivel = niveis ? niveis[aba] : null
      if (nivel === 'NAO_ACESSAR' || nivel === 'BLOQUEAR' || nivel === 'LER') {
        return false
      }

      const perms = lerJson('permissoes')
      if (perms && perms[aba]) {
        const p = perms[aba]
        return !!(p.editar || p.criar)
      }

      // sem nível marcado: default do app é MODIFICAR -> pode
      return true
    } catch (err) {
      console.log('[equip_os_permissoes] falha ao avaliar alçada de ' + auth.id + ': ' + err)
      return false
    }
  })()

  if (!podeEditar) {
    throw new ForbiddenError(
      'Sem alçada de edição em Equipamentos: você pode consultar a OS, mas não editá-la.',
    )
  }

  e.next()
})
