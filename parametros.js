// ============================================================================
// PARAMETROS.JS — ABA 4: PARAMETRIZAÇÃO E VERSIONAMENTO DA RÉGUA (6 PILARES)
// ============================================================================

let regraAtualAtiva = null;

function inicializarParametros() {
  [
    'paramPesoFxEcon',
    'paramPesoEmbalo',
    'paramPesoExtraEcon',
    'paramPesoAmarelaComAcel',
    'paramPesoAmarelaSemAcel',
    'paramPesoParado'
  ].forEach((id) => {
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
      document.getElementById('badgeRegraAtivaParam').textContent =
        `Regra Ativa: ${regraAtualAtiva.nome_regra} (desde ${regraAtualAtiva.vigencia_inicio})`;

      const datas = obterDatasMesAtual();
      document.getElementById('paramNome').value = `${regraAtualAtiva.nome_regra} (Revisão)`;
      document.getElementById('paramVigencia').value = datas.fim;
      document.getElementById('paramDistMin').value = regraAtualAtiva.distancia_minima_km;
      document.getElementById('paramNotaMin').value = regraAtualAtiva.nota_minima;
      document.getElementById('paramPontosMax').value = regraAtualAtiva.pontos_premiacao_max;

      document.getElementById('paramMetaFxEcon').value = regraAtualAtiva.meta_faixa_economica_pct;
      document.getElementById('paramPesoFxEcon').value = regraAtualAtiva.peso_faixa_economica;
      document.getElementById('paramMetaEmbalo').value = regraAtualAtiva.meta_embalo_pct;
      document.getElementById('paramPesoEmbalo').value = regraAtualAtiva.peso_embalo;
      document.getElementById('paramMetaExtraEcon').value = regraAtualAtiva.meta_extra_economica_pct;
      document.getElementById('paramPesoExtraEcon').value = regraAtualAtiva.peso_extra_economica;

      document.getElementById('paramMetaAmarelaComAcel').value =
        regraAtualAtiva.meta_faixa_amarela_com_acel_max_pct ?? 1;
      document.getElementById('paramPesoAmarelaComAcel').value =
        regraAtualAtiva.peso_faixa_amarela_com_acel ?? 10;
      document.getElementById('paramMetaAmarelaSemAcel').value =
        regraAtualAtiva.meta_faixa_amarela_sem_acel_max_pct ?? 3;
      document.getElementById('paramPesoAmarelaSemAcel').value =
        regraAtualAtiva.peso_faixa_amarela_sem_acel ?? 5;

      document.getElementById('paramMetaParado').value = regraAtualAtiva.meta_parado_ligado_max_pct;
      document.getElementById('paramPesoParado').value = regraAtualAtiva.peso_parado_ligado;

      document.getElementById('paramLimVel').value = regraAtualAtiva.limite_excesso_velocidade;
      document.getElementById('paramDescVel').value = regraAtualAtiva.desconto_excesso_velocidade;
      document.getElementById('paramLimFreada').value = regraAtualAtiva.limite_freada_brusca;
      document.getElementById('paramDescFreada').value = regraAtualAtiva.desconto_freada_brusca;
      document.getElementById('paramLimAcel').value = regraAtualAtiva.limite_aceleracao_brusca;
      document.getElementById('paramDescAcel').value = regraAtualAtiva.desconto_aceleracao_brusca;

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
          <td class="num">${fmtNum(r.nota_minima, 1)}</td>
          <td class="num">${fmtInt(r.pontos_premiacao_max)} pts</td>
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
    Number(document.getElementById('paramPesoFxEcon').value || 0) +
    Number(document.getElementById('paramPesoEmbalo').value || 0) +
    Number(document.getElementById('paramPesoExtraEcon').value || 0) +
    Number(document.getElementById('paramPesoAmarelaComAcel').value || 0) +
    Number(document.getElementById('paramPesoAmarelaSemAcel').value || 0) +
    Number(document.getElementById('paramPesoParado').value || 0);

  document.getElementById('somaPesosLabel').textContent = fmtNum(soma, 0);
}

async function salvarNovaRegra(e) {
  e.preventDefault();

  const metaAmarelaComAcel = Number(document.getElementById('paramMetaAmarelaComAcel').value);
  const pesoAmarelaComAcel = Number(document.getElementById('paramPesoAmarelaComAcel').value);
  const metaAmarelaSemAcel = Number(document.getElementById('paramMetaAmarelaSemAcel').value);
  const pesoAmarelaSemAcel = Number(document.getElementById('paramPesoAmarelaSemAcel').value);

  const payload = {
    nome_regra: document.getElementById('paramNome').value,
    vigencia_inicio: document.getElementById('paramVigencia').value,
    distancia_minima_km: Number(document.getElementById('paramDistMin').value),
    nota_minima: Number(document.getElementById('paramNotaMin').value),
    pontos_premiacao_max: Number(document.getElementById('paramPontosMax').value),
    meta_faixa_economica_pct: Number(document.getElementById('paramMetaFxEcon').value),
    peso_faixa_economica: Number(document.getElementById('paramPesoFxEcon').value),
    meta_embalo_pct: Number(document.getElementById('paramMetaEmbalo').value),
    peso_embalo: Number(document.getElementById('paramPesoEmbalo').value),
    meta_extra_economica_pct: Number(document.getElementById('paramMetaExtraEcon').value),
    peso_extra_economica: Number(document.getElementById('paramPesoExtraEcon').value),
    meta_faixa_amarela_max_pct: metaAmarelaComAcel + metaAmarelaSemAcel,
    peso_faixa_amarela: pesoAmarelaComAcel + pesoAmarelaSemAcel,
    meta_faixa_amarela_com_acel_max_pct: metaAmarelaComAcel,
    peso_faixa_amarela_com_acel: pesoAmarelaComAcel,
    meta_faixa_amarela_sem_acel_max_pct: metaAmarelaSemAcel,
    peso_faixa_amarela_sem_acel: pesoAmarelaSemAcel,
    meta_parado_ligado_max_pct: Number(document.getElementById('paramMetaParado').value),
    peso_parado_ligado: Number(document.getElementById('paramPesoParado').value),
    limite_excesso_velocidade: Number(document.getElementById('paramLimVel').value),
    desconto_excesso_velocidade: Number(document.getElementById('paramDescVel').value),
    limite_freada_brusca: Number(document.getElementById('paramLimFreada').value),
    desconto_freada_brusca: Number(document.getElementById('paramDescFreada').value),
    limite_aceleracao_brusca: Number(document.getElementById('paramLimAcel').value),
    desconto_aceleracao_brusca: Number(document.getElementById('paramDescAcel').value)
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
