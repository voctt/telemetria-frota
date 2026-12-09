// ============================================================================
// RANKING.JS — ABA 1: RANKING DE CONDUÇÃO & AUDITORIA DE RASTREABILIDADE
// ============================================================================

let listaMotoristasIdentificados = [];
let regraAtualRanking = { distancia_minima_km: 500, nota_minima: 50 };
let regrasPerfisRanking = null;
let filtroFaixaNotaAtivo = 'TODOS';
let registrosAuditoriaExportacao = [];
let mapaMetaVeiculosRanking = new Map();

// Estado em memória para evitar chamadas repetidas ao Worker ao trocar Filial ou Isentar Parado
let dadosBrutosRankingCache = {
  chaveRecorteServer: '',
  brutoRanking: [],
  veiculosFrota: [],
  perfisBase: null
};

function obterChaveRecorteServerAtual() {
  const inicio = document.getElementById('filtroInicio')?.value || '';
  const fim = document.getElementById('filtroFim')?.value || '';
  const porte = document.getElementById('filtroPorte')?.value || '';
  const placa = document.getElementById('filtroPlaca')?.value || '';
  const simularAtual = document.getElementById('filtroModoRegra')?.value || '0';
  return `${inicio}|${fim}|${porte}|${placa}|${simularAtual}`;
}

function inicializarRanking() {
  document.getElementById('btnAtualizarRanking').addEventListener('click', () => {
    const chaveAtual = obterChaveRecorteServerAtual();
    if (
      dadosBrutosRankingCache.chaveRecorteServer === chaveAtual &&
      dadosBrutosRankingCache.brutoRanking.length > 0
    ) {
      reprocessarRankingEmMemoria();
    } else {
      carregarRanking(false);
    }
  });

  // Troca de Filial ou Isentar Parado recalcula 100% em memória (0 leituras no D1)
  document.getElementById('filtroFilial')?.addEventListener('change', () => {
    if (dadosBrutosRankingCache.brutoRanking.length > 0) {
      reprocessarRankingEmMemoria();
    }
  });

  document.getElementById('chkIgnorarParado')?.addEventListener('change', () => {
    if (dadosBrutosRankingCache.brutoRanking.length > 0) {
      reprocessarRankingEmMemoria();
    }
  });

  document.getElementById('btnLimparFiltros').addEventListener('click', () => {
    const d = obterDatasMesAtual();
    document.getElementById('filtroInicio').value = d.inicio;
    document.getElementById('filtroFim').value = d.fim;
    if (document.getElementById('filtroFilial')) {
      document.getElementById('filtroFilial').value = '';
    }
    if (document.getElementById('filtroPorte')) {
      document.getElementById('filtroPorte').value = '';
    }
    document.getElementById('filtroPlaca').value = '';
    document.getElementById('filtroModoRegra').value = '0';
    document.getElementById('chkIgnorarParado').checked = true;
    const inputBusca = document.getElementById('buscaMotoristaTabela');
    if (inputBusca) inputBusca.value = '';
    filtroFaixaNotaAtivo = 'TODOS';
    document.querySelectorAll('#tierFilterBar .tier-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === 'TODOS');
    });

    const chaveAtual = obterChaveRecorteServerAtual();
    if (
      dadosBrutosRankingCache.chaveRecorteServer === chaveAtual &&
      dadosBrutosRankingCache.brutoRanking.length > 0
    ) {
      reprocessarRankingEmMemoria();
    } else {
      carregarRanking(false);
    }
  });

  document.getElementById('buscaMotoristaTabela').addEventListener('input', () => {
    renderizarTabelaRanking(listaMotoristasIdentificados);
  });

  document.getElementById('btnExportarAuditoriaCsv')?.addEventListener('click', exportarAuditoriaCsv);

  // Filtros rápidos por faixa de desempenho
  document.querySelectorAll('#tierFilterBar .tier-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      filtroFaixaNotaAtivo = btn.dataset.tier || 'TODOS';
      document.querySelectorAll('#tierFilterBar .tier-pill').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderizarTabelaRanking(listaMotoristasIdentificados);
    });
  });

  // Controles do Modal de Metodologia
  const modal = document.getElementById('modalMetodologia');
  const abrirModal = () => {
    renderizarConteudoModalMetodologia(regraAtualRanking, regrasPerfisRanking);
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');
  };
  const fecharModal = () => {
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
  };

  document.getElementById('btnAbrirMetodologia')?.addEventListener('click', abrirModal);
  document.getElementById('btnFecharMetodologia')?.addEventListener('click', fecharModal);
  document.getElementById('btnEntendiMetodologia')?.addEventListener('click', fecharModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) fecharModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
      fecharModal();
    }
  });
}

function atualizarDatalistMotoristas(lista) {
  const datalist = document.getElementById('listaSugestoesMotoristas');
  if (!datalist) return;
  datalist.innerHTML = lista
    .map((m) => `<option value="${m.nome_motorista}"></option>`)
    .join('');
}

function formatarKmEstilizado(valorKm) {
  const formatado = fmtNum(valorKm, 1);
  const idxVirgula = formatado.lastIndexOf(',');
  if (idxVirgula === -1) {
    return `<span class="km-val-num"><strong class="km-int-bold">${formatado}</strong> <span class="km-dec-muted">km</span></span>`;
  }
  const parteInteira = formatado.slice(0, idxVirgula);
  const parteDecimal = formatado.slice(idxVirgula);
  return `<span class="km-val-num"><strong class="km-int-bold">${parteInteira}</strong><span class="km-dec-muted">${parteDecimal} km</span></span>`;
}

function classificarFaixaNota(nota) {
  const n = Number(nota || 0);
  if (n >= 80) return 'EXCELENTE';
  if (n >= 65) return 'REGULAR';
  if (n >= 50) return 'ATENCAO';
  return 'CRITICO';
}

function atualizarContadoresFaixasNota(lista) {
  const contagens = {
    TODOS: lista.length,
    EXCELENTE: 0,
    REGULAR: 0,
    ATENCAO: 0,
    CRITICO: 0
  };
  lista.forEach((m) => {
    const tier = classificarFaixaNota(m.pontuacao?.nota_final);
    contagens[tier] = (contagens[tier] || 0) + 1;
  });

  const elTodos = document.getElementById('cntTierTodos');
  const elExc = document.getElementById('cntTierExcelente');
  const elReg = document.getElementById('cntTierRegular');
  const elAte = document.getElementById('cntTierAtencao');
  const elCri = document.getElementById('cntTierCritico');

  if (elTodos) elTodos.textContent = fmtInt(contagens.TODOS);
  if (elExc) elExc.textContent = fmtInt(contagens.EXCELENTE);
  if (elReg) elReg.textContent = fmtInt(contagens.REGULAR);
  if (elAte) elAte.textContent = fmtInt(contagens.ATENCAO);
  if (elCri) elCri.textContent = fmtInt(contagens.CRITICO);
}

function renderizarCelulaBarraMeta(valorPct, metaPct, tipo = 'maior', tituloTooltip = '') {
  const val = Math.max(0, Number(valorPct || 0));
  const meta = Math.max(0.1, Number(metaPct || 0));
  const largura = Math.min(100, Math.max(6, val));

  let classeCor = 'ok';
  if (tipo === 'maior') {
    if (val >= meta) classeCor = 'ok';
    else if (val >= meta * 0.7) classeCor = 'warn';
    else classeCor = 'danger';
  } else {
    if (val <= meta) classeCor = 'ok';
    else if (val <= meta * 1.8) classeCor = 'warn';
    else classeCor = 'danger';
  }

  return `
    <div class="kpi-pill-meter ${classeCor}" ${tituloTooltip ? `title="${tituloTooltip}"` : ''}>
      <span class="kpi-pill-val">${fmtNum(val, 1)}%</span>
      <div class="kpi-pill-bar">
        <i style="width:${largura.toFixed(0)}%"></i>
      </div>
    </div>
  `;
}

// ============================================================================
// RESUMO DA OPERAÇÃO — OPÇÃO A (HERO METRIC + BARRA RASTREABILIDADE + 3 COLUNAS)
// ============================================================================
function renderizarResumoOperacaoLimpo(dados) {
  const kpiAnchor = document.getElementById('kpiKmIdentificado');
  const panelCard = kpiAnchor ? kpiAnchor.closest('.kpi-panel-card, .card') : null;
  if (!panelCard) return;

  const {
    kmIdentificado,
    kmSemMot,
    pctRastreado,
    mediaNotaElegiveis,
    notaMinima,
    nomeRegra,
    totalMot,
    totalElegiveis,
    distMinimaLabel,
    distMinimaKm,
    qtdPlacasSemMot,
    filialSelecionada,
    porteSelecionado
  } = dados;

  const textoElegiveisMinimo = distMinimaLabel || `≥ ${fmtInt(distMinimaKm || 500)} km`;
  const pctSemLogin = Math.max(0, Math.min(100, 100 - pctRastreado));
  const partesContexto = [];
  if (filialSelecionada) partesContexto.push(formatarFilialCurta(filialSelecionada));
  if (porteSelecionado) partesContexto.push(porteSelecionado);
  const badgeContexto = partesContexto.length > 0
    ? partesContexto.join(' • ')
    : 'Indicadores do Filtro';

  const classeNotaResumo = classeNota(mediaNotaElegiveis, notaMinima);
  const corTextoSemLogin = kmSemMot > 0 ? '#B45309' : '#0F172A';

  panelCard.innerHTML = `
    <div class="section-header" style="margin-bottom:14px;">
      <div>
        <h3 style="margin:0;">Resumo da Operação</h3>
      </div>
      <span class="badge-info">${badgeContexto}</span>
    </div>

    <div class="kpi-hero-block">
      <div class="kpi-hero-top">
        <div>
          <span class="kpi-label">KM com Motorista Identificado</span>
          <strong class="kpi-value" id="kpiKmIdentificado">${fmtNum(kmIdentificado, 1)} km</strong>
        </div>
        <div style="text-align:right;">
          <span style="display:block; font-size:11px; font-weight:600; color:#64748B;">Rastreabilidade</span>
          <strong style="font-size:16px; font-weight:800; color:#15803D;">${fmtNum(pctRastreado, 1)}%</strong>
        </div>
      </div>

      <div class="kpi-rastreabilidade-bar" title="Identificado: ${fmtNum(pctRastreado, 1)}% | Sem login: ${fmtNum(pctSemLogin, 1)}%">
        <div class="bar-identificado" style="width:${pctRastreado.toFixed(1)}%;"></div>
        <div class="bar-sem-login" style="width:${pctSemLogin.toFixed(1)}%;"></div>
      </div>

      <div id="kpiPctIdentificado" style="display:flex; justify-content:space-between; font-size:11.5px; color:#64748B; margin-top:6px;">
        <span>${fmtNum(pctRastreado, 1)}% da rodagem com condutor logado</span>
        <span>${fmtNum(pctSemLogin, 1)}% sem identificação</span>
      </div>
    </div>

    <div class="kpi-secondary-row">
      <div class="kpi-sec-col">
        <span class="kpi-label">Nota Média (Elegíveis)</span>
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
          <strong class="kpi-value-sec" id="kpiNotaMedia">${fmtNum(mediaNotaElegiveis, 1)}</strong>
          <span class="nota-badge ${classeNotaResumo}" style="font-size:10.5px; padding:2px 7px;">
            ${mediaNotaElegiveis >= notaMinima + 15 ? 'Meta' : mediaNotaElegiveis >= notaMinima ? 'Corte' : 'Atenção'}
          </span>
        </div>
        <span class="kpi-foot" id="kpiNomeRegra" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="Régua: ${nomeRegra}">
          Régua: ${nomeRegra}
        </span>
      </div>

      <div class="kpi-sec-col">
        <span class="kpi-label">Motoristas Ativos</span>
        <strong class="kpi-value-sec" id="kpiTotalMot" style="margin-bottom:4px;">${fmtInt(totalMot)}</strong>
        <span class="kpi-foot" id="kpiElegiveis">${fmtInt(totalElegiveis)} elegíveis (${textoElegiveisMinimo})</span>
      </div>

      <div
        class="kpi-sec-col"
        style="${kmSemMot > 0 ? 'cursor:pointer;' : ''}"
        ${kmSemMot > 0 ? 'onclick="document.getElementById(\'cardAuditoriaSemMotorista\')?.scrollIntoView({ behavior: \'smooth\' })" title="Clique para ver o detalhamento por filial na Auditoria Operacional"' : ''}
      >
        <span class="kpi-label">KM Sem Login</span>
        <strong class="kpi-value-sec" id="kpiKmSemMotorista" style="color:${corTextoSemLogin}; margin-bottom:4px;">${fmtNum(kmSemMot, 1)} km</strong>
        <span class="kpi-foot" id="kpiPlacasSemMot">${qtdPlacasSemMot > 0 ? `${qtdPlacasSemMot} placa(s) sem login` : '100% com condutor'}</span>
      </div>
    </div>
  `;
}

function reprocessarRankingEmMemoria() {
  const filial = document.getElementById('filtroFilial')?.value || '';
  const filialCanonicaAlvo = normalizarFilialCanonica(filial);
  const porte = document.getElementById('filtroPorte')?.value || '';
  const placa = document.getElementById('filtroPlaca')?.value || '';
  const ignorarParadoBool = Boolean(document.getElementById('chkIgnorarParado')?.checked);

  const brutoRanking = dadosBrutosRankingCache.brutoRanking || [];
  const veiculosFrota = dadosBrutosRankingCache.veiculosFrota || [];
  const perfisBase = dadosBrutosRankingCache.perfisBase || {
    DISTRIBUICAO: regraAtualRanking,
    TRANSFERENCIA: regraAtualRanking
  };

  regrasPerfisRanking = perfisBase;
  const regraDist = perfisBase.DISTRIBUICAO;
  const regraTransf = perfisBase.TRANSFERENCIA;
  regraAtualRanking = regraDist;

  atualizarTooltipsRegra(perfisBase);

  const registroSemMotorista = brutoRanking.find((m) => Number(m.id_motorista) === 0) || null;
  const identificadosRecalculados = brutoRanking
    .filter((m) => {
      if (Number(m.id_motorista) <= 0) return false;
      if (filialCanonicaAlvo && normalizarFilialCanonica(m.filial_kmm) !== filialCanonicaAlvo) {
        return false;
      }
      return true;
    })
    .map((item) => {
      const perfilChave = identificarPerfilOperacaoMotorista(item, placa, mapaMetaVeiculosRanking);
      const regraPerfil = perfisBase[perfilChave] || regraDist;
      const recalc = recalcularAvaliacaoPorPerfil(
        item.indicadores,
        item.eventos_risco,
        item.km_rodado,
        regraPerfil,
        ignorarParadoBool
      );
      return {
        ...item,
        perfil_operacao: perfilChave,
        perfil_operacao_label: perfilChave === 'TRANSFERENCIA' ? 'Transferência' : 'Distribuição',
        indicadores: recalc.indicadores,
        pontuacao: recalc.pontuacao,
        regra_aplicada: recalc.regra_aplicada
      };
    });

  // Ordena ranking geral unificado: Elegíveis primeiro (maior nota -> maior KM), depois não-elegíveis
  identificadosRecalculados.sort((a, b) => {
    const elegA = a.pontuacao?.elegivel_premiacao ? 1 : 0;
    const elegB = b.pontuacao?.elegivel_premiacao ? 1 : 0;
    if (elegB !== elegA) return elegB - elegA;
    const diffNota = Number(b.pontuacao?.nota_final || 0) - Number(a.pontuacao?.nota_final || 0);
    if (Math.abs(diffNota) > 0.001) return diffNota;
    return Number(b.km_rodado || 0) - Number(a.km_rodado || 0);
  });

  listaMotoristasIdentificados = identificadosRecalculados.map((item, idx) => ({
    ...item,
    posicao: idx + 1
  }));

  atualizarDatalistMotoristas(listaMotoristasIdentificados);
  atualizarContadoresFaixasNota(listaMotoristasIdentificados);

  const veiculosFrotaFiltrados = veiculosFrota.filter((v) => {
    if (placa && String(v.placa || '').toUpperCase() !== placa.toUpperCase() && String(v.placa_kmm || '').toUpperCase() !== placa.toUpperCase()) {
      return false;
    }
    if (filialCanonicaAlvo) {
      if (normalizarFilialCanonica(v.filial_veiculo_kmm) !== filialCanonicaAlvo) return false;
    }
    if (porte) {
      const porteV = String(v.porte_veiculo || '').trim();
      if (porteV.toUpperCase() !== porte.trim().toUpperCase()) return false;
    }
    return true;
  });

  const kmSemMotFrota = veiculosFrotaFiltrados.reduce((acc, v) => acc + Number(v.km_sem_motorista || 0), 0);
  const placasSemMotFrota = veiculosFrotaFiltrados.filter((v) => Number(v.km_sem_motorista || 0) > 0);

  const kmIdentificado = listaMotoristasIdentificados.reduce((acc, m) => acc + Number(m.km_rodado || 0), 0);
  const kmSemMot = veiculosFrota.length > 0
    ? kmSemMotFrota
    : (registroSemMotorista ? Number(registroSemMotorista.km_rodado || 0) : 0);
  const kmTotalAuditado = kmIdentificado + kmSemMot;
  const pctRastreado = kmTotalAuditado > 0 ? (kmIdentificado / kmTotalAuditado) * 100 : 100;

  const elegiveis = listaMotoristasIdentificados.filter((m) => m.pontuacao?.atingiu_km_minimo);
  const mediaNotaElegiveis =
    elegiveis.length > 0
      ? elegiveis.reduce((acc, m) => acc + Number(m.pontuacao.nota_final || 0), 0) / elegiveis.length
      : 0;

  const qtdPlacasSemMot = veiculosFrota.length > 0
    ? placasSemMotFrota.length
    : (registroSemMotorista?.placas_utilizadas?.length || 0);

  const kmMinDist = Number(regraDist?.distancia_minima_km || 500);
  const kmMinTransf = Number(regraTransf?.distancia_minima_km || kmMinDist);
  const distMinimaLabel =
    kmMinDist === kmMinTransf
      ? `≥ ${fmtInt(kmMinDist)} km`
      : `Dist. ≥ ${fmtInt(kmMinDist)} | Transf. ≥ ${fmtInt(kmMinTransf)} km`;

  renderizarResumoOperacaoLimpo({
    kmIdentificado,
    kmSemMot,
    pctRastreado,
    mediaNotaElegiveis,
    notaMinima: Number(regraDist.nota_minima || 50),
    nomeRegra: perfisBase.nome_regra_limpo || '--',
    totalMot: listaMotoristasIdentificados.length,
    totalElegiveis: elegiveis.length,
    distMinimaKm: kmMinDist,
    distMinimaLabel,
    qtdPlacasSemMot,
    filialSelecionada: filialCanonicaAlvo,
    porteSelecionado: porte
  });

  const badgeRegra = document.getElementById('badgeRegraRanking');
  if (badgeRegra) {
    badgeRegra.style.display = 'none';
  }

  renderizarPodio(listaMotoristasIdentificados);
  renderizarTabelaRanking(listaMotoristasIdentificados);
  renderizarBlocoAuditoriaSemMotorista(
    registroSemMotorista,
    kmTotalAuditado,
    veiculosFrotaFiltrados,
    filialCanonicaAlvo
  );
}

async function carregarRanking(forcarAtualizacao = false) {
  const tbody = document.getElementById('tbodyRanking');
  tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Calculando indicadores e notas...</td></tr>';

  try {
    const inicio = document.getElementById('filtroInicio').value;
    const fim = document.getElementById('filtroFim').value;
    const porte = document.getElementById('filtroPorte')?.value || '';
    const placa = document.getElementById('filtroPlaca').value;
    const simularAtual = document.getElementById('filtroModoRegra').value;
    const ignorarParadoBool = document.getElementById('chkIgnorarParado').checked;
    const ignorarParado = ignorarParadoBool ? '1' : '0';

    // Busca o recorte completo do período/placa/porte sem filtrar filial no servidor,
    // permitindo alternar Filial e Isentar Parado instantaneamente em memória
    const [data, frotaResp, regrasGlobais] = await Promise.all([
      apiGet(
        {
          acao: 'ranking',
          inicio,
          fim,
          porte,
          placa,
          simular_atual: simularAtual,
          ignorar_parado: ignorarParado
        },
        true,
        forcarAtualizacao
      ),
      apiGet(
        {
          acao: 'analise_frota',
          inicio,
          fim
        },
        true,
        forcarAtualizacao
      ).catch(() => ({ veiculos: [] })),
      carregarRegrasPorPerfilGlobais(forcarAtualizacao).catch(() => null)
    ]);

    const veiculosFrota = Array.isArray(frotaResp?.veiculos) ? frotaResp.veiculos : [];
    mapaMetaVeiculosRanking = new Map();
    veiculosFrota.forEach((v) => {
      const placaNorm = String(v.placa_kmm || v.placa || '').trim().toUpperCase();
      if (placaNorm) {
        mapaMetaVeiculosRanking.set(placaNorm, v);
      }
      const placaOrig = String(v.placa || '').trim().toUpperCase();
      if (placaOrig && !mapaMetaVeiculosRanking.has(placaOrig)) {
        mapaMetaVeiculosRanking.set(placaOrig, v);
      }
    });

    const brutoRanking = data.ranking || [];
    const perfisBase =
      simularAtual === '1' && regrasGlobais
        ? regrasGlobais
        : extrairRegrasPorPerfil(data.regra_aplicada || {});

    dadosBrutosRankingCache = {
      chaveRecorteServer: obterChaveRecorteServerAtual(),
      brutoRanking,
      veiculosFrota,
      perfisBase
    };

    reprocessarRankingEmMemoria();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">Erro ao carregar ranking: ${err.message}</td></tr>`;
  }
}

function atualizarTooltipsRegra(perfis) {
  const regraDist = perfis?.DISTRIBUICAO || regraAtualRanking;
  const regraTransf = perfis?.TRANSFERENCIA || regraDist;
  const corteNota = Number(regraDist.nota_minima || 50);
  const notaVerde = corteNota + 15;
  const distMinD = fmtInt(regraDist.distancia_minima_km || 500);
  const distMinT = fmtInt(regraTransf.distancia_minima_km || 500);
  const ptsMax = fmtInt(regraDist.pontos_premiacao_max || 1000);

  const tipNota = document.getElementById('tipCardNota');
  if (tipNota) {
    tipNota.innerHTML = `
      <strong>Nota de Condução (0 a 100)</strong>
      <p>Calculada pela régua do perfil do motorista (<b>Distribuição</b> ou <b>Transferência</b>) nos 6 pilares, já descontando infrações de risco.</p>
      <ul class="tip-legend">
        <li><span class="dot-leg green"></span> <b>Verde (≥ ${fmtNum(notaVerde, 1)}):</b> Meta consolidada</li>
        <li><span class="dot-leg amber"></span> <b>Amarelo (${fmtNum(corteNota, 1)} a ${fmtNum(notaVerde - 0.1, 1)}):</b> Zona de corte / Atenção</li>
        <li><span class="dot-leg red"></span> <b>Vermelho (&lt; ${fmtNum(corteNota, 1)}):</b> Abaixo da nota mínima</li>
      </ul>
    `;
  }

  const tipPontos = document.getElementById('tipCardPontos');
  if (tipPontos) {
    tipPontos.innerHTML = `
      <strong>Pontuação de Premiação (até ${ptsMax} pts)</strong>
      <p>Proporcional à nota final: <code>(Nota ÷ 100) × ${ptsMax} pts</code>.</p>
      <p class="tip-note">Exige KM mínimo do perfil (<b>Distribuição: ${distMinD} km</b> | <b>Transferência: ${distMinT} km</b>) e nota ≥ corte.</p>
    `;
  }

  const tipStatus = document.getElementById('tipCardStatus');
  if (tipStatus) {
    tipStatus.innerHTML = `
      <strong>Situação na Rodagem</strong>
      <ul class="tip-legend">
        <li><span class="dot-leg green"></span> <b>Elegível:</b> Bateu KM mínimo do perfil e nota de corte.</li>
        <li><span class="dot-leg red"></span> <b>Abaixo Meta:</b> Bateu KM mínimo, mas ficou com nota abaixo do corte.</li>
        <li><span class="dot-leg gray"></span> <b>&lt; KM Mínimo:</b> Ainda não atingiu o KM mínimo do seu perfil (${distMinD} km Dist. / ${distMinT} km Transf.).</li>
      </ul>
    `;
  }
}

function renderizarConteudoModalMetodologia(regra, perfis = null) {
  const corpo = document.getElementById('modalMetodologiaCorpo');
  if (!corpo) return;

  const pBase = perfis || { DISTRIBUICAO: regra, TRANSFERENCIA: regra };
  const rD = pBase.DISTRIBUICAO || regra;
  const rT = pBase.TRANSFERENCIA || rD;
  const ignorarParadoAtivo = document.getElementById('chkIgnorarParado')?.checked;

  corpo.innerHTML = `
    <div class="meth-grid">
      <div class="meth-card">
        <h4>1. Régua Justa por Perfil Operacional (Ranking Único 0 a 100 pts)</h4>
        <p>Todos os motoristas disputam o <strong>mesmo Ranking Geral</strong> e a mesma premiação, porém cada condutor é avaliado contra a meta técnica do seu equipamento:</p>
        <ul class="meth-list">
          <li><strong>Distribuição (Truck / Toco / 3/4):</strong> KM mínimo de <strong>${fmtInt(rD.distancia_minima_km)} km</strong> • Nota de corte <strong>${fmtNum(rD.nota_minima, 1)}</strong> • Teto <strong>${fmtInt(rD.pontos_premiacao_max)} pts</strong>.</li>
          <li><strong>Transferência (Carreta / Cavalo Mecânico):</strong> KM mínimo de <strong>${fmtInt(rT.distancia_minima_km)} km</strong> • Nota de corte <strong>${fmtNum(rT.nota_minima, 1)}</strong> • Teto <strong>${fmtInt(rT.pontos_premiacao_max)} pts</strong>.</li>
        </ul>
      </div>

      <div class="meth-card">
        <h4>2. Comparativo das Metas e Pesos (6 Pilares • Total = 100 pts)</h4>
        <table class="data-table meth-table">
          <thead>
            <tr>
              <th>Indicador de Condução</th>
              <th class="num">Distribuição (Truck / 3/4)</th>
              <th class="num">Transferência (Carreta)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Faixa Econômica Total</strong> (RPM verde)</td>
              <td class="num">≥ ${fmtNum(rD.meta_faixa_economica_pct, 1)}% (<strong>${fmtNum(rD.peso_faixa_economica, 0)} pts</strong>)</td>
              <td class="num">≥ ${fmtNum(rT.meta_faixa_economica_pct, 1)}% (<strong>${fmtNum(rT.peso_faixa_economica, 0)} pts</strong>)</td>
            </tr>
            <tr>
              <td><strong>Aproveitamento de Embalo</strong> (Inércia)</td>
              <td class="num">≥ ${fmtNum(rD.meta_embalo_pct, 1)}% (<strong>${fmtNum(rD.peso_embalo, 0)} pts</strong>)</td>
              <td class="num">≥ ${fmtNum(rT.meta_embalo_pct, 1)}% (<strong>${fmtNum(rT.peso_embalo, 0)} pts</strong>)</td>
            </tr>
            <tr>
              <td><strong>Faixa Extra Econômica</strong> (1º Terço Verde)</td>
              <td class="num">≥ ${fmtNum(rD.meta_extra_economica_pct, 1)}% (<strong>${fmtNum(rD.peso_extra_economica, 0)} pts</strong>)</td>
              <td class="num">≥ ${fmtNum(rT.meta_extra_economica_pct, 1)}% (<strong>${fmtNum(rT.peso_extra_economica, 0)} pts</strong>)</td>
            </tr>
            <tr>
              <td><strong>Faixa Amarela c/ Aceleração</strong> (Giro alto)</td>
              <td class="num">≤ ${fmtNum(rD.meta_faixa_amarela_com_acel_max_pct, 1)}% (<strong>${fmtNum(rD.peso_faixa_amarela_com_acel, 0)} pts</strong>)</td>
              <td class="num">≤ ${fmtNum(rT.meta_faixa_amarela_com_acel_max_pct, 1)}% (<strong>${fmtNum(rT.peso_faixa_amarela_com_acel, 0)} pts</strong>)</td>
            </tr>
            <tr>
              <td><strong>Faixa Amarela s/ Aceleração</strong> (Freio motor)</td>
              <td class="num">≤ ${fmtNum(rD.meta_faixa_amarela_sem_acel_max_pct, 1)}% (<strong>${fmtNum(rD.peso_faixa_amarela_sem_acel, 0)} pts</strong>)</td>
              <td class="num">≤ ${fmtNum(rT.meta_faixa_amarela_sem_acel_max_pct, 1)}% (<strong>${fmtNum(rT.peso_faixa_amarela_sem_acel, 0)} pts</strong>)</td>
            </tr>
            <tr>
              <td><strong>Veículo Parado e Ligado</strong> ${ignorarParadoAtivo ? '<span class="pill pill-ok">Isento</span>' : ''}</td>
              <td class="num">≤ ${fmtNum(rD.meta_parado_ligado_max_pct, 1)}% (<strong>${fmtNum(rD.peso_parado_ligado, 0)} pts</strong>)</td>
              <td class="num">≤ ${fmtNum(rT.meta_parado_ligado_max_pct, 1)}% (<strong>${fmtNum(rT.peso_parado_ligado, 0)} pts</strong>)</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="meth-card">
        <h4>3. Descontos por Eventos de Risco (Distribuição / Transferência)</h4>
        <ul class="meth-list">
          <li><strong>Excesso de Velocidade:</strong> Tolerância até <strong>${fmtInt(rD.limite_excesso_velocidade)} / ${fmtInt(rT.limite_excesso_velocidade)}</strong> ocorrências (Desconto: <strong>-${fmtNum(rD.desconto_excesso_velocidade, 1)} / -${fmtNum(rT.desconto_excesso_velocidade, 1)} pts</strong>).</li>
          <li><strong>Freada Brusca:</strong> Tolerância até <strong>${fmtInt(rD.limite_freada_brusca)} / ${fmtInt(rT.limite_freada_brusca)}</strong> ocorrências (Desconto: <strong>-${fmtNum(rD.desconto_freada_brusca, 1)} / -${fmtNum(rT.desconto_freada_brusca, 1)} pts</strong>).</li>
          <li><strong>Aceleração Brusca / Força G:</strong> Tolerância até <strong>${fmtInt(rD.limite_aceleracao_brusca)} / ${fmtInt(rT.limite_aceleracao_brusca)}</strong> ocorrências (Desconto: <strong>-${fmtNum(rD.desconto_aceleracao_brusca, 1)} / -${fmtNum(rT.desconto_aceleracao_brusca, 1)} pts</strong>).</li>
        </ul>
      </div>

      <div class="meth-card">
        <h4>4. Blindagem Contra Falhas de Rastreador (Auditoria de KM)</h4>
        <p>Trechos com salto de hodômetro/rede CAN ou velocidade fisicamente impossível (&gt; 110 km/h) são isolados automaticamente do <strong>KM Válido</strong> para não distorcer a elegibilidade, <strong>sem penalizar a nota nem bloquear o pódio do motorista</strong>.</p>
      </div>
    </div>
  `;
}

// ============================================================================
// RAMOS DE LOURO METÁLICOS (LAUREL WREATH) + TROFÉU MONOCROMÁTICO DA COROA
// ============================================================================
function obterSvgRamosLouroMetalico(posicao) {
  const paletas = {
    1: { c1: '#FDE68A', c2: '#D97706', c3: '#92400E', stem: '#B45309' },
    2: { c1: '#F8FAFC', c2: '#94A3B8', c3: '#475569', stem: '#64748B' },
    3: { c1: '#FED7AA', c2: '#C26D2D', c3: '#7C2D12', stem: '#9A3412' }
  };
  const p = paletas[posicao] || paletas[3];
  const gradId = `laurelGradPos${posicao}`;

  return `
    <svg class="podium-laurel-svg" viewBox="0 0 260 150" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.c1}"/>
          <stop offset="50%" stop-color="${p.c2}"/>
          <stop offset="100%" stop-color="${p.c3}"/>
        </linearGradient>
      </defs>

      <!-- Hastes curvas abraçando o volante -->
      <path d="M84 128 C46 110, 34 62, 62 20" stroke="${p.stem}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M176 128 C214 110, 226 62, 198 20" stroke="${p.stem}" stroke-width="2.4" stroke-linecap="round"/>

      <!-- Ramo Esquerdo (folhas pontiagudas duplas) -->
      <g fill="url(#${gradId})" stroke="${p.c3}" stroke-width="0.6">
        <path d="M74 122 C60 120, 50 112, 48 102 C58 105, 68 112, 74 122 Z"/>
        <path d="M61 106 C45 101, 36 90, 37 78 C48 84, 57 94, 61 106 Z"/>
        <path d="M53 87 C36 80, 29 66, 33 53 C43 61, 50 73, 53 87 Z"/>
        <path d="M50 67 C34 57, 30 42, 37 29 C46 39, 50 53, 50 67 Z"/>
        <path d="M54 47 C41 35, 41 21, 50 11 C56 22, 57 35, 54 47 Z"/>
        <path d="M62 29 C54 18, 57 8, 66 3 C68 12, 67 21, 62 29 Z"/>

        <!-- Folhas internas esquerdas -->
        <path d="M78 113 C74 102, 76 91, 84 84 C86 95, 84 105, 78 113 Z"/>
        <path d="M66 95 C63 83, 67 71, 76 65 C77 77, 73 87, 66 95 Z"/>
        <path d="M59 75 C58 62, 64 51, 74 47 C73 58, 67 68, 59 75 Z"/>
        <path d="M57 54 C59 42, 66 33, 76 31 C73 41, 66 49, 57 54 Z"/>
      </g>

      <!-- Ramo Direito (espelhado) -->
      <g fill="url(#${gradId})" stroke="${p.c3}" stroke-width="0.6">
        <path d="M186 122 C200 120, 210 112, 212 102 C202 105, 192 112, 186 122 Z"/>
        <path d="M199 106 C215 101, 224 90, 223 78 C212 84, 203 94, 199 106 Z"/>
        <path d="M207 87 C224 80, 231 66, 227 53 C217 61, 210 73, 207 87 Z"/>
        <path d="M210 67 C226 57, 230 42, 223 29 C214 39, 210 53, 210 67 Z"/>
        <path d="M206 47 C219 35, 219 21, 210 11 C204 22, 203 35, 206 47 Z"/>
        <path d="M198 29 C206 18, 203 8, 194 3 C192 12, 193 21, 198 29 Z"/>

        <!-- Folhas internas direitas -->
        <path d="M182 113 C186 102, 184 91, 176 84 C174 95, 176 105, 182 113 Z"/>
        <path d="M194 95 C197 83, 193 71, 184 65 C183 77, 187 87, 194 95 Z"/>
        <path d="M201 75 C202 62, 196 51, 186 47 C187 58, 193 68, 201 75 Z"/>
        <path d="M203 54 C201 42, 194 33, 184 31 C187 41, 194 49, 203 54 Z"/>
      </g>
    </svg>
  `;
}

function obterSvgTrofeuMedalha(posicao) {
  const configs = {
    1: {
      titulo: '1º Lugar • Volante de Ouro',
      wheelSrc: 'VOLANTE GOLD.png',
      cupLight: '#FDE68A',
      cupDark: '#B45309',
      cupStroke: '#78350F',
      num: '1º'
    },
    2: {
      titulo: '2º Lugar • Volante de Prata',
      wheelSrc: 'VOLANTE PRATA.png',
      cupLight: '#F1F5F9',
      cupDark: '#64748B',
      cupStroke: '#334155',
      num: '2º'
    },
    3: {
      titulo: '3º Lugar • Volante de Bronze',
      wheelSrc: 'VOLANTE BRONZE.png',
      cupLight: '#FED7AA',
      cupDark: '#9A3412',
      cupStroke: '#431407',
      num: '3º'
    }
  };

  const c = configs[posicao] || configs[3];
  const cupGradId = `cupMetalGrad${posicao}`;

  return `
    <div class="podium-emblem-stage pos-${posicao}" title="${c.titulo}">
      ${obterSvgRamosLouroMetalico(posicao)}
      <img src="${encodeURI(c.wheelSrc)}" alt="${c.titulo}" class="podium-wheel-bg" onerror="this.style.display='none'" />
      <div class="podium-trophy-badge pos-${posicao}">
        <svg class="podium-trophy-front" viewBox="0 0 48 48" fill="none">
          <defs>
            <linearGradient id="${cupGradId}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${c.cupLight}"/>
              <stop offset="100%" stop-color="${c.cupDark}"/>
            </linearGradient>
          </defs>
          <path d="M12 8H36V20C36 26.6274 30.6274 32 24 32C17.3726 32 12 26.6274 12 20V8Z" fill="url(#${cupGradId})" stroke="${c.cupStroke}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M12 11.5H6.5C6.5 17.5 9 21 12.5 22" stroke="${c.cupStroke}" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M36 11.5H41.5C41.5 17.5 39 21 35.5 22" stroke="${c.cupStroke}" stroke-width="2.4" stroke-linecap="round"/>
          <rect x="21" y="32" width="6" height="7" fill="${c.cupStroke}"/>
          <path d="M14 39H34L36.5 44H11.5L14 39Z" fill="${c.cupStroke}"/>
        </svg>
      </div>
    </div>
  `;
}

function renderizarPodio(lista) {
  const splitGrid = document.querySelector('.overview-split-grid');
  const container = document.getElementById('podioContainer');
  const grid = document.getElementById('podioGrid');
  const top3 = lista
    .filter((m) => m.pontuacao?.elegivel_premiacao)
    .slice(0, 3);

  if (top3.length === 0) {
    container.style.display = 'none';
    if (splitGrid) splitGrid.classList.add('no-podium');
    return;
  }

  container.style.display = 'flex';
  if (splitGrid) splitGrid.classList.remove('no-podium');

  const ordemOlimpica = [];
  if (top3[1]) ordemOlimpica.push({ motorista: top3[1], pos: 2, label: 'VOLANTE DE PRATA' });
  if (top3[0]) ordemOlimpica.push({ motorista: top3[0], pos: 1, label: 'VOLANTE DE OURO' });
  if (top3[2]) ordemOlimpica.push({ motorista: top3[2], pos: 3, label: 'VOLANTE DE BRONZE' });

  grid.innerHTML = ordemOlimpica
    .map(({ motorista: m, pos, label }) => {
      const metaKmm = formatarMetaMotoristaKmm(m);
      const tagPerfil = m.perfil_operacao_label || m.porte_veiculo_predominante || '';
      const subLinha = [metaKmm, tagPerfil].filter(Boolean).join(' • ');
      const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');
      return `
        <article class="podium-card podium-step-${pos}" onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
          <div class="podium-top-crown">
            ${obterSvgTrofeuMedalha(pos)}
          </div>

          <div class="podium-ribbon-wrap ribbon-pos-${pos}">
            <span class="ribbon-wing left"></span>
            <div class="podium-ribbon ribbon-tag-${pos}">
              <span>${label}</span>
            </div>
            <span class="ribbon-wing right"></span>
          </div>

          <div class="podium-body-panel">
            <div class="podium-nota-wrap">
              <span class="podium-nota-label">NOTA FINAL</span>
              <span class="podium-nota">${fmtNum(m.pontuacao.nota_final, 1)}</span>
            </div>

            <div class="podium-name">${m.nome_motorista}</div>
            ${subLinha ? `<div class="podium-sub-kmm">${subLinha}</div>` : ''}

            <div class="podium-stats-pills">
              <span><strong>${fmtNum(m.km_rodado, 0)}</strong> km</span>
              <span>Fx. Econ: <strong>${fmtNum(m.indicadores.faixa_economica_pct, 1)}%</strong></span>
              <span><strong>${fmtInt(m.pontuacao.pontos_premiacao)}</strong> pts</span>
            </div>
          </div>

          <div class="podium-pedestal pedestal-${pos}">
            <div class="pedestal-top-deck"></div>
            <div class="pedestal-front-face">
              <span>${pos}º</span>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderizarTabelaRanking(lista) {
  const tbody = document.getElementById('tbodyRanking');
  const termo = (document.getElementById('buscaMotoristaTabela').value || '').trim().toLowerCase();

  let filtrada = lista;
  if (filtroFaixaNotaAtivo && filtroFaixaNotaAtivo !== 'TODOS') {
    filtrada = filtrada.filter((m) => classificarFaixaNota(m.pontuacao?.nota_final) === filtroFaixaNotaAtivo);
  }
  if (termo) {
    filtrada = filtrada.filter(
      (m) =>
        m.nome_motorista.toLowerCase().includes(termo) ||
        String(m.matricula_kmm || '').toLowerCase().includes(termo) ||
        String(m.filial_kmm || '').toLowerCase().includes(termo) ||
        String(m.porte_veiculo_predominante || '').toLowerCase().includes(termo) ||
        String(m.perfil_operacao_label || '').toLowerCase().includes(termo)
    );
  }

  if (filtrada.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Nenhum motorista encontrado para este filtro.</td></tr>';
    return;
  }

  tbody.classList.add('clickable');
  tbody.innerHTML = filtrada
    .map((m) => {
      const ind = m.indicadores;
      const ev = m.eventos_risco;
      const pt = m.pontuacao;
      const regMot = m.regra_aplicada || regraAtualRanking;
      const notaMinimaMot = Number(regMot.nota_minima || 50);

      const metaFxEcon = Number(ind.meta_faixa_economica_pct ?? regMot.meta_faixa_economica_pct ?? 70);
      const metaExtraEcon = Number(ind.meta_extra_economica_pct ?? regMot.meta_extra_economica_pct ?? 40);
      const metaEmbalo = Number(ind.meta_embalo_pct ?? regMot.meta_embalo_pct ?? 35);
      const metaAmarelaTotal =
        Number(ind.meta_faixa_amarela_com_acel_max_pct ?? regMot.meta_faixa_amarela_com_acel_max_pct ?? 1) +
        Number(ind.meta_faixa_amarela_sem_acel_max_pct ?? regMot.meta_faixa_amarela_sem_acel_max_pct ?? 3);
      const metaParado = Number(ind.meta_parado_ligado_max_pct ?? regMot.meta_parado_ligado_max_pct ?? 10);

      const totalInf = (ev.excesso_velocidade || 0) + (ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0);
      const metaKmm = formatarMetaMotoristaKmm(m);
      const isTransf = m.perfil_operacao === 'TRANSFERENCIA';
      const badgePerfilHtml = `<span class="perfil-op-pill ${isTransf ? 'transf' : ''}">${isTransf ? 'Transferência' : 'Distribuição'}</span>`;
      const subLinha = [metaKmm, m.porte_veiculo_predominante].filter(Boolean).join(' • ');
      const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');

      let statusHtml = `<span class="pill pill-neutral" title="Mínimo exigido no perfil: ${fmtInt(regMot.distancia_minima_km)} km">&lt; KM Mínimo</span>`;
      if (pt.atingiu_km_minimo) {
        statusHtml = pt.elegivel_premiacao
          ? '<span class="pill pill-ok">Elegível</span>'
          : '<span class="pill pill-danger">Abaixo Meta</span>';
      }

      const placasBugadas = (m.placas_km_anormal || []).join(', ');
      const kmErrado = Number(m.km_anormal_descartado || 0);
      const detalheCausa =
        m.tipo_anomalia_km === 'VELOCIDADE_IMPOSSIVEL'
          ? `velocidade impossível (pico de ${fmtNum(m.vel_max_trecho_kmh, 0)} km/h)`
          : 'salto de hodômetro / rede CAN';

      const tooltipKm = m.km_anormal
        ? `${fmtNum(kmErrado, 1)} km isolados por ${detalheCausa} (Placa: ${placasBugadas || '--'}). Nota não penalizada.`
        : '';

      const pontoAnormalHtml = m.km_anormal
        ? `<span class="km-anormal-dot" title="${tooltipKm}"></span>`
        : '';

      const tooltipAmarela = `Faixa Amarela Total: ${fmtNum(ind.faixa_amarela_pct, 1)}% (c/ Aceleração: ${fmtNum(ind.faixa_amarela_com_acel_pct ?? 0, 1)}% | s/ Aceleração - Freio Motor: ${fmtNum(ind.faixa_amarela_sem_acel_pct ?? 0, 1)}%) • Limite perfil ≤ ${fmtNum(metaAmarelaTotal, 1)}%`;

      return `
        <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
          <td><strong>#${m.posicao}</strong></td>
          <td>
            <div class="driver-name-row">
              <strong>${m.nome_motorista}</strong>
              ${badgePerfilHtml}
              ${pontoAnormalHtml}
            </div>
            ${subLinha ? `<div class="driver-sub-meta">${subLinha}</div>` : ''}
          </td>
          <td class="num">${formatarKmEstilizado(m.km_rodado)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.faixa_economica_pct, metaFxEcon, 'maior', `Meta perfil ≥ ${metaFxEcon}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.extra_economica_pct, metaExtraEcon, 'maior', `Meta perfil ≥ ${metaExtraEcon}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.embalo_pct, metaEmbalo, 'maior', `Meta perfil ≥ ${metaEmbalo}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.faixa_amarela_pct, metaAmarelaTotal, 'menor', tooltipAmarela)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.parado_ligado_pct, metaParado, 'menor', `Limite perfil ≤ ${metaParado}%`)}</td>
          <td class="col-center">${totalInf > 0 ? `<strong>${totalInf}</strong>` : '0'}</td>
          <td class="col-center"><span class="nota-badge ${classeNota(pt.nota_final, notaMinimaMot)}">${fmtNum(pt.nota_final, 1)}</span></td>
          <td class="col-center"><strong>${fmtInt(pt.pontos_premiacao)}</strong></td>
          <td class="col-center">${statusHtml}</td>
        </tr>
      `;
    })
    .join('');
}

// ============================================================================
// AUDITORIA OPERACIONAL & COBRANÇA DE KM SEM LOGIN POR FILIAL DE ALOCAÇÃO
// ============================================================================
function renderizarBlocoAuditoriaSemMotorista(semMot, kmTotalAuditado, veiculosFrota = [], filialFiltro = '') {
  const card = document.getElementById('cardAuditoriaSemMotorista');
  const boxPlacasCriticas = document.getElementById('auditPlacasCriticasBox');

  const mapaFiliaisSemLogin = new Map();
  let kmSemLoginTotal = 0;
  let qtdPlacasSemLoginTotal = 0;

  veiculosFrota.forEach((v) => {
    const kmSem = Number(v.km_sem_motorista || 0);
    if (kmSem <= 0) return;

    const placaExib = String(v.placa_kmm || v.placa || 'SEM-PLACA').trim().toUpperCase();
    const filialBruta = String(v.filial_veiculo_kmm || '').trim();
    const filialNome = filialBruta ? formatarFilialCurta(filialBruta) : 'Sem Filial Frota KMM';
    const modeloResumo = [v.marca_kmm, v.modelo_kmm].filter(Boolean).join(' ') || 'Não vinculado KMM';

    kmSemLoginTotal += kmSem;
    qtdPlacasSemLoginTotal += 1;

    if (!mapaFiliaisSemLogin.has(filialNome)) {
      mapaFiliaisSemLogin.set(filialNome, {
        filial: filialNome,
        km_sem_motorista: 0,
        placas: []
      });
    }

    const itemFilial = mapaFiliaisSemLogin.get(filialNome);
    itemFilial.km_sem_motorista += kmSem;
    itemFilial.placas.push({
      placa: placaExib,
      km_sem_motorista: kmSem,
      modelo: modeloResumo
    });
  });

  if (veiculosFrota.length === 0 && semMot && Number(semMot.km_rodado || 0) > 0 && !filialFiltro) {
    kmSemLoginTotal = Number(semMot.km_rodado || 0);
    qtdPlacasSemLoginTotal = (semMot.placas_utilizadas || []).length;
  }

  const rankingFiliaisSemLogin = Array.from(mapaFiliaisSemLogin.values())
    .map((f) => ({
      ...f,
      placas: f.placas.sort((a, b) => b.km_sem_motorista - a.km_sem_motorista)
    }))
    .sort((a, b) => b.km_sem_motorista - a.km_sem_motorista);

  const mapaAuditoriaPlacas = new Map();
  let kmAnormalTotal = 0;

  const obterOuCriarRegistroPlaca = (placa) => {
    const pNorm = String(placa || '').trim().toUpperCase();
    if (!mapaAuditoriaPlacas.has(pNorm)) {
      const metaV = mapaMetaVeiculosRanking.get(pNorm) || {};
      const filialAloc = metaV.filial_veiculo_kmm
        ? formatarFilialCurta(metaV.filial_veiculo_kmm)
        : 'Sem Filial Frota';
      const marcaModelo = [metaV.marca_kmm, metaV.modelo_kmm].filter(Boolean).join(' ') || 'Nao vinculado KMM';

      mapaAuditoriaPlacas.set(pNorm, {
        placa: pNorm,
        filialAlocacao: filialAloc,
        marcaModelo,
        kmSemMotorista: Number(metaV.km_sem_motorista || 0),
        sensorAnormal: false,
        semLogin: false,
        detalheSensor: '',
        motoristasVinculados: new Set()
      });
    }
    return mapaAuditoriaPlacas.get(pNorm);
  };

  listaMotoristasIdentificados.forEach((m) => {
    if (m.km_anormal) {
      kmAnormalTotal += Number(m.km_anormal_descartado || 0);
      const causa =
        m.tipo_anomalia_km === 'VELOCIDADE_IMPOSSIVEL'
          ? `Velocidade impossível (pico ${fmtNum(m.vel_max_trecho_kmh, 0)} km/h)`
          : 'Salto de hodômetro / rede CAN';
      (m.placas_km_anormal || []).forEach((placa) => {
        const atual = obterOuCriarRegistroPlaca(placa);
        atual.sensorAnormal = true;
        atual.detalheSensor = causa;
        atual.motoristasVinculados.add(`${m.nome_motorista}${m.matricula_kmm ? ` (Mat. ${m.matricula_kmm})` : ''}`);
      });
    }
  });

  if (semMot?.km_anormal && !filialFiltro) {
    kmAnormalTotal += Number(semMot.km_anormal_descartado || 0);
    (semMot.placas_km_anormal || []).forEach((placa) => {
      const atual = obterOuCriarRegistroPlaca(placa);
      atual.sensorAnormal = true;
      atual.detalheSensor = atual.detalheSensor || 'Salto de hodômetro / rede CAN';
    });
  }

  veiculosFrota.forEach((v) => {
    const kmSem = Number(v.km_sem_motorista || 0);
    if (kmSem > 0) {
      const placaExib = String(v.placa_kmm || v.placa || '').trim().toUpperCase();
      if (placaExib) {
        const atual = obterOuCriarRegistroPlaca(placaExib);
        atual.semLogin = true;
        atual.kmSemMotorista = kmSem;
      }
    }
  });

  if (veiculosFrota.length === 0 && !filialFiltro) {
    (semMot?.placas_utilizadas || []).forEach((placa) => {
      const atual = obterOuCriarRegistroPlaca(placa);
      atual.semLogin = true;
    });
  }

  registrosAuditoriaExportacao = Array.from(mapaAuditoriaPlacas.values()).sort((a, b) => {
    if (a.sensorAnormal !== b.sensorAnormal) return a.sensorAnormal ? -1 : 1;
    if (b.kmSemMotorista !== a.kmSemMotorista) return b.kmSemMotorista - a.kmSemMotorista;
    return a.placa.localeCompare(b.placa);
  });

  const placasAnormaisLista = registrosAuditoriaExportacao
    .filter((item) => item.sensorAnormal)
    .map((item) => item.placa);

  const temSemMot = kmSemLoginTotal > 0;

  if (!temSemMot && placasAnormaisLista.length === 0) {
    card.style.display = 'none';
    return;
  }

  card.style.display = 'block';
  const ev = (!filialFiltro && semMot?.eventos_risco) ? semMot.eventos_risco : {};
  const pctPerdido = kmTotalAuditado > 0 && temSemMot ? (kmSemLoginTotal / kmTotalAuditado) * 100 : 0;

  document.getElementById('badgeTotalSemMot').textContent =
    `${fmtNum(pctPerdido, 1)}% sem login • ${placasAnormaisLista.length} sensor(es) anômalo(s)`;

  document.getElementById('auditSemMotResumo').innerHTML = `
    <div class="audit-stat">
      <span>KM Rodado Sem Condutor</span>
      <strong>${fmtNum(kmSemLoginTotal, 1)} km</strong>
    </div>
    <div class="audit-stat">
      <span>Veículos Sem Login</span>
      <strong>${fmtInt(qtdPlacasSemLoginTotal)} placa(s)</strong>
    </div>
    <div class="audit-stat">
      <span>KM Isolado (Falha CAN / Sensor)</span>
      <strong style="color: var(--danger);">${fmtNum(kmAnormalTotal, 1)} km</strong>
    </div>
    <div class="audit-stat">
      <span>Rastreadores p/ Calibração</span>
      <strong style="color: var(--danger);">${placasAnormaisLista.length} placa(s)</strong>
    </div>
    <div class="audit-stat">
      <span>Excessos Vel. (Sem Login)</span>
      <strong>${filialFiltro ? '--' : fmtInt(ev.excesso_velocidade || 0)}</strong>
    </div>
    <div class="audit-stat">
      <span>Freadas / Acel. (Sem Login)</span>
      <strong>${filialFiltro ? '--' : fmtInt((ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0))}</strong>
    </div>
  `;

  let boxFiliaisSemLogin = document.getElementById('auditFiliaisSemLoginBox');
  if (!boxFiliaisSemLogin) {
    boxFiliaisSemLogin = document.createElement('div');
    boxFiliaisSemLogin.id = 'auditFiliaisSemLoginBox';
    card.appendChild(boxFiliaisSemLogin);
  }

  if (rankingFiliaisSemLogin.length > 0) {
    boxFiliaisSemLogin.style.display = 'block';
    boxFiliaisSemLogin.innerHTML = `
      <div style="margin-top:16px; padding-top:14px; border-top:1px solid #E2E8F0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div>
            <strong style="font-size:13px; color:#0F172A;">Cobrança de KM Sem Motorista Logado por Filial de Alocação do Veículo (KMM)</strong>
            <div style="font-size:11.5px; color:#64748B;">Responsabilidade operacional atribuída à unidade onde o veículo está alocado no cadastro de frota</div>
          </div>
          <span class="badge-info">${rankingFiliaisSemLogin.length} unidade(s) com ocorrência</span>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Filial de Alocação (Frota KMM)</th>
                <th class="num">KM Sem Login</th>
                <th class="num">% do Sem Login</th>
                <th class="num">Veículos</th>
                <th>Principais Placas Sem Identificação (Clique p/ Raio-X)</th>
              </tr>
            </thead>
            <tbody>
              ${rankingFiliaisSemLogin
                .map((f) => {
                  const pctDaPerda = kmSemLoginTotal > 0 ? (f.km_sem_motorista / kmSemLoginTotal) * 100 : 0;
                  const topPlacasHtml = f.placas
                    .slice(0, 6)
                    .map(
                      (p) =>
                        `<button type="button" class="plate-chip" style="margin:2px 4px 2px 0;" title="${p.modelo} • ${fmtNum(p.km_sem_motorista, 1)} km sem login" onclick="abrirRaioXDoRanking(0, '${p.placa.replace(/'/g, '')}', null, '')">${p.placa} <span style="opacity:0.75;">(${fmtNum(p.km_sem_motorista, 0)} km)</span></button>`
                    )
                    .join('');
                  const excedente = f.placas.length > 6
                    ? `<span style="font-size:11px; color:#64748B; font-weight:600;">+${f.placas.length - 6} no CSV</span>`
                    : '';

                  return `
                    <tr>
                      <td><strong>${f.filial}</strong></td>
                      <td class="num"><strong style="color:#B45309;">${fmtNum(f.km_sem_motorista, 1)} km</strong></td>
                      <td class="num">${fmtNum(pctDaPerda, 1)}%</td>
                      <td class="num">${fmtInt(f.placas.length)}</td>
                      <td>${topPlacasHtml} ${excedente}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else {
    boxFiliaisSemLogin.style.display = 'none';
  }

  if (placasAnormaisLista.length > 0 && boxPlacasCriticas) {
    boxPlacasCriticas.style.display = 'block';
    document.getElementById('listaPlacasSemMotorista').innerHTML = placasAnormaisLista
      .map(
        (placa) =>
          `<button type="button" class="plate-chip danger" title="Falha estrutural de odômetro/CAN (≥ 5 km) — clique para auditar" onclick="abrirRaioXDoRanking(0, '${placa}', null, '')">${placa}</button>`
      )
      .join('');
  } else if (boxPlacasCriticas) {
    boxPlacasCriticas.style.display = 'none';
  }
}

function exportarAuditoriaCsv() {
  if (!registrosAuditoriaExportacao || registrosAuditoriaExportacao.length === 0) {
    mostrarToast('Nenhuma pendência de auditoria para exportar no período.');
    return;
  }

  const inicio = document.getElementById('filtroInicio')?.value || '';
  const fim = document.getElementById('filtroFim')?.value || '';

  const cabecalho = [
    'Periodo_Inicio',
    'Periodo_Fim',
    'Placa',
    'Filial_Alocacao_Veiculo',
    'Marca_Modelo',
    'KM_Sem_Motorista',
    'Motivo_Pendencia',
    'Destinatario_Acao',
    'Detalhe_Tecnico',
    'Motoristas_Identificados_Na_Placa'
  ];

  const linhas = registrosAuditoriaExportacao.map((item) => {
    let motivo = '';
    let destinatario = '';
    let detalhe = '';

    if (item.sensorAnormal && item.semLogin) {
      motivo = 'KM Incorreto (Sensor CAN) + Sem Motorista Logado';
      destinatario = 'Sascar (Calibracao) / Operacao Filial (Login Teclado)';
      detalhe = item.detalheSensor || 'Falha de leitura CAN e trechos sem identificacao de condutor';
    } else if (item.sensorAnormal) {
      motivo = 'KM Incorreto (Falha Sensor / Rede CAN)';
      destinatario = 'Sascar / Manutencao de Rastreador';
      detalhe = item.detalheSensor || 'Salto de hodometro >= 5 km isolado na auditoria';
    } else {
      motivo = 'Operacao Sem Motorista Logado';
      destinatario = `Operacao ${item.filialAlocacao} (Orientar Login Teclado)`;
      detalhe = `Rodagem de ${fmtNum(item.kmSemMotorista, 1)} km registrada com id_motorista = 0 no periodo`;
    }

    const motoristasStr = Array.from(item.motoristasVinculados || []).join(' | ') || 'Nao identificado';

    return [
      inicio,
      fim,
      item.placa,
      item.filialAlocacao,
      item.marcaModelo,
      fmtNum(item.kmSemMotorista, 1),
      motivo,
      destinatario,
      detalhe,
      motoristasStr
    ]
      .map((campo) => `"${String(campo || '').replace(/"/g, '""')}"`)
      .join(';');
  });

  const conteudoCsv = '\uFEFF' + [cabecalho.join(';'), ...linhas].join('\r\n');
  const blob = new Blob([conteudoCsv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `auditoria_telemetria_${inicio}_a_${fim}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  mostrarToast(`Auditoria exportada com ${registrosAuditoriaExportacao.length} placa(s).`);
}
