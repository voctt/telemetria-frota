// ============================================================================
// FECHAMENTO.JS — ABA 3: CONSOLIDAÇÃO E HISTÓRICO DE COMPETÊNCIAS CONGELADAS
// ============================================================================

function inicializarFechamento() {
  document.getElementById('btnConsolidarMes').addEventListener('click', consolidarFechamentoMes);
  document.getElementById('btnRecarregarFechamentos').addEventListener('click', () => {
    carregarListaFechamentos(true);
  });
}

async function consolidarFechamentoMes() {
  const competencia = document.getElementById('fechCompetencia').value;
  if (!competencia) {
    mostrarToast('Escolha a competência (Mês/Ano) para consolidar.');
    return;
  }

  const ignorarParado = document.getElementById('fechIgnorarParado').checked ? '1' : '0';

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

    // Limpa cache de sessão para refletir o novo fechamento imediatamente
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith('cache_tel_'))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch (_) {}

    mostrarToast(`Fechamento ${competencia} consolidado (${res.motoristas_consolidados} motoristas)!`);
    await carregarListaFechamentos(true);
    await abrirDetalheFechamento(competencia);
  } catch (err) {
    mostrarToast(`Erro ao consolidar mês: ${err.message}`);
  }
}

async function carregarListaFechamentos(forcarAtualizacao = false) {
  const tbody = document.getElementById('tbodyCompetencias');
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
  tbody.innerHTML = '<tr><td colspan="11" class="empty-cell">Carregando fechamento...</td></tr>';

  try {
    const data = await apiGet({ acao: 'fechamentos', competencia }, true);
    const lista = data.ranking_congelado || [];

    tbody.innerHTML = lista
      .map(
        (r, idx) => `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td><strong>${r.nome_motorista}</strong></td>
          <td class="num">${fmtNum(r.km_rodado, 1)}</td>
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
    tbody.innerHTML = `<tr><td colspan="11" class="empty-cell">Erro: ${err.message}</td></tr>`;
  }
};
