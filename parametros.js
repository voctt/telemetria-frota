// ============================================================================
// PARAMETROS.JS — ABA 4: PARAMETRIZAÇÃO E VERSIONAMENTO DA RÉGUA
// ============================================================================

let regraAtualAtiva = null;

function inicializarParametros() {
  ['pPesoFxEcon', 'pPesoEmbalo', 'pPesoExtraEcon', 'pPesoAmarela', 'pPesoParado'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', atualizarSomaPesos);
  });

  const form = document.getElementById('formRegra');
  if (form) {
    form.addEventListener('submit', salvarNovaRegra);
  }
}

async function carregarRegras(forcarAtualizacao = false) {
  try {
    const data = await apiGet({ acao: 'regras' }, true, forcarAtualizacao);
    regraAtualAtiva = data.regra_ativa;
    const hist = data.historico_regras || [];

    if (regraAtualAtiva) {
      document.getElementById('badgeRegraAtualParam').textContent =
        `Ativa: ${regraAtualAtiva.nome_regra} (desde ${regraAtualAtiva.vigencia_inicio})`;

      const datas = obterDatasMesAtual();
      document.getElementById('pNomeRegra').value = `${regraAtualAtiva.nome_regra} (Revisão)`;
      document.getElementById('pVigenciaInicio').value = datas.fim;
      document.getElementById('pDistMinima').value = regraAtualAtiva.distancia_minima_km;
      document.getElementById('pNotaMinima').value = regraAtualAtiva.nota_minima;
      document.getElementById('pPontosMax').value = regraAtualAtiva.pontos_premiacao_max;

      document.getElementById('pMetaFxEcon').value = regraAtualAtiva.meta_faixa_economica_pct;
      document.getElementById('pPesoFxEcon').value = regraAtualAtiva.peso_faixa_economica;
      document.getElementById('pMetaEmbalo').value = regraAtualAtiva.meta_embalo_pct;
      document.getElementById('pPesoEmbalo').value = regraAtualAtiva.peso_embalo;
      document.getElementById('pMetaExtraEcon').value = regraAtualAtiva.meta_extra_economica_pct;
      document.getElementById('pPesoExtraEcon').value = regraAtualAtiva.peso_extra_economica;
      document.getElementById('pMetaAmarela').value = regraAtualAtiva.meta_faixa_amarela_max_pct;
      document.getElementById('pPesoAmarela').value = regraAtualAtiva.peso_faixa_amarela;
      document.getElementById('pMetaParado').value = regraAtualAtiva.meta_parado_ligado_max_pct;
      document.getElementById('pPesoParado').value = regraAtualAtiva.peso_parado_ligado;

      document.getElementById('pLimVel').value = regraAtualAtiva.limite_excesso_velocidade;
      document.getElementById('pDescVel').value = regraAtualAtiva.desconto_excesso_velocidade;
      document.getElementById('pLimFreada').value = regraAtualAtiva.limite_freada_brusca;
      document.getElementById('pDescFreada').value = regraAtualAtiva.desconto_freada_brusca;
      document.getElementById('pLimAcel').value = regraAtualAtiva.limite_aceleracao_brusca;
      document.getElementById('pDescAcel').value = regraAtualAtiva.desconto_aceleracao_brusca;

      atualizarSomaPesos();
    }

    document.getElementById('tbodyHistoricoRegras').innerHTML = hist
      .map(
        (r) => `
        <tr>
          <td>#${r.id_regra}</td>
          <td><strong>${r.nome_regra}</strong></td>
          <td>${r.vigencia_inicio}</td>
          <td>${r.vigencia_fim || '<span class="pill pill-ok">Vigente Atual</span>'}</td>
          <td class="num">${fmtInt(r.distancia_minima_km)} km</td>
          <td class="num">&ge; ${r.meta_faixa_economica_pct}%</td>
          <td class="num">&ge; ${r.meta_embalo_pct}%</td>
          <td class="num">&ge; ${r.meta_extra_economica_pct}%</td>
          <td class="num">&le; ${r.meta_parado_ligado_max_pct}%</td>
          <td>Vel: ${r.limite_excesso_velocidade} | Fre: ${r.limite_freada_brusca} | Acel: ${r.limite_aceleracao_brusca}</td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    mostrarToast(`Erro ao carregar réguas: ${err.message}`);
  }
}

function atualizarSomaPesos() {
  const soma =
    Number(document.getElementById('pPesoFxEcon').value || 0) +
    Number(document.getElementById('pPesoEmbalo').value || 0) +
    Number(document.getElementById('pPesoExtraEcon').value || 0) +
    Number(document.getElementById('pPesoAmarela').value || 0) +
    Number(document.getElementById('pPesoParado').value || 0);

  document.getElementById('somaPesosTexto').textContent = fmtNum(soma, 0);
}

async function salvarNovaRegra(e) {
  e.preventDefault();

  const payload = {
    nome_regra: document.getElementById('pNomeRegra').value,
    vigencia_inicio: document.getElementById('pVigenciaInicio').value,
    distancia_minima_km: Number(document.getElementById('pDistMinima').value),
    nota_minima: Number(document.getElementById('pNotaMinima').value),
    pontos_premiacao_max: Number(document.getElementById('pPontosMax').value),
    meta_faixa_economica_pct: Number(document.getElementById('pMetaFxEcon').value),
    peso_faixa_economica: Number(document.getElementById('pPesoFxEcon').value),
    meta_embalo_pct: Number(document.getElementById('pMetaEmbalo').value),
    peso_embalo: Number(document.getElementById('pPesoEmbalo').value),
    meta_extra_economica_pct: Number(document.getElementById('pMetaExtraEcon').value),
    peso_extra_economica: Number(document.getElementById('pPesoExtraEcon').value),
    meta_faixa_amarela_max_pct: Number(document.getElementById('pMetaAmarela').value),
    peso_faixa_amarela: Number(document.getElementById('pPesoAmarela').value),
    meta_parado_ligado_max_pct: Number(document.getElementById('pMetaParado').value),
    peso_parado_ligado: Number(document.getElementById('pPesoParado').value),
    limite_excesso_velocidade: Number(document.getElementById('pLimVel').value),
    desconto_excesso_velocidade: Number(document.getElementById('pDescVel').value),
    limite_freada_brusca: Number(document.getElementById('pLimFreada').value),
    desconto_freada_brusca: Number(document.getElementById('pDescFreada').value),
    limite_aceleracao_brusca: Number(document.getElementById('pLimAcel').value),
    desconto_aceleracao_brusca: Number(document.getElementById('pDescAcel').value)
  };

  try {
    await apiPost('salvar_regra', payload);
    mostrarToast('Nova régua salva e ativada com histórico preservado!');
    await carregarRegras(true);
    if (typeof carregarRanking === 'function') {
      await carregarRanking(true);
    }
  } catch (err) {
    mostrarToast(`Erro ao salvar régua: ${err.message}`);
  }
}
