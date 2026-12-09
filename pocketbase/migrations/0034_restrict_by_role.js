/**
 * 0034 — Restringe as regras de API das coleções de módulo pelo papel do usuário.
 *
 * - Adiciona o campo `papel` (texto) à coleção users, se ainda não existir.
 * - Preenche o papel "gerente" nos usuários master (Marlon e Carla Martins).
 * - Cada regra exige @request.auth.id != "" E o papel adequado.
 * - Coleções fora desta lista (users, perfis, alcadas, auditoria, core) não mudam.
 */

// Busca a coleção; devolve null se ela não existir nesta instância.
function pegarColecao(app, nome) {
  try {
    return app.findCollectionByNameOrId(nome)
  } catch (e) {
    console.log('[0034] coleção ausente, ignorada: ' + nome)
    return null
  }
}

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    if (!users.fields.getByName('papel')) {
      users.fields.add(new TextField({ name: 'papel', max: 40 }))
      app.save(users)
    }

    const masters = [
      'marlon_martins@construtoraplanner.com.br',
      'carla_martins@construtoraplanner.com.br',
    ]
    masters.forEach((email) => {
      const achados = app.findRecordsByFilter('users', 'email = {:email}', '', 1, 0, {
        email: email,
      })
      achados.forEach((rec) => {
        rec.set('papel', 'gerente')
        app.save(rec)
      })
    })

    // Empreiteiros: banco e chave PIX só o gerente altera/exclui.
    ;['empreiteiros'].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo")'
      col.updateRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Contratos.
    ;['contratos'].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "engenheiro")'
      col.updateRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Sub-coleções de terceirizados (FVS, medições, catálogo, documentos).
    ;[
      'documentos_empreiteiro',
      'servicos_catalogo',
      'itens_fvs_padrao',
      'itens_contrato',
      'fvs',
      'itens_fvs',
      'medicoes_terceirizados',
      'itens_medicao_terc',
    ].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Colaboradores: CPF só para gerente, administrativo e RH.
    ;['colaboradores'].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "rh")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "rh")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "rh")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "rh")'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // APR.
    ;['aprs'].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "engenheiro" || @request.auth.papel = "seguranca")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "engenheiro" || @request.auth.papel = "seguranca")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "engenheiro" || @request.auth.papel = "seguranca")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "engenheiro" || @request.auth.papel = "seguranca")'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Qualidade (RNC, FVS, catálogos).
    ;[
      'qual_rnc',
      'qual_fvs',
      'qual_modelos_servico',
      'qual_historico',
      'qual_rtnc_emissoes',
      'qual_cat_anomalias',
      'qual_cat_origens_falha',
    ].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "qualidade" || @request.auth.papel = "engenheiro")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "qualidade" || @request.auth.papel = "engenheiro")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "qualidade" || @request.auth.papel = "engenheiro")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "qualidade")'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Equipamentos e almoxarifado.
    ;[
      'equip_categorias',
      'equip_ativos',
      'equip_modelos_checklist',
      'equip_ativos_lote',
      'equip_documentos',
      'equip_eventos',
      'equip_cautelas',
      'equip_inspecoes',
      'equip_planos_manutencao',
      'equip_os',
      'equip_contratos_locacao',
      'equip_regras_parada',
      'equip_partes_diarias',
      'equip_abastecimentos',
      'equip_medicoes',
      'equip_config',
      'equip_param_custo',
      'equip_checklists_ativo',
      'alm_material',
      'alm_requisicao',
      'alm_entrada',
      'alm_saida',
      'alm_historico',
    ].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "administrativo" || @request.auth.papel = "engenheiro")'
      col.deleteRule = '@request.auth.id != "" && @request.auth.papel = "gerente"'
      app.save(col)
    })

    // Rotina de campo e SST.
    ;[
      'dds',
      'presencas_dds',
      'temas_dds',
      'epis',
      'epis_inspecao',
      'acidentes',
      'ocorrencias',
      'rdos',
      'rotinas_prazo',
      'config_rdo',
      'integracoes',
      'sst_empresa',
      'sst_funcao',
      'sst_epi_catalogo',
      'sst_colaborador',
      'sst_efetivo_diario',
      'sst_dds_tema',
      'sst_dds',
      'sst_epi_entrega',
      'sst_epi_termo',
      'sst_epi_estoque_mov',
      'sst_param_normativo',
      'sst_pin',
      'sst_audit_log',
      'sst_apr_modelo',
      'sst_apr',
      'sst_os_funcao',
      'sst_os_operacional',
      'sst_pt',
      'sst_pt_executante',
      'sst_inspecao_canteiro',
      'sst_fase3_treinamentos',
      'sst_fase3_turmas',
      'sst_fase3_aso',
      'sst_fase3_atestados',
      'sst_fase3_ocorrencias',
      'sst_fase3_cipa',
      'sst_fase3_docs',
      'sst_cat_inspecoes_itens',
      'sst_cat_inspecao_origens',
    ].forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "seguranca" || @request.auth.papel = "engenheiro" || @request.auth.papel = "rh")'
      col.viewRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "seguranca" || @request.auth.papel = "engenheiro" || @request.auth.papel = "rh")'
      col.createRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "seguranca" || @request.auth.papel = "engenheiro" || @request.auth.papel = "rh")'
      col.updateRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "seguranca" || @request.auth.papel = "engenheiro" || @request.auth.papel = "rh")'
      col.deleteRule =
        '@request.auth.id != "" && (@request.auth.papel = "gerente" || @request.auth.papel = "seguranca")'
      app.save(col)
    })
  },
  (app) => {
    const nomes = [
      'empreiteiros',
      'contratos',
      'documentos_empreiteiro',
      'servicos_catalogo',
      'itens_fvs_padrao',
      'itens_contrato',
      'fvs',
      'itens_fvs',
      'medicoes_terceirizados',
      'itens_medicao_terc',
      'colaboradores',
      'aprs',
      'dds',
      'presencas_dds',
      'temas_dds',
      'epis',
      'epis_inspecao',
      'acidentes',
      'ocorrencias',
      'rdos',
      'rotinas_prazo',
      'config_rdo',
      'integracoes',
      'qual_rnc',
      'qual_fvs',
      'qual_modelos_servico',
      'qual_historico',
      'qual_rtnc_emissoes',
      'qual_cat_anomalias',
      'qual_cat_origens_falha',
      'equip_categorias',
      'equip_ativos',
      'equip_modelos_checklist',
      'equip_ativos_lote',
      'equip_documentos',
      'equip_eventos',
      'equip_cautelas',
      'equip_inspecoes',
      'equip_planos_manutencao',
      'equip_os',
      'equip_contratos_locacao',
      'equip_regras_parada',
      'equip_partes_diarias',
      'equip_abastecimentos',
      'equip_medicoes',
      'equip_config',
      'equip_param_custo',
      'equip_checklists_ativo',
      'alm_material',
      'alm_requisicao',
      'alm_entrada',
      'alm_saida',
      'alm_historico',
      'sst_empresa',
      'sst_funcao',
      'sst_epi_catalogo',
      'sst_colaborador',
      'sst_efetivo_diario',
      'sst_dds_tema',
      'sst_dds',
      'sst_epi_entrega',
      'sst_epi_termo',
      'sst_epi_estoque_mov',
      'sst_param_normativo',
      'sst_pin',
      'sst_audit_log',
      'sst_apr_modelo',
      'sst_apr',
      'sst_os_funcao',
      'sst_os_operacional',
      'sst_pt',
      'sst_pt_executante',
      'sst_inspecao_canteiro',
      'sst_fase3_treinamentos',
      'sst_fase3_turmas',
      'sst_fase3_aso',
      'sst_fase3_atestados',
      'sst_fase3_ocorrencias',
      'sst_fase3_cipa',
      'sst_fase3_docs',
      'sst_cat_inspecoes_itens',
      'sst_cat_inspecao_origens',
    ]
    nomes.forEach((nome) => {
      const col = pegarColecao(app, nome)
      if (!col) return
      col.listRule = '@request.auth.id != ""'
      col.viewRule = '@request.auth.id != ""'
      col.createRule = '@request.auth.id != ""'
      col.updateRule = '@request.auth.id != ""'
      col.deleteRule = '@request.auth.id != ""'
      app.save(col)
    })
  },
)
