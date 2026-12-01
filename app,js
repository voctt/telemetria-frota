const API_BASE = 'https://api-telemetria-sascar.klapowsko.workers.dev';

let listaRankingAtual = [];
let regraAtualAtiva = null;

// ============================================================================
// UTILITÁRIOS DE FORMATAÇÃO E UI
// ============================================================================

function fmtNum(valor, casas = 1) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas
  });
}

function fmtInt(valor) {
  return Math.round(Number(valor || 0)).toLocaleString('pt-BR');
}

function mostrarToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3600);
}

function obterDatasMesAtual() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return {
    inicio: `${ano}-${mes}-01`,
    fim: `${ano}-${mes}-${dia}`,
    competencia: `${ano}-${mes}`
  };
}

function classeNota(nota) {
  const n = Number(nota || 0);
  if (n >= 70) return 'nota-alta';
  if (n >= 50) return 'nota-media';
  return 'nota-baixa';
}

async function apiGet(paramsObj) {
  const url = new URL(API_BASE);
  Object.entries(paramsObj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });
  const resp = await fetch(url.toString());
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }
  return json;
}

async function apiPost(acao, payload) {
  const url = `${API_BASE}/?acao=${encodeURIComponent(acao)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }
  return json;
}

// ============================================================================
// NAVEGAÇÃO POR ABAS
// ============================================================================

function ativarAba(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === tabId);
  });
}

function configurarAbas() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      ativarAba(target);
      if (target === 'tab-fechamento') carregarListaFechamentos();
      if (target === 'tab-parametros') carregarRegras();
    });
  });
}

// ============================================================================
// INICIALIZAÇÃO DE STATUS E FILTROS BASE
// ============================================================================

async function carregarStatusECadastros() {
  try {
    const [statusData, baseData] = await Promise.all([
      apiGet({ acao: 'status' }),
      apiGet({ acao: 'filtros_base' })
    ]);

    const deltasTot = statusData?.resumo_armazenamento?.deltas_armazenados?.total || 0;
    const veicTot = statusData?.resumo_armazenamento?.veiculos_frota_telemetria || 0;
    document.getElementById('statusTexto').textContent =
      `D1 Online • ${veicTot} veículos • ${fmtInt(deltasTot)} trechos`;

    // Preenche selects de placas
    const selPlacaRanking = document.getElementById('filtroPlaca');
    const selPlacaRaiox = document.getElementById('raioxPlaca');
    (baseData.veiculos || []).forEach((v) => {
      const label = v.descricao_equipamento ? `${v.placa} — ${v.descricao_equipamento}` : v.placa;
      selPlacaRanking.add(new Option(label, v.placa));
      selPlacaRaiox.add(new Option(label, v.placa));
    });

    // Preenche select de motoristas no Raio-X
    const selMotRaiox = document.getElementById('raioxMotorista');
    (baseData.motoristas || []).forEach((m) => {
      selMotRaiox.add(new Option(m.nome, m.id_motorista));
    });
  } catch (err) {
    document.getElementById('statusTexto').textContent = 'Falha ao conectar API';
    mostrarToast(`Erro de conexão: ${err.message}`);
  }
}

// ============================================================================
// ABA 1: RANKING & COMPETIÇÃO
// ============================================================================

async function carregarRanking() {
  const tbody = document.getElementById('tbodyRanking');
  tbody.innerHTML = '<tr><td colspan="14" class="empty-cell">Calculando indicadores e notas...</td></tr>';

  try {
    const inicio = document.getElementById('filtroInicio').value;
    const fim = document.getElementById('filtroFim').value;
    const placa = document.getElementById('filtroPlaca').value;
    const simularAtual = document.getElementById('filtroModoRegra').value;
    const ignorarParado = document.getElementById('chkIgnorarParado').checked ? '1' : '0';

    const data = await apiGet({
      acao: 'ranking',
      inicio,
      fim,
      placa,
      simular_atual: simularAtual,
      ignorar_parado: ignorarParado
    });

    listaRankingAtual = data.ranking || [];
    const resumo = data.resumo_frota || {};
    const regra = data.regra_aplicada || {};

    // Atualiza KPIs
    document.getElementById('kpiTotalMot').textContent = fmtInt(resumo.total_motoristas_avaliados);
    document.getElementById('kpiElegiveis').textContent =
      `${fmtInt(resumo.motoristas_acima_km_minimo)} elegíveis (≥ ${fmtInt(regra.distancia_minima_km)} km)`;
    document.getElementById('kpiKmTotal').textContent = `${fmtNum(resumo.km_total, 1)} km`;
    document.getElementById('kpiLitrosTotal').textContent = `${fmtNum(resumo.litros_total, 1)} litros consumidos`;
    document.getElementById('kpiMediaGeral').textContent = `${fmtNum(resumo.media_geral_km_l, 2)} km/l`;
    document.getElementById('kpiNotaMedia').textContent = fmtNum(resumo.nota_media_frota, 1);
    document.getElementById('kpiNomeRegra').textContent = `Régua: ${regra.nome_regra || '--'}`;
    document.getElementById('badgeRegraRanking').textContent =
      `${regra.nome_regra} • Corte: ${regra.distancia_minima_km} km / Nota ≥ ${regra.nota_minima}`;

    renderizarPodio(listaRankingAtual);
    renderizarTabelaRanking(listaRankingAtual);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="14" class="empty-cell">Erro ao carregar ranking: ${err.message}</td></tr>`;
  }
}

function renderizarPodio(lista) {
  const container = document.getElementById('podioContainer');
  const grid = document.getElementById('podioGrid');
  const top3 = lista
    .filter((m) => m.id_motorista > 0 && m.pontuacao?.elegivel_premiacao)
    .slice(0, 3);

  if (top3.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';
  const titulos = ['1º Lugar • Destaque Frota', '2º Lugar • Vice-Líder', '3º Lugar • Pódio'];

  grid.innerHTML = top3
    .map(
      (m, i) => `
      <div class="podium-card rank-${i + 1}" onclick="abrirRaioXDoRanking(${m.id_motorista}, '${(m.placas_utilizadas || [])[0] || ''}')">
        <div class="podium-top">
          <span class="podium-medal">${titulos[i]}</span>
          <span class="podium-nota">${fmtNum(m.pontuacao.nota_final, 1)}</span>
        </div>
        <div class="podium-name">${m.nome_motorista}</div>
        <div class="podium-meta">
          Placa(s): <strong>${(m.placas_utilizadas || []).join(', ') || '--'}</strong> &bull;
          ${fmtNum(m.km_rodado, 0)} km &bull;
          ${fmtNum(m.media_km_l, 2)} km/l &bull;
          <strong>${fmtInt(m.pontuacao.pontos_premiacao)} pts</strong>
        </div>
      </div>
    `
    )
    .join('');
}

function renderizarTabelaRanking(lista) {
  const tbody = document.getElementById('tbodyRanking');
  const termo = (document.getElementById('buscaMotoristaTabela').value || '').trim().toLowerCase();

  const filtrada = termo
    ? lista.filter(
        (m) =>
          m.nome_motorista.toLowerCase().includes(termo) ||
          (m.placas_utilizadas || []).join(' ').toLowerCase().includes(termo)
      )
    : lista;

  if (filtrada.length === 0) {
    tbody.innerHTML = '<tr><td colspan="14" class="empty-cell">Nenhum motorista encontrado para este filtro.</td></tr>';
    return;
  }

  tbody.classList.add('clickable');
  tbody.innerHTML = filtrada
    .map((m) => {
      const ind = m.indicadores;
      const ev = m.eventos_risco;
      const pt = m.pontuacao;
      const totalInf = (ev.excesso_velocidade || 0) + (ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0);

      let statusHtml = '<span class="pill pill-neutral">&lt; KM Mínimo</span>';
      if (pt.atingiu_km_minimo) {
        statusHtml = pt.elegivel_premiacao
          ? '<span class="pill pill-ok">Elegível</span>'
          : '<span class="pill pill-warn">Abaixo Meta</span>';
      }

      const placasTexto = (m.placas_utilizadas || []).slice(0, 3).join(', ') +
        ((m.placas_utilizadas || []).length > 3 ? ` +${m.placas_utilizadas.length - 3}` : '');

      return `
        <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '${(m.placas_utilizadas || [])[0] || ''}')">
          <td><strong>#${m.posicao}</strong></td>
          <td><strong>${m.nome_motorista}</strong></td>
          <td>${placasTexto || '--'}</td>
          <td class="num">${fmtNum(m.km_rodado, 1)}</td>
          <td class="num">${fmtNum(m.media_km_l, 2)}</td>
          <td class="num">${fmtNum(ind.faixa_economica_pct, 1)}%</td>
          <td class="num">${fmtNum(ind.extra_economica_pct, 1)}%</td>
          <td class="num">${fmtNum(ind.embalo_pct, 1)}%</td>
          <td class="num">${fmtNum(ind.faixa_amarela_pct, 1)}%</td>
          <td class="num">${fmtNum(ind.parado_ligado_pct, 1)}%</td>
          <td class="num">${totalInf > 0 ? `<strong>${totalInf}</strong>` : '0'}</td>
          <td class="num"><span class="nota-badge ${classeNota(pt.nota_final)}">${fmtNum(pt.nota_final, 1)}</span></td>
          <td class="num"><strong>${fmtInt(pt.pontos_premiacao)}</strong></td>
          <td>${statusHtml}</td>
        </tr>
      `;
    })
    .join('');
}

// ============================================================================
// ABA 2: RAIO-X INDIVIDUAL & PDF
// ============================================================================

window.abrirRaioXDoRanking = function (idMotorista, placaFallback) {
  ativarAba('tab-raiox');
  document.getElementById('raioxInicio').value = document.getElementById('filtroInicio').value;
  document.getElementById('raioxFim').value = document.getElementById('filtroFim').value;
  document.getElementById('raioxIgnorarParado').checked = document.getElementById('chkIgnorarParado').checked;

  const selMot = document.getElementById('raioxMotorista');
  const selPlaca = document.getElementById('raioxPlaca');

  if (idMotorista && Number(idMotorista) > 0) {
    selMot.value = String(idMotorista);
    selPlaca.value = '';
  } else {
    selMot.value = '';
    selPlaca.value = placaFallback || '';
  }

  consultarRaioX();
};

async function consultarRaioX() {
  const idMotorista = document.getElementById('raioxMotorista').value;
  const placa = document.getElementById('raioxPlaca').value;
  const inicio = document.getElementById('raioxInicio').value;
  const fim = document.getElementById('raioxFim').value;
  const ignorarParado = document.getElementById('raioxIgnorarParado').checked ? '1' : '0';

  if (!idMotorista && !placa) {
    mostrarToast('Selecione um motorista ou uma placa para gerar o Raio-X.');
    return;
  }

  try {
    const data = await apiGet({
      acao: 'raio_x',
      idMotorista: idMotorista || undefined,
      placa: placa || undefined,
      inicio,
      fim,
      ignorar_parado: ignorarParado
    });

    if (!data.encontrado) {
      document.getElementById('raioxConteudo').style.display = 'none';
      document.getElementById('raioxVazio').style.display = 'block';
      document.getElementById('btnImprimirPdf').disabled = true;
      mostrarToast(data.mensagem || 'Sem registros neste período.');
      return;
    }

    renderizarRaioX(data);
  } catch (err) {
    mostrarToast(`Erro ao gerar Raio-X: ${err.message}`);
  }
}

function renderizarRaioX(data) {
  document.getElementById('raioxVazio').style.display = 'none';
  document.getElementById('raioxConteudo').style.display = 'block';
  document.getElementById('btnImprimirPdf').disabled = false;

  const mot = data.motorista;
  const av = data.avaliacao;
  const ind = av.indicadores;
  const pt = av.pontuacao;
  const ev = av.eventos_risco;
  const regra = data.regra_aplicada;

  document.getElementById('rxNomeMotorista').textContent = mot.nome_motorista;
  document.getElementById('rxAssinaturaNome').textContent = mot.nome_motorista;
  document.getElementById('rxMetaMotorista').textContent =
    `Período: ${data.periodo.inicio.slice(0, 10)} a ${data.periodo.fim.slice(0, 10)} • ` +
    `Veículo(s): ${(mot.placas_utilizadas || []).join(', ') || '--'} • ` +
    `Régua: ${regra.nome_regra}`;

  document.getElementById('rxNotaFinal').textContent = fmtNum(pt.nota_final, 1);
  document.getElementById('rxPontosPremio').textContent = `${fmtInt(pt.pontos_premiacao)} pts`;

  document.getElementById('rxKm').textContent = `${fmtNum(av.km_rodado, 1)} km`;
  document.getElementById('rxLitros').textContent = `${fmtNum(av.litros_consumidos, 1)} L`;
  document.getElementById('rxMedia').textContent = `${fmtNum(av.media_km_l, 2)} km/l`;
  document.getElementById('rxNotaBase').textContent = `${fmtNum(pt.nota_base, 1)} pts`;
  document.getElementById('rxDescontos').textContent =
    pt.descontos_aplicados > 0 ? `-${fmtNum(pt.descontos_aplicados, 1)} pts` : '0 pts';

  // Barras dos 5 indicadores
  const itensBarra = [
    {
      titulo: 'Faixa Econômica Total',
      real: ind.faixa_economica_pct,
      meta: ind.meta_faixa_economica_pct,
      tipo: 'maior',
      pts: `${fmtNum(pt.pts_faixa_economica, 1)} / ${regra.peso_faixa_economica} pts`
    },
    {
      titulo: 'Faixa Extra Econômica (1º Terço)',
      real: ind.extra_economica_pct,
      meta: ind.meta_extra_economica_pct,
      tipo: 'maior',
      pts: `${fmtNum(pt.pts_extra_economica, 1)} / ${regra.peso_extra_economica} pts`
    },
    {
      titulo: 'Aproveitamento de Embalo',
      real: ind.embalo_pct,
      meta: ind.meta_embalo_pct,
      tipo: 'maior',
      pts: `${fmtNum(pt.pts_embalo, 1)} / ${regra.peso_embalo} pts`
    },
    {
      titulo: 'Faixa Amarela (Atenção)',
      real: ind.faixa_amarela_pct,
      meta: ind.meta_faixa_amarela_max_pct,
      tipo: 'menor',
      pts: `${fmtNum(pt.pts_faixa_amarela, 1)} / ${regra.peso_faixa_amarela} pts`
    },
    {
      titulo: ind.parado_ligado_ignorado ? 'Parado e Ligado (Isento)' : 'Veículo Parado e Ligado',
      real: ind.parado_ligado_pct,
      meta: ind.meta_parado_ligado_max_pct,
      tipo: 'menor',
      pts: `${fmtNum(pt.pts_parado_ligado, 1)} / ${regra.peso_parado_ligado} pts`
    }
  ];

  document.getElementById('rxBarrasIndicadores').innerHTML = itensBarra
    .map((b) => {
      const atingiu = b.tipo === 'maior' ? b.real >= b.meta : b.real <= b.meta;
      const largura = Math.min(100, Math.max(4, b.real));
      const sinalMeta = b.tipo === 'maior' ? `Meta ≥ ${b.meta}%` : `Limite ≤ ${b.meta}%`;
      return `
        <div class="bar-item">
          <div class="bar-top">
            <span>${b.titulo}</span>
            <strong>${fmtNum(b.real, 1)}%</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${atingiu ? 'ok' : 'warn'}" style="width:${largura}%"></div>
          </div>
          <div class="bar-foot">
            <span>${sinalMeta}</span>
            <strong>${b.pts}</strong>
          </div>
        </div>
      `;
    })
    .join('');

  // Resumo de eventos de risco
  document.getElementById('rxEventosResumo').innerHTML = `
    <div class="ev-chip"><span>Excesso Velocidade</span><strong>${ev.excesso_velocidade}</strong></div>
    <div class="ev-chip"><span>Freada Brusca</span><strong>${ev.freada_brusca}</strong></div>
    <div class="ev-chip"><span>Aceleração / Força G</span><strong>${ev.aceleracao_brusca}</strong></div>
    <div class="ev-chip"><span>Excesso Rotação</span><strong>${ev.excesso_rotacao}</strong></div>
    <div class="ev-chip"><span>Pé na Embreagem</span><strong>${ev.pe_embreagem}</strong></div>
    <div class="ev-chip"><span>Banguela</span><strong>${ev.banguela}</strong></div>
  `;

  document.getElementById('rxAlertasPenalidade').innerHTML = (pt.alertas_penalidade || [])
    .map((a) => `<div>&bull; ${a}</div>`)
    .join('');

  // Diagnóstico do Instrutor
  const pos = data.diagnostico_instrutor?.pontos_positivos || [];
  const imp = data.diagnostico_instrutor?.pontos_melhoria || [];

  document.getElementById('rxPontosPositivos').innerHTML =
    pos.length > 0 ? pos.map((p) => `<li>${p}</li>`).join('') : '<li>Nenhum destaque acima da meta no período.</li>';

  document.getElementById('rxPontosMelhoria').innerHTML =
    imp.length > 0 ? imp.map((p) => `<li>${p}</li>`).join('') : '<li>Todos os indicadores operacionais dentro da meta!</li>';

  // Histórico de infrações
  const listaEv = data.historico_infracoes || [];
  document.getElementById('tbodyRxEventos').innerHTML =
    listaEv.length > 0
      ? listaEv
          .slice(0, 50)
          .map(
            (e) => `
          <tr>
            <td>${e.data_posicao}</td>
            <td>${e.placa || '--'}</td>
            <td>${e.descricao_evento || e.id_evento}</td>
            <td class="num">${e.tempo_duracao_seg ? `${e.tempo_duracao_seg}s` : '--'}</td>
            <td class="num">${e.velocidade_maxima ? `${e.velocidade_maxima} / ${e.velocidade_referencia || '-'} km/h` : '--'}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="5" class="empty-cell">Nenhuma infração consolidada registrada no período.</td></tr>';

  // Roteiro de jornada
  const listaJor = data.roteiro_jornada || [];
  document.getElementById('tbodyRxJornada').innerHTML =
    listaJor.length > 0
      ? listaJor
          .slice(0, 60)
          .map(
            (j) => `
          <tr>
            <td>${j.data_inicio}</td>
            <td>${j.placa || '--'}</td>
            <td>${j.descricao_evento}</td>
            <td>${j.cidade ? `${j.cidade} / ${j.uf}` : '--'}</td>
            <td class="num">${j.odometro ? fmtInt(j.odometro) : '--'}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="5" class="empty-cell">Sem eventos de transição de jornada no período.</td></tr>';
}

// ============================================================================
// ABA 3: FECHAMENTO MENSAL CONGELADO
// ============================================================================

async function consolidarFechamentoMes() {
  const competencia = document.getElementById('fechCompetencia').value;
  if (!competencia) {
    mostrarToast('Escolha a competência (Mês/Ano) para consolidar.');
    return;
  }

  const ignorarParado = document.getElementById('fechIgnorarParado').checked ? '1' : '0';

  try {
    const res = await apiGet({
      acao: 'consolidar_mes',
      competencia,
      ignorar_parado: ignorarParado
    });
    mostrarToast(`Fechamento ${competencia} consolidado (${res.motoristas_consolidados} motoristas)!`);
    await carregarListaFechamentos();
    await abrirDetalheFechamento(competencia);
  } catch (err) {
    mostrarToast(`Erro ao consolidar mês: ${err.message}`);
  }
}

async function carregarListaFechamentos() {
  const tbody = document.getElementById('tbodyCompetencias');
  try {
    const data = await apiGet({ acao: 'fechamentos' });
    const lista = data.competencias_fechadas || [];

    if (lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Nenhum fechamento mensal consolidado ainda.</td></tr>';
      return;
    }

    tbody.innerHTML = lista
      .map(
        (c) => `
        <tr>
          <td><strong>${c.competencia}</strong></td>
          <td class="num">${fmtInt(c.total_motoristas)}</td>
          <td class="num">${fmtInt(c.total_elegiveis)}</td>
          <td class="num">${fmtNum(c.nota_media, 1)}</td>
          <td>${c.consolidado_em}</td>
          <td><button class="btn btn-secondary" onclick="abrirDetalheFechamento('${c.competencia}')">Ver Ranking Congelado</button></td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">Erro: ${err.message}</td></tr>`;
  }
}

window.abrirDetalheFechamento = async function (competencia) {
  const card = document.getElementById('cardDetalheFechamento');
  const tbody = document.getElementById('tbodyDetalheFechamento');
  card.style.display = 'block';
  document.getElementById('tituloDetalheFechamento').textContent = `Ranking Oficial Congelado — Competência ${competencia}`;
  tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Carregando fechamento...</td></tr>';

  try {
    const data = await apiGet({ acao: 'fechamentos', competencia });
    const lista = data.ranking_congelado || [];

    tbody.innerHTML = lista
      .map(
        (r, idx) => `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td><strong>${r.nome_motorista}</strong></td>
          <td class="num">${fmtNum(r.km_rodado, 1)}</td>
          <td class="num">${fmtNum(r.media_km_l, 2)}</td>
          <td class="num">${fmtNum(r.pct_faixa_economica, 1)}%</td>
          <td class="num">${fmtNum(r.pct_extra_economica, 1)}%</td>
          <td class="num">${fmtNum(r.pct_embalo, 1)}%</td>
          <td class="num">${fmtNum(r.pct_parado_ligado, 1)}%</td>
          <td class="num">${r.descontos_aplicados > 0 ? `-${fmtNum(r.descontos_aplicados, 0)}` : '0'}</td>
          <td class="num"><span class="nota-badge ${classeNota(r.nota_final)}">${fmtNum(r.nota_final, 1)}</span></td>
          <td class="num"><strong>${fmtInt(r.pontos_premiacao)}</strong></td>
          <td>${r.elegivel ? '<span class="pill pill-ok">Elegível</span>' : '<span class="pill pill-neutral">Não Elegível</span>'}</td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">Erro: ${err.message}</td></tr>`;
  }
};

// ============================================================================
// ABA 4: PARAMETRIZAÇÃO DA RÉGUA
// ============================================================================

async function carregarRegras() {
  try {
    const data = await apiGet({ acao: 'regras' });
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
    await carregarRegras();
    await carregarRanking();
  } catch (err) {
    mostrarToast(`Erro ao salvar régua: ${err.message}`);
  }
}

// ============================================================================
// INICIALIZAÇÃO GERAL
// ============================================================================

document.addEventListener('DOMContentLoaded', async () => {
  configurarAbas();

  const datas = obterDatasMesAtual();
  // Como a coleta iniciou em 30/11/2026, iniciamos o filtro padrão pegando desde 2026-11-30 para já exibir dados reais
  document.getElementById('filtroInicio').value = '2026-11-30';
  document.getElementById('filtroFim').value = datas.fim;
  document.getElementById('raioxInicio').value = '2026-11-30';
  document.getElementById('raioxFim').value = datas.fim;
  document.getElementById('fechCompetencia').value = datas.competencia;

  document.getElementById('btnAtualizarRanking').addEventListener('click', carregarRanking);
  document.getElementById('btnLimparFiltros').addEventListener('click', () => {
    const d = obterDatasMesAtual();
    document.getElementById('filtroInicio').value = d.inicio;
    document.getElementById('filtroFim').value = d.fim;
    document.getElementById('filtroPlaca').value = '';
    document.getElementById('filtroModoRegra').value = '0';
    document.getElementById('chkIgnorarParado').checked = false;
    carregarRanking();
  });

  document.getElementById('buscaMotoristaTabela').addEventListener('input', () => {
    renderizarTabelaRanking(listaRankingAtual);
  });

  document.getElementById('btnConsultarRaioX').addEventListener('click', consultarRaioX);
  document.getElementById('btnImprimirPdf').addEventListener('click', () => window.print());

  document.getElementById('btnConsolidarMes').addEventListener('click', consolidarFechamentoMes);
  document.getElementById('btnRecarregarFechamentos').addEventListener('click', carregarListaFechamentos);

  ['pPesoFxEcon', 'pPesoEmbalo', 'pPesoExtraEcon', 'pPesoAmarela', 'pPesoParado'].forEach((id) => {
    document.getElementById(id).addEventListener('input', atualizarSomaPesos);
  });
  document.getElementById('formRegra').addEventListener('submit', salvarNovaRegra);

  await carregarStatusECadastros();
  await carregarRanking();
});
