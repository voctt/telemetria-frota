// ============================================================================
// RANKING.JS — ABA 1: RANKING DE CONDUÇÃO & AUDITORIA DE RASTREABILIDADE
// ============================================================================

let listaMotoristasIdentificados = [];

function inicializarRanking() {
  document.getElementById('btnAtualizarRanking').addEventListener('click', () => {
    carregarRanking(true);
  });

  document.getElementById('btnLimparFiltros').addEventListener('click', () => {
    const d = obterDatasMesAtual();
    document.getElementById('filtroInicio').value = d.inicio;
    document.getElementById('filtroFim').value = d.fim;
    document.getElementById('filtroPlaca').value = '';
    document.getElementById('filtroModoRegra').value = '0';
    document.getElementById('chkIgnorarParado').checked = false;
    carregarRanking(false);
  });

  document.getElementById('buscaMotoristaTabela').addEventListener('input', () => {
    renderizarTabelaRanking(listaMotoristasIdentificados);
  });
}

async function carregarRanking(forcarAtualizacao = false) {
  const tbody = document.getElementById('tbodyRanking');
  tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Calculando indicadores e notas...</td></tr>';

  try {
    const inicio = document.getElementById('filtroInicio').value;
    const fim = document.getElementById('filtroFim').value;
    const placa = document.getElementById('filtroPlaca').value;
    const simularAtual = document.getElementById('filtroModoRegra').value;
    const ignorarParado = document.getElementById('chkIgnorarParado').checked ? '1' : '0';

    const data = await apiGet(
      {
        acao: 'ranking',
        inicio,
        fim,
        placa,
        simular_atual: simularAtual,
        ignorar_parado: ignorarParado
      },
      true,
      forcarAtualizacao
    );

    const brutoRanking = data.ranking || [];
    const regra = data.regra_aplicada || {};

    // Separa os registros "Sem Motorista" (id_motorista === 0) dos motoristas identificados
    const registroSemMotorista = brutoRanking.find((m) => Number(m.id_motorista) === 0) || null;
    listaMotoristasIdentificados = brutoRanking
      .filter((m) => Number(m.id_motorista) > 0)
      .map((item, idx) => ({ ...item, posicao: idx + 1 }));

    const kmIdentificado = listaMotoristasIdentificados.reduce((acc, m) => acc + Number(m.km_rodado || 0), 0);
    const kmSemMot = registroSemMotorista ? Number(registroSemMotorista.km_rodado || 0) : 0;
    const kmTotalAuditado = kmIdentificado + kmSemMot;
    const pctRastreado = kmTotalAuditado > 0 ? (kmIdentificado / kmTotalAuditado) * 100 : 100;

    const elegiveis = listaMotoristasIdentificados.filter((m) => m.pontuacao?.atingiu_km_minimo);
    const mediaNotaElegiveis =
      elegiveis.length > 0
        ? elegiveis.reduce((acc, m) => acc + Number(m.pontuacao.nota_final || 0), 0) / elegiveis.length
        : 0;

    // Atualiza KPIs com foco em condução e auditoria de identificação
    document.getElementById('kpiTotalMot').textContent = fmtInt(listaMotoristasIdentificados.length);
    document.getElementById('kpiElegiveis').textContent =
      `${fmtInt(elegiveis.length)} elegíveis (≥ ${fmtInt(regra.distancia_minima_km)} km)`;

    document.getElementById('kpiKmIdentificado').textContent = `${fmtNum(kmIdentificado, 1)} km`;
    document.getElementById('kpiPctIdentificado').textContent =
      `${fmtNum(pctRastreado, 1)}% da quilometragem com motorista logado`;

    document.getElementById('kpiNotaMedia').textContent = fmtNum(mediaNotaElegiveis, 1);
    document.getElementById('kpiNomeRegra').textContent = `Régua: ${regra.nome_regra || '--'}`;

    document.getElementById('kpiKmSemMotorista').textContent = `${fmtNum(kmSemMot, 1)} km`;
    const qtdPlacasSemMot = registroSemMotorista?.placas_utilizadas?.length || 0;
    document.getElementById('kpiPlacasSemMot').textContent =
      qtdPlacasSemMot > 0
        ? `${qtdPlacasSemMot} placa(s) rodando sem login de motorista`
        : '100% da frota com condutor identificado';

    document.getElementById('badgeRegraRanking').textContent =
      `${regra.nome_regra} • Corte: ${regra.distancia_minima_km} km / Nota ≥ ${regra.nota_minima}`;

    renderizarPodio(listaMotoristasIdentificados);
    renderizarTabelaRanking(listaMotoristasIdentificados);
    renderizarBlocoAuditoriaSemMotorista(registroSemMotorista, kmTotalAuditado);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">Erro ao carregar ranking: ${err.message}</td></tr>`;
  }
}

function renderizarPodio(lista) {
  const container = document.getElementById('podioContainer');
  const grid = document.getElementById('podioGrid');
  const top3 = lista
    .filter((m) => m.pontuacao?.elegivel_premiacao)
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
      <div class="podium-card rank-${i + 1}" onclick="abrirRaioXDoRanking(${m.id_motorista}, '')">
        <div class="podium-top">
          <span class="podium-medal">${titulos[i]}</span>
          <span class="podium-nota">${fmtNum(m.pontuacao.nota_final, 1)}</span>
        </div>
        <div class="podium-name">${m.nome_motorista}</div>
        <div class="podium-meta">
          KM Auditado: <strong>${fmtNum(m.km_rodado, 0)} km</strong> &bull;
          Fx. Econ.: <strong>${fmtNum(m.indicadores.faixa_economica_pct, 1)}%</strong> &bull;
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
    ? lista.filter((m) => m.nome_motorista.toLowerCase().includes(termo))
    : lista;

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
      const totalInf = (ev.excesso_velocidade || 0) + (ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0);

      let statusHtml = '<span class="pill pill-neutral">&lt; KM Mínimo</span>';
      if (pt.atingiu_km_minimo) {
        statusHtml = pt.elegivel_premiacao
          ? '<span class="pill pill-ok">Elegível</span>'
          : '<span class="pill pill-warn">Abaixo Meta</span>';
      }

      return `
        <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '')">
          <td><strong>#${m.posicao}</strong></td>
          <td><strong>${m.nome_motorista}</strong></td>
          <td class="num">${fmtNum(m.km_rodado, 1)}</td>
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

function renderizarBlocoAuditoriaSemMotorista(semMot, kmTotalAuditado) {
  const card = document.getElementById('cardAuditoriaSemMotorista');
  if (!semMot || Number(semMot.km_rodado || 0) <= 0) {
    card.style.display = 'none';
    return;
  }

  card.style.display = 'block';
  const ev = semMot.eventos_risco || {};
  const ind = semMot.indicadores || {};
  const placas = semMot.placas_utilizadas || [];
  const pctPerdido = kmTotalAuditado > 0 ? (semMot.km_rodado / kmTotalAuditado) * 100 : 0;

  document.getElementById('badgeTotalSemMot').textContent =
    `${fmtNum(pctPerdido, 1)}% da operação sem rastreabilidade de condutor`;

  document.getElementById('auditSemMotResumo').innerHTML = `
    <div class="audit-stat">
      <span>KM Rodado Sem Condutor</span>
      <strong>${fmtNum(semMot.km_rodado, 1)} km</strong>
    </div>
    <div class="audit-stat">
      <span>Veículos Envolvidos</span>
      <strong>${placas.length} placa(s)</strong>
    </div>
    <div class="audit-stat">
      <span>Excessos de Velocidade</span>
      <strong>${fmtInt(ev.excesso_velocidade)}</strong>
    </div>
    <div class="audit-stat">
      <span>Freadas / Acel. Bruscas</span>
      <strong>${fmtInt((ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0))}</strong>
    </div>
    <div class="audit-stat">
      <span>Faixa Amarela (Sem Login)</span>
      <strong>${fmtNum(ind.faixa_amarela_pct, 1)}%</strong>
    </div>
    <div class="audit-stat">
      <span>Parado Ligado (Sem Login)</span>
      <strong>${fmtNum(ind.parado_ligado_pct, 1)}%</strong>
    </div>
  `;

  document.getElementById('listaPlacasSemMotorista').innerHTML = placas
    .sort()
    .map(
      (placa) =>
        `<button type="button" class="plate-chip" onclick="abrirRaioXDoRanking(0, '${placa}')">${placa}</button>`
    )
    .join('');
}
