// ============================================================================
// RANKING.JS — ABA 1: RANKING DE CONDUÇÃO & AUDITORIA DE RASTREABILIDADE
// ============================================================================

let listaMotoristasIdentificados = [];
let regraAtualRanking = { distancia_minima_km: 500, nota_minima: 50 };
let filtroFaixaNotaAtivo = 'TODOS';
let registrosAuditoriaExportacao = [];

function inicializarRanking() {
  document.getElementById('btnAtualizarRanking').addEventListener('click', () => {
    carregarRanking(true);
  });

  document.getElementById('btnLimparFiltros').addEventListener('click', () => {
    const d = obterDatasMesAtual();
    document.getElementById('filtroInicio').value = d.inicio;
    document.getElementById('filtroFim').value = d.fim;
    if (document.getElementById('filtroFilial')) {
      document.getElementById('filtroFilial').value = '';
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
    carregarRanking(false);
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
    renderizarConteudoModalMetodologia(regraAtualRanking);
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
  const formatado = fmtNum(valorKm, 1); // ex.: "1.182,3"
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

// Indicador limpo: apenas % + barra de progresso colorida conforme a meta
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

async function carregarRanking(forcarAtualizacao = false) {
  const tbody = document.getElementById('tbodyRanking');
  tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Calculando indicadores e notas...</td></tr>';

  try {
    const inicio = document.getElementById('filtroInicio').value;
    const fim = document.getElementById('filtroFim').value;
    const filial = document.getElementById('filtroFilial')?.value || '';
    const placa = document.getElementById('filtroPlaca').value;
    const simularAtual = document.getElementById('filtroModoRegra').value;
    const ignorarParado = document.getElementById('chkIgnorarParado').checked ? '1' : '0';

    const data = await apiGet(
      {
        acao: 'ranking',
        inicio,
        fim,
        filial,
        placa,
        simular_atual: simularAtual,
        ignorar_parado: ignorarParado
      },
      true,
      forcarAtualizacao
    );

    const brutoRanking = data.ranking || [];
    const regra = data.regra_aplicada || {};
    regraAtualRanking = regra;

    atualizarTooltipsRegra(regra);

    // Separa os registros "Sem Motorista" (id_motorista === 0) dos motoristas identificados
    const registroSemMotorista = brutoRanking.find((m) => Number(m.id_motorista) === 0) || null;
    listaMotoristasIdentificados = brutoRanking
      .filter((m) => Number(m.id_motorista) > 0)
      .map((item, idx) => ({ ...item, posicao: idx + 1 }));

    atualizarDatalistMotoristas(listaMotoristasIdentificados);
    atualizarContadoresFaixasNota(listaMotoristasIdentificados);

    const kmIdentificado = listaMotoristasIdentificados.reduce((acc, m) => acc + Number(m.km_rodado || 0), 0);
    const kmSemMot = registroSemMotorista ? Number(registroSemMotorista.km_rodado || 0) : 0;
    const kmTotalAuditado = kmIdentificado + kmSemMot;
    const pctRastreado = kmTotalAuditado > 0 ? (kmIdentificado / kmTotalAuditado) * 100 : 100;

    const elegiveis = listaMotoristasIdentificados.filter((m) => m.pontuacao?.atingiu_km_minimo);
    const mediaNotaElegiveis =
      elegiveis.length > 0
        ? elegiveis.reduce((acc, m) => acc + Number(m.pontuacao.nota_final || 0), 0) / elegiveis.length
        : 0;

    // Atualiza KPIs (2 destaques principais + 2 auxiliares compactos)
    document.getElementById('kpiTotalMot').textContent = fmtInt(listaMotoristasIdentificados.length);
    document.getElementById('kpiElegiveis').textContent =
      `${fmtInt(elegiveis.length)} elegíveis (≥ ${fmtInt(regra.distancia_minima_km)} km)`;

    document.getElementById('kpiKmIdentificado').textContent = `${fmtNum(kmIdentificado, 1)} km`;
    document.getElementById('kpiPctIdentificado').textContent = filial
      ? `Filial: ${formatarFilialCurta(filial)}`
      : `${fmtNum(pctRastreado, 1)}% da rodagem com motorista logado`;

    document.getElementById('kpiNotaMedia').textContent = fmtNum(mediaNotaElegiveis, 1);
    document.getElementById('kpiNomeRegra').textContent = `Régua: ${regra.nome_regra || '--'}`;

    if (filial) {
      document.getElementById('kpiKmSemMotorista').textContent = '--';
      document.getElementById('kpiPlacasSemMot').textContent = 'Visão Todas as filiais';
    } else {
      document.getElementById('kpiKmSemMotorista').textContent = `${fmtNum(kmSemMot, 1)} km`;
      const qtdPlacasSemMot = registroSemMotorista?.placas_utilizadas?.length || 0;
      document.getElementById('kpiPlacasSemMot').textContent =
        qtdPlacasSemMot > 0
          ? `${qtdPlacasSemMot} placa(s) sem login`
          : '100% com condutor';
    }

    const sufixoFilial = filial ? ` • ${formatarFilialCurta(filial)}` : '';
    document.getElementById('badgeRegraRanking').textContent =
      `${regra.nome_regra} • Corte: ${fmtInt(regra.distancia_minima_km)} km / Nota ≥ ${fmtNum(regra.nota_minima, 1)}${sufixoFilial}`;

    renderizarPodio(listaMotoristasIdentificados);
    renderizarTabelaRanking(listaMotoristasIdentificados);
    renderizarBlocoAuditoriaSemMotorista(filial ? null : registroSemMotorista, kmTotalAuditado);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">Erro ao carregar ranking: ${err.message}</td></tr>`;
  }
}

function atualizarTooltipsRegra(regra) {
  const corteNota = Number(regra.nota_minima || 50);
  const notaVerde = corteNota + 15;
  const distMin = fmtInt(regra.distancia_minima_km || 500);
  const ptsMax = fmtInt(regra.pontos_premiacao_max || 1000);

  const tipNota = document.getElementById('tipCardNota');
  if (tipNota) {
    tipNota.innerHTML = `
      <strong>Nota de Condução (0 a 100)</strong>
      <p>Composta pelos 6 pilares de condução (incluindo Faixa Amarela c/ e s/ aceleração), já descontando infrações de risco.</p>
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
      <p class="tip-note">Zera automaticamente se o motorista rodar menos de <b>${distMin} km</b> ou ficar com nota abaixo de <b>${fmtNum(corteNota, 1)}</b>.</p>
    `;
  }

  const tipStatus = document.getElementById('tipCardStatus');
  if (tipStatus) {
    tipStatus.innerHTML = `
      <strong>Situação na Rodagem</strong>
      <ul class="tip-legend">
        <li><span class="dot-leg green"></span> <b>Elegível:</b> Bateu ≥ ${distMin} km e nota ≥ ${fmtNum(corteNota, 1)}.</li>
        <li><span class="dot-leg red"></span> <b>Abaixo Meta:</b> Bateu ≥ ${distMin} km, mas ficou com nota &lt; ${fmtNum(corteNota, 1)}.</li>
        <li><span class="dot-leg gray"></span> <b>&lt; KM Mínimo:</b> Ainda não atingiu ${distMin} km auditados no período.</li>
      </ul>
    `;
  }
}

function renderizarConteudoModalMetodologia(regra) {
  const corpo = document.getElementById('modalMetodologiaCorpo');
  if (!corpo) return;

  const distMin = fmtInt(regra.distancia_minima_km || 500);
  const notaMin = fmtNum(regra.nota_minima || 50, 1);
  const ptsMax = fmtInt(regra.pontos_premiacao_max || 1000);
  const ignorarParadoAtivo = document.getElementById('chkIgnorarParado')?.checked;

  const metaAmarelaCom = fmtNum(regra.meta_faixa_amarela_com_acel_max_pct ?? 1, 1);
  const pesoAmarelaCom = fmtNum(regra.peso_faixa_amarela_com_acel ?? 10, 1);
  const metaAmarelaSem = fmtNum(regra.meta_faixa_amarela_sem_acel_max_pct ?? 3, 1);
  const pesoAmarelaSem = fmtNum(regra.peso_faixa_amarela_sem_acel ?? 5, 1);

  corpo.innerHTML = `
    <div class="meth-grid">
      <div class="meth-card">
        <h4>1. Nota Técnica (0 a 100) vs. Pontos de Premiação (0 a ${ptsMax})</h4>
        <p>A <strong>Nota Técnica</strong> avalia exclusivamente a qualidade da condução ao volante nos 6 pilares abaixo, subtraindo eventuais penalidades por eventos de risco.</p>
        <p>Os <strong>Pontos de Premiação</strong> funcionam como saldo de campanha: se o motorista atingir <strong>≥ ${distMin} km</strong> válidos no período e <strong>Nota ≥ ${notaMin}</strong>, sua nota é convertida pela fórmula <code>(Nota ÷ 100) × ${ptsMax} pts</code>. Caso não atinja o KM mínimo (ex.: operação urbana de praça) ou a nota de corte, os pontos zeram, mantendo a nota visível para acompanhamento.</p>
      </div>

      <div class="meth-card">
        <h4>2. Composição da Nota Base (6 Pilares • Total = 100 pts)</h4>
        <table class="data-table meth-table">
          <thead>
            <tr>
              <th>Indicador de Condução</th>
              <th>Critério / Meta</th>
              <th class="num">Peso Máx.</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Faixa Econômica Total</strong> (RPM verde)</td>
              <td>Quanto maior melhor (Meta ≥ ${fmtNum(regra.meta_faixa_economica_pct, 1)}%)</td>
              <td class="num"><strong>${fmtNum(regra.peso_faixa_economica, 1)} pts</strong></td>
            </tr>
            <tr>
              <td><strong>Aproveitamento de Embalo</strong> (Inércia)</td>
              <td>Quanto maior melhor (Meta ≥ ${fmtNum(regra.meta_embalo_pct, 1)}%)</td>
              <td class="num"><strong>${fmtNum(regra.peso_embalo, 1)} pts</strong></td>
            </tr>
            <tr>
              <td><strong>Faixa Extra Econômica</strong> (1º Terço Verde)</td>
              <td>Quanto maior melhor (Meta ≥ ${fmtNum(regra.meta_extra_economica_pct, 1)}%)</td>
              <td class="num"><strong>${fmtNum(regra.peso_extra_economica, 1)} pts</strong></td>
            </tr>
            <tr>
              <td><strong>Faixa Amarela c/ Aceleração</strong> (Giro alto acelerando)</td>
              <td>Quanto menor melhor (Limite ≤ ${metaAmarelaCom}%)</td>
              <td class="num"><strong>${pesoAmarelaCom} pts</strong></td>
            </tr>
            <tr>
              <td><strong>Faixa Amarela s/ Aceleração</strong> (Freio motor)</td>
              <td>Quanto menor melhor (Limite ≤ ${metaAmarelaSem}%)</td>
              <td class="num"><strong>${pesoAmarelaSem} pts</strong></td>
            </tr>
            <tr>
              <td><strong>Veículo Parado e Ligado</strong> ${ignorarParadoAtivo ? '<span class="pill pill-ok">Isento no Filtro</span>' : ''}</td>
              <td>Quanto menor melhor (Limite ≤ ${fmtNum(regra.meta_parado_ligado_max_pct, 1)}%)</td>
              <td class="num"><strong>${fmtNum(regra.peso_parado_ligado, 1)} pts</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="meth-card">
        <h4>3. Descontos por Eventos de Risco (Prevenção de Acidentes)</h4>
        <ul class="meth-list">
          <li><strong>Excesso de Velocidade:</strong> Tolerância até <strong>${fmtInt(regra.limite_excesso_velocidade)}</strong> ocorrências. Acima disso, desconta <strong>-${fmtNum(regra.desconto_excesso_velocidade, 1)} pts</strong> na nota final.</li>
          <li><strong>Freada Brusca:</strong> Tolerância até <strong>${fmtInt(regra.limite_freada_brusca)}</strong> ocorrências. Acima disso, desconta <strong>-${fmtNum(regra.desconto_freada_brusca, 1)} pts</strong> na nota final.</li>
          <li><strong>Aceleração Brusca / Força G:</strong> Tolerância até <strong>${fmtInt(regra.limite_aceleracao_brusca)}</strong> ocorrências. Acima disso, desconta <strong>-${fmtNum(regra.desconto_aceleracao_brusca, 1)} pts</strong> na nota final.</li>
        </ul>
      </div>

      <div class="meth-card">
        <h4>4. Blindagem Contra Falhas de Rastreador (Auditoria de KM)</h4>
        <p>Trechos com salto de hodômetro/rede CAN ou velocidade fisicamente impossível (&gt; 110 km/h) são isolados automaticamente do <strong>KM Válido</strong> para não distorcer a elegibilidade. Micro-oscilações inferiores a 5 km são descartadas silenciosamente e falhas estruturais (≥ 5 km) ficam registradas para manutenção técnica, <strong>sem penalizar a nota nem bloquear o pódio do motorista</strong>.</p>
      </div>
    </div>
  `;
}

// Ícone SVG exclusivo: Volante de Caminhão (4 raios) ao fundo + Troféu em destaque
function obterSvgTrofeuMedalha(posicao) {
  const configs = {
    1: {
      size: 62,
      titulo: '1º Lugar • Volante de Ouro',
      classe: 'trophy-gold',
      bgFill: '#FEF3C7',
      bgStroke: '#F59E0B',
      wheelStroke: '#D97706',
      wheelHub: '#FDE68A',
      cupFill: '#F59E0B',
      cupStroke: '#92400E',
      baseFill: '#78350F',
      num: '1º'
    },
    2: {
      size: 50,
      titulo: '2º Lugar • Volante de Prata',
      classe: 'trophy-silver',
      bgFill: '#F1F5F9',
      bgStroke: '#94A3B8',
      wheelStroke: '#64748B',
      wheelHub: '#E2E8F0',
      cupFill: '#94A3B8',
      cupStroke: '#334155',
      baseFill: '#1E293B',
      num: '2º'
    },
    3: {
      size: 48,
      titulo: '3º Lugar • Volante de Bronze',
      classe: 'trophy-bronze',
      bgFill: '#FFEDD5',
      bgStroke: '#D97706',
      wheelStroke: '#B45309',
      wheelHub: '#FED7AA',
      cupFill: '#C26D2D',
      cupStroke: '#7C2D12',
      baseFill: '#431407',
      num: '3º'
    }
  };

  const c = configs[posicao] || configs[3];

  return `
    <div class="podium-trophy ${c.classe}" title="${c.titulo}">
      <svg viewBox="0 0 72 72" width="${c.size}" height="${c.size}" fill="none">
        <!-- Selo Circular -->
        <circle cx="36" cy="36" r="34" fill="${c.bgFill}" stroke="${c.bgStroke}" stroke-width="2.2"/>

        <!-- Volante de Caminhão (4 raios pesados) ao fundo -->
        <g opacity="0.46">
          <circle cx="36" cy="36" r="24" stroke="${c.wheelStroke}" stroke-width="4.2"/>
          <circle cx="36" cy="36" r="7.5" fill="${c.wheelHub}" stroke="${c.wheelStroke}" stroke-width="2.5"/>
          <!-- 4 raios estilo volante pesado -->
          <line x1="13.5" y1="31" x2="29" y2="34.5" stroke="${c.wheelStroke}" stroke-width="3.6" stroke-linecap="round"/>
          <line x1="58.5" y1="31" x2="43" y2="34.5" stroke="${c.wheelStroke}" stroke-width="3.6" stroke-linecap="round"/>
          <line x1="21" y1="53" x2="31.5" y2="41.5" stroke="${c.wheelStroke}" stroke-width="3.6" stroke-linecap="round"/>
          <line x1="51" y1="53" x2="40.5" y2="41.5" stroke="${c.wheelStroke}" stroke-width="3.6" stroke-linecap="round"/>
        </g>

        <!-- Troféu em Primeiro Plano -->
        <path d="M24 19H48V30C48 36.6274 42.6274 42 36 42C29.3726 42 24 36.6274 24 30V19Z" fill="${c.cupFill}" stroke="${c.cupStroke}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M24 22.5H18.5C18.5 28.5 21 32 24.5 32.8" stroke="${c.cupStroke}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M48 22.5H53.5C53.5 28.5 51 32 47.5 32.8" stroke="${c.cupStroke}" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Haste e Base do Troféu -->
        <rect x="33" y="42" width="6" height="8" fill="${c.cupStroke}"/>
        <path d="M27 50H45L47 54.5H25L27 50Z" fill="${c.baseFill}"/>
        <!-- Número da Colocação na Taça -->
        <text x="36" y="33.5" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="800" font-family="Inter, sans-serif">${c.num}</text>
      </svg>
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
  if (top3[1]) ordemOlimpica.push({ motorista: top3[1], pos: 2, label: 'Volante de Prata' });
  if (top3[0]) ordemOlimpica.push({ motorista: top3[0], pos: 1, label: 'Volante de Ouro' });
  if (top3[2]) ordemOlimpica.push({ motorista: top3[2], pos: 3, label: 'Volante de Bronze' });

  grid.innerHTML = ordemOlimpica
    .map(({ motorista: m, pos, label }) => {
      const metaKmm = formatarMetaMotoristaKmm(m);
      const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');
      return `
        <div class="podium-card podium-step-${pos}" onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
          <div class="podium-medal-row">
            ${obterSvgTrofeuMedalha(pos)}
            <span class="podium-medal medal-tag-${pos}">${label}</span>
          </div>

          <div class="podium-nota-wrap">
            <span class="podium-nota-label">NOTA FINAL</span>
            <span class="podium-nota">${fmtNum(m.pontuacao.nota_final, 1)}</span>
          </div>

          <div class="podium-name">${m.nome_motorista}</div>
          ${metaKmm ? `<div class="podium-sub-kmm">${metaKmm}</div>` : ''}

          <div class="podium-stats-pills">
            <span><strong>${fmtNum(m.km_rodado, 0)}</strong> km</span>
            <span>Fx. Econ: <strong>${fmtNum(m.indicadores.faixa_economica_pct, 1)}%</strong></span>
            <span><strong>${fmtInt(m.pontuacao.pontos_premiacao)}</strong> pts</span>
          </div>

          <div class="podium-pedestal pedestal-${pos}">
            <span>${pos}º</span>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderizarTabelaRanking(lista) {
  const tbody = document.getElementById('tbodyRanking');
  const termo = (document.getElementById('buscaMotoristaTabela').value || '').trim().toLowerCase();
  const notaMinima = Number(regraAtualRanking.nota_minima || 50);

  const metaFxEcon = Number(regraAtualRanking.meta_faixa_economica_pct || 70);
  const metaExtraEcon = Number(regraAtualRanking.meta_extra_economica_pct || 40);
  const metaEmbalo = Number(regraAtualRanking.meta_embalo_pct || 35);
  const metaAmarelaTotal =
    Number(regraAtualRanking.meta_faixa_amarela_com_acel_max_pct ?? 1) +
    Number(regraAtualRanking.meta_faixa_amarela_sem_acel_max_pct ?? 3);
  const metaParado = Number(regraAtualRanking.meta_parado_ligado_max_pct || 10);

  let filtrada = lista;
  if (filtroFaixaNotaAtivo && filtroFaixaNotaAtivo !== 'TODOS') {
    filtrada = filtrada.filter((m) => classificarFaixaNota(m.pontuacao?.nota_final) === filtroFaixaNotaAtivo);
  }
  if (termo) {
    filtrada = filtrada.filter(
      (m) =>
        m.nome_motorista.toLowerCase().includes(termo) ||
        String(m.matricula_kmm || '').toLowerCase().includes(termo) ||
        String(m.filial_kmm || '').toLowerCase().includes(termo)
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
      const totalInf = (ev.excesso_velocidade || 0) + (ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0);
      const metaKmm = formatarMetaMotoristaKmm(m);
      const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');

      let statusHtml = '<span class="pill pill-neutral">&lt; KM Mínimo</span>';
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

      const tooltipAmarela = `Faixa Amarela Total: ${fmtNum(ind.faixa_amarela_pct, 1)}% (c/ Aceleração: ${fmtNum(ind.faixa_amarela_com_acel_pct ?? 0, 1)}% | s/ Aceleração - Freio Motor: ${fmtNum(ind.faixa_amarela_sem_acel_pct ?? 0, 1)}%)`;

      return `
        <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
          <td><strong>#${m.posicao}</strong></td>
          <td>
            <div class="driver-name-row">
              <strong>${m.nome_motorista}</strong>
              ${pontoAnormalHtml}
            </div>
            ${metaKmm ? `<div class="driver-sub-meta">${metaKmm}</div>` : ''}
          </td>
          <td class="num">${formatarKmEstilizado(m.km_rodado)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.faixa_economica_pct, metaFxEcon, 'maior', `Meta ≥ ${metaFxEcon}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.extra_economica_pct, metaExtraEcon, 'maior', `Meta ≥ ${metaExtraEcon}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.embalo_pct, metaEmbalo, 'maior', `Meta ≥ ${metaEmbalo}%`)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.faixa_amarela_pct, metaAmarelaTotal, 'menor', tooltipAmarela)}</td>
          <td class="col-center">${renderizarCelulaBarraMeta(ind.parado_ligado_pct, metaParado, 'menor', `Limite ≤ ${metaParado}%`)}</td>
          <td class="col-center">${totalInf > 0 ? `<strong>${totalInf}</strong>` : '0'}</td>
          <td class="col-center"><span class="nota-badge ${classeNota(pt.nota_final, notaMinima)}">${fmtNum(pt.nota_final, 1)}</span></td>
          <td class="col-center"><strong>${fmtInt(pt.pontos_premiacao)}</strong></td>
          <td class="col-center">${statusHtml}</td>
        </tr>
      `;
    })
    .join('');
}

function renderizarBlocoAuditoriaSemMotorista(semMot, kmTotalAuditado) {
  const card = document.getElementById('cardAuditoriaSemMotorista');
  const boxPlacasCriticas = document.getElementById('auditPlacasCriticasBox');
  const temSemMot = semMot && Number(semMot.km_rodado || 0) > 0;

  // Monta mapa estruturado de pendências por placa para visualização sutil e exportação CSV
  const mapaAuditoriaPlacas = new Map();
  let kmAnormalTotal = 0;

  listaMotoristasIdentificados.forEach((m) => {
    if (m.km_anormal) {
      kmAnormalTotal += Number(m.km_anormal_descartado || 0);
      const causa =
        m.tipo_anomalia_km === 'VELOCIDADE_IMPOSSIVEL'
          ? `Velocidade impossível (pico ${fmtNum(m.vel_max_trecho_kmh, 0)} km/h)`
          : 'Salto de hodômetro / rede CAN';
      (m.placas_km_anormal || []).forEach((placa) => {
        const atual = mapaAuditoriaPlacas.get(placa) || {
          placa,
          sensorAnormal: false,
          semLogin: false,
          detalheSensor: '',
          motoristasVinculados: new Set()
        };
        atual.sensorAnormal = true;
        atual.detalheSensor = causa;
        atual.motoristasVinculados.add(`${m.nome_motorista}${m.matricula_kmm ? ` (Mat. ${m.matricula_kmm})` : ''}`);
        mapaAuditoriaPlacas.set(placa, atual);
      });
    }
  });

  if (semMot?.km_anormal) {
    kmAnormalTotal += Number(semMot.km_anormal_descartado || 0);
    (semMot.placas_km_anormal || []).forEach((placa) => {
      const atual = mapaAuditoriaPlacas.get(placa) || {
        placa,
        sensorAnormal: false,
        semLogin: false,
        detalheSensor: '',
        motoristasVinculados: new Set()
      };
      atual.sensorAnormal = true;
      atual.detalheSensor = atual.detalheSensor || 'Salto de hodômetro / rede CAN';
      mapaAuditoriaPlacas.set(placa, atual);
    });
  }

  const placasSemLogin = semMot?.placas_utilizadas || [];
  placasSemLogin.forEach((placa) => {
    const atual = mapaAuditoriaPlacas.get(placa) || {
      placa,
      sensorAnormal: false,
      semLogin: false,
      detalheSensor: '',
      motoristasVinculados: new Set()
    };
    atual.semLogin = true;
    mapaAuditoriaPlacas.set(placa, atual);
  });

  registrosAuditoriaExportacao = Array.from(mapaAuditoriaPlacas.values()).sort((a, b) => {
    if (a.sensorAnormal !== b.sensorAnormal) return a.sensorAnormal ? -1 : 1;
    return a.placa.localeCompare(b.placa);
  });

  const placasAnormaisLista = registrosAuditoriaExportacao
    .filter((item) => item.sensorAnormal)
    .map((item) => item.placa);

  if (!temSemMot && placasAnormaisLista.length === 0) {
    card.style.display = 'none';
    return;
  }

  card.style.display = 'block';
  const ev = semMot?.eventos_risco || {};
  const pctPerdido = kmTotalAuditado > 0 && temSemMot ? (semMot.km_rodado / kmTotalAuditado) * 100 : 0;

  document.getElementById('badgeTotalSemMot').textContent =
    `${fmtNum(pctPerdido, 1)}% sem login • ${placasAnormaisLista.length} sensor(es) anômalo(s)`;

  document.getElementById('auditSemMotResumo').innerHTML = `
    <div class="audit-stat">
      <span>KM Rodado Sem Condutor</span>
      <strong>${fmtNum(semMot?.km_rodado || 0, 1)} km</strong>
    </div>
    <div class="audit-stat">
      <span>Veículos Sem Login</span>
      <strong>${placasSemLogin.length} placa(s)</strong>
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
      <strong>${fmtInt(ev.excesso_velocidade || 0)}</strong>
    </div>
    <div class="audit-stat">
      <span>Freadas / Acel. (Sem Login)</span>
      <strong>${fmtInt((ev.freada_brusca || 0) + (ev.aceleracao_brusca || 0))}</strong>
    </div>
  `;

  // Mantém a tela limpa exibindo chips apenas dos rastreadores críticos; as placas sem login vão completas no CSV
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
      destinatario = 'Sascar (Calibracao) / Operacao (Login Teclado)';
      detalhe = item.detalheSensor || 'Falha de leitura CAN e trechos sem identificacao de condutor';
    } else if (item.sensorAnormal) {
      motivo = 'KM Incorreto (Falha Sensor / Rede CAN)';
      destinatario = 'Sascar / Manutencao de Rastreador';
      detalhe = item.detalheSensor || 'Salto de hodometro >= 5 km isolado na auditoria';
    } else {
      motivo = 'Operacao Sem Motorista Logado';
      destinatario = 'Operacao / Trafego (Orientar Login Teclado)';
      detalhe = 'Rodagem registrada com id_motorista = 0 no periodo';
    }

    const motoristasStr = Array.from(item.motoristasVinculados || []).join(' | ') || 'Nao identificado';

    return [inicio, fim, item.placa, motivo, destinatario, detalhe, motoristasStr]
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
