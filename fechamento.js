// ============================================================================
// FECHAMENTO.JS — ABA 3: CONSOLIDAÇÃO E HISTÓRICO DE COMPETÊNCIAS CONGELADAS
// ============================================================================

function inicializarFechamento() {
  const btnConsolidar = document.getElementById('btnConsolidarMes');
  if (btnConsolidar) {
    btnConsolidar.addEventListener('click', consolidarFechamentoMes);
  }

  const btnRecarregar = document.getElementById('btnRecarregarFechamentos');
  if (btnRecarregar) {
    btnRecarregar.addEventListener('click', () => {
      carregarCompetenciasFechadas(true);
    });
  }
}

async function consolidarFechamentoMes() {
  const inputMes = document.getElementById('fechamentoMes') || document.getElementById('fechCompetencia');
  const competencia = inputMes ? inputMes.value : '';
  if (!competencia) {
    mostrarToast('Escolha a competência (Mês/Ano) para consolidar.');
    return;
  }

  const chkParado = document.getElementById('fechIgnorarParado') || document.getElementById('chkIgnorarParado');
  const ignorarParado = chkParado && chkParado.checked ? '1' : '0';

  try {
    const res = await apiGet(
      {
        acao: 'consolidar_mes',
        competencia,
        ignorar_parado: ignorarParado
      },
      false,
      true
    );

    limparCacheApi();

    mostrarToast(`Fechamento ${competencia} consolidado (${res.motoristas_consolidados} motoristas)!`);
    await carregarCompetenciasFechadas(true);
    await abrirDetalheFechamento(competencia, true);
  } catch (err) {
    mostrarToast(`Erro ao consolidar mês: ${err.message}`);
  }
}

async function carregarCompetenciasFechadas(forcarAtualizacao = false) {
  const tbody = document.getElementById('tbodyCompetencias');
  if (!tbody) return;

  try {
    const data = await apiGet({ acao: 'fechamentos' }, true, forcarAtualizacao);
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
          <td><button type="button" class="btn btn-secondary" onclick="abrirDetalheFechamento('${c.competencia}', true)">Ver Ranking Congelado</button></td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">Erro: ${err.message}</td></tr>`;
  }
}

// Alias de compatibilidade
const carregarListaFechamentos = carregarCompetenciasFechadas;

window.abrirDetalheFechamento = async function (competencia, forcarAtualizacao = false) {
  const card = document.getElementById('cardDetalheFechamento');
  const tbody = document.getElementById('tbodyDetalheFechamento');
  card.style.display = 'block';
  document.getElementById('tituloDetalheFechamento').textContent = `Ranking Oficial Congelado — Competência ${competencia}`;
  tbody.innerHTML = '<tr><td colspan="12" class="empty-cell">Carregando fechamento...</td></tr>';

  try {
    const data = await apiGet({ acao: 'fechamentos', competencia }, true, forcarAtualizacao);
    const lista = data.ranking_congelado || [];

    tbody.innerHTML = lista
      .map((r, idx) => {
        const metaKmm = formatarMetaMotoristaKmm(r);
        const tooltipAmarela = `Faixa Amarela Total: ${fmtNum(r.pct_faixa_amarela || 0, 1)}% (c/ Aceleração: ${fmtNum(r.pct_faixa_amarela_com_acel ?? 0, 1)}% | s/ Aceleração - Freio Motor: ${fmtNum(r.pct_faixa_amarela_sem_acel ?? 0, 1)}%)`;

        return `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td>
            <strong>${r.nome_motorista}</strong>
            ${metaKmm ? `<div class="driver-sub-meta">${metaKmm}</div>` : ''}
          </td>
          <td class="num">${fmtNum(r.km_rodado, 1)}</td>
          <td class="num">${fmtNum(r.pct_faixa_economica, 1)}%</td>
          <td class="num">${fmtNum(r.pct_extra_economica, 1)}%</td>
          <td class="num">${fmtNum(r.pct_embalo, 1)}%</td>
          <td class="num" title="${tooltipAmarela}">${fmtNum(r.pct_faixa_amarela || 0, 1)}%</td>
          <td class="num">${fmtNum(r.pct_parado_ligado, 1)}%</td>
          <td class="num">${r.descontos_aplicados > 0 ? `-${fmtNum(r.descontos_aplicados, 1)}` : '0'}</td>
          <td class="num"><span class="nota-badge ${classeNota(r.nota_final)}">${fmtNum(r.nota_final, 1)}</span></td>
          <td class="num"><strong>${fmtInt(r.pontos_premiacao)}</strong></td>
          <td>${r.elegivel ? '<span class="pill pill-ok">Elegível</span>' : '<span class="pill pill-danger">Abaixo Meta</span>'}</td>
        </tr>
      `;
      })
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">Erro: ${err.message}</td></tr>`;
  }
};
