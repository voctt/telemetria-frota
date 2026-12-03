// ============================================================================
// EXECUTIVA.JS — ABAS 4 E 5 (DIRETORIA): CENTRAL EXECUTIVA & ECONOMIA DE FROTA
// ============================================================================

function inicializarExecutiva() {
  document.getElementById('execAnoFiltro')?.addEventListener('change', () => {
    renderizarCentralExecutiva();
  });

  document.getElementById('econMetaKml')?.addEventListener('input', () => {
    renderizarAbaEconomia();
  });
}

function sincronizarOpcoesAnoExecutivo(competenciasFechadas = []) {
  const selectAno = document.getElementById('execAnoFiltro');
  if (!selectAno) return;

  const anoAtualSistema = new Date(Date.now() - 3 * 60 * 60 * 1000).getUTCFullYear();
  const anosSet = new Set(['2026', String(anoAtualSistema), String(anoAtualSistema + 1)]);

  competenciasFechadas.forEach((c) => {
    const anoCompetencia = String(c?.competencia || '').slice(0, 4);
    if (/^\d{4}$/.test(anoCompetencia)) {
      anosSet.add(anoCompetencia);
    }
  });

  const anosOrdenados = Array.from(anosSet).sort((a, b) => Number(a) - Number(b));
  const valorAtual = selectAno.value;
  const valorEscolhido =
    valorAtual && anosOrdenados.includes(valorAtual)
      ? valorAtual
      : anosOrdenados.includes(String(anoAtualSistema))
        ? String(anoAtualSistema)
        : anosOrdenados[anosOrdenados.length - 1];

  selectAno.innerHTML = anosOrdenados
    .map((ano) => `<option value="${ano}">${ano}</option>`)
    .join('');
  selectAno.value = valorEscolhido;

  return valorEscolhido;
}

function agruparDesempenhoPorFilial(lista) {
  const mapa = new Map();

  lista.forEach((m) => {
    const filialBruta = String(m.filial_kmm || '').trim();
    const filialNome = filialBruta ? formatarFilialCurta(filialBruta) : 'Sem Filial KMM';

    if (!mapa.has(filialNome)) {
      mapa.set(filialNome, {
        filial: filialNome,
        motoristas: 0,
        elegiveis: 0,
        km_total: 0,
        soma_nota_elegiveis: 0,
        qtd_nota_elegiveis: 0,
        soma_fx_econ_km: 0,
        soma_embalo_km: 0,
        campeao: null
      });
    }

    const item = mapa.get(filialNome);
    const km = Number(m.km_rodado || 0);
    const nota = Number(m.pontuacao?.nota_final || 0);
    const elegivel = Boolean(m.pontuacao?.elegivel_premiacao);

    item.motoristas += 1;
    item.km_total += km;
    item.soma_fx_econ_km += Number(m.indicadores?.faixa_economica_pct || 0) * km;
    item.soma_embalo_km += Number(m.indicadores?.embalo_pct || 0) * km;

    if (m.pontuacao?.atingiu_km_minimo) {
      item.soma_nota_elegiveis += nota;
      item.qtd_nota_elegiveis += 1;
    }
    if (elegivel) {
      item.elegiveis += 1;
      if (!item.campeao || nota > Number(item.campeao.pontuacao?.nota_final || 0)) {
        item.campeao = m;
      }
    }
  });

  return Array.from(mapa.values())
    .map((f) => ({
      filial: f.filial,
      motoristas: f.motoristas,
      elegiveis: f.elegiveis,
      km_total: f.km_total,
      nota_media: f.qtd_nota_elegiveis > 0 ? f.soma_nota_elegiveis / f.qtd_nota_elegiveis : 0,
      fx_econ_media: f.km_total > 0 ? f.soma_fx_econ_km / f.km_total : 0,
      embalo_medio: f.km_total > 0 ? f.soma_embalo_km / f.km_total : 0,
      campeao: f.campeao
    }))
    .sort((a, b) => b.km_total - a.km_total);
}

async function renderizarCentralExecutiva() {
  const container = document.getElementById('execConteudoGrid');
  if (!container) return;

  const lista = Array.isArray(listaMotoristasIdentificados) ? listaMotoristasIdentificados : [];

  let todasCompetencias = [];
  try {
    const respFech = await apiGet({ acao: 'fechamentos' }, true, false);
    todasCompetencias = respFech.competencias_fechadas || [];
  } catch (_) {}

  const anoFiltro = sincronizarOpcoesAnoExecutivo(todasCompetencias);

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="card empty-state">
        <h3>Aguardando dados do período</h3>
        <p>Atualize o painel na aba <strong>1. Ranking &amp; Auditoria</strong> para carregar os indicadores consolidados da diretoria.</p>
      </div>
    `;
    return;
  }

  const porFilial = agruparDesempenhoPorFilial(lista);
  const topProdutividade = [...lista]
    .sort((a, b) => Number(b.km_rodado || 0) - Number(a.km_rodado || 0))
    .slice(0, 5);

  const topAtencao = [...lista]
    .filter((m) => Number(m.km_rodado || 0) >= 100)
    .sort((a, b) => Number(a.pontuacao?.nota_final || 0) - Number(b.pontuacao?.nota_final || 0))
    .slice(0, 5);

  const distFaixas = {
    excelente: lista.filter((m) => Number(m.pontuacao?.nota_final || 0) >= 80).length,
    regular: lista.filter((m) => {
      const n = Number(m.pontuacao?.nota_final || 0);
      return n >= 65 && n < 80;
    }).length,
    atencao: lista.filter((m) => {
      const n = Number(m.pontuacao?.nota_final || 0);
      return n >= 50 && n < 65;
    }).length,
    critico: lista.filter((m) => Number(m.pontuacao?.nota_final || 0) < 50).length
  };
  const totalMot = Math.max(1, lista.length);

  const fechamentosAno = todasCompetencias.filter((c) =>
    String(c.competencia || '').startsWith(`${anoFiltro}-`)
  );

  const mesesLabels = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const mapaMeses = new Map();
  fechamentosAno.forEach((f) => {
    const mesIdx = Number(String(f.competencia).split('-')[1] || 0) - 1;
    if (mesIdx >= 0 && mesIdx < 12) mapaMeses.set(mesIdx, f);
  });

  const barrasAnuaisHtml = mesesLabels
    .map((sigla, idx) => {
      const reg = mapaMeses.get(idx);
      const nota = reg ? Number(reg.nota_media || 0) : 0;
      const alturaPct = reg ? Math.min(100, Math.max(12, nota)) : 0;
      return `
        <div style="display:flex; flex-direction:column; align-items:center; flex:1; gap:6px;">
          <span style="font-size:11px; font-weight:700; color:${reg ? '#0F172A' : '#94A3B8'};">
            ${reg ? fmtNum(nota, 1) : '-'}
          </span>
          <div style="width:100%; max-width:34px; height:110px; background:#F1F5F9; border-radius:6px; display:flex; align-items:flex-end; overflow:hidden; border:1px solid #E2E8F0;">
            ${
              reg
                ? `<div style="width:100%; height:${alturaPct}%; background:linear-gradient(180deg, #1E3A8A, #0284C7); border-radius:4px 4px 0 0;" title="${sigla}/${anoFiltro}: Nota média ${fmtNum(nota, 1)} (${reg.total_elegiveis} elegíveis)"></div>`
                : ''
            }
          </div>
          <span style="font-size:10.5px; font-weight:700; color:#64748B;">${sigla}</span>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <!-- DISTRIBUIÇÃO DA FROTA & EVOLUTIVO ANUAL -->
    <div class="rx-visuals-grid" style="margin-bottom:20px;">
      <div class="card" style="margin-bottom:0;">
        <div class="section-header">
          <div>
            <h3>Distribuição de Performance da Frota</h3>
            <p class="section-desc">Enquadramento dos ${fmtInt(lista.length)} motoristas ativos no filtro atual</p>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:11px;">
          <div>
            <div class="bar-top"><span>Excelente (Nota ≥ 80)</span><strong>${distFaixas.excelente} (${fmtNum((distFaixas.excelente / totalMot) * 100, 0)}%)</strong></div>
            <div class="bar-track"><div class="bar-fill ok" style="width:${(distFaixas.excelente / totalMot) * 100}%"></div></div>
          </div>
          <div>
            <div class="bar-top"><span>Regular (Nota 65 a 79,9)</span><strong>${distFaixas.regular} (${fmtNum((distFaixas.regular / totalMot) * 100, 0)}%)</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:${(distFaixas.regular / totalMot) * 100}%"></div></div>
          </div>
          <div>
            <div class="bar-top"><span>Atenção (Nota 50 a 64,9)</span><strong>${distFaixas.atencao} (${fmtNum((distFaixas.atencao / totalMot) * 100, 0)}%)</strong></div>
            <div class="bar-track"><div class="bar-fill warn" style="width:${(distFaixas.atencao / totalMot) * 100}%"></div></div>
          </div>
          <div>
            <div class="bar-top"><span>Crítico (Abaixo de 50)</span><strong>${distFaixas.critico} (${fmtNum((distFaixas.critico / totalMot) * 100, 0)}%)</strong></div>
            <div class="bar-track"><div class="bar-fill" style="background:#DC2626; width:${(distFaixas.critico / totalMot) * 100}%"></div></div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <div class="section-header">
          <div>
            <h3>Evolução Mensal da Nota Média (${anoFiltro})</h3>
            <p class="section-desc">Competências oficiais consolidadas na aba Fechamento Mensal</p>
          </div>
          <span class="badge-info">${fechamentosAno.length} mês(es) fechado(s)</span>
        </div>
        <div style="display:flex; align-items:flex-end; justify-content:space-between; gap:8px; padding-top:10px;">
          ${barrasAnuaisHtml}
        </div>
      </div>
    </div>

    <!-- PRODUTIVIDADE VS. ATENÇÃO PRIORITÁRIA -->
    <div class="rx-visuals-grid" style="margin-bottom:20px;">
      <div class="card" style="margin-bottom:0;">
        <div class="section-header">
          <div>
            <h3>Top 5 Produtividade (Maior Quilometragem)</h3>
            <p class="section-desc">Condutores com maior rodagem válida auditada no período</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table clickable">
            <thead>
              <tr>
                <th>#</th>
                <th>Motorista</th>
                <th class="num">KM Válido</th>
                <th class="num">Nota</th>
              </tr>
            </thead>
            <tbody>
              ${topProdutividade
                .map((m, i) => {
                  const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');
                  return `
                    <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
                      <td><strong>${i + 1}º</strong></td>
                      <td><strong>${m.nome_motorista}</strong><div class="driver-sub-meta">${formatarMetaMotoristaKmm(m)}</div></td>
                      <td class="num"><strong>${fmtNum(m.km_rodado, 1)} km</strong></td>
                      <td class="num"><span class="nota-badge ${classeNota(m.pontuacao?.nota_final)}">${fmtNum(m.pontuacao?.nota_final, 1)}</span></td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <div class="section-header">
          <div>
            <h3>Foco de Treinamento (Menor Nota ≥ 100 km)</h3>
            <p class="section-desc">Prioridade para orientação prática do instrutor de condução</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table clickable">
            <thead>
              <tr>
                <th>#</th>
                <th>Motorista</th>
                <th class="num">KM Válido</th>
                <th class="num">Nota</th>
              </tr>
            </thead>
            <tbody>
              ${
                topAtencao.length > 0
                  ? topAtencao
                      .map((m, i) => {
                        const matSegura = String(m.matricula_kmm || '').replace(/'/g, '');
                        return `
                          <tr onclick="abrirRaioXDoRanking(${m.id_motorista}, '', ${m.posicao}, '${matSegura}')">
                            <td><strong>${i + 1}º</strong></td>
                            <td><strong>${m.nome_motorista}</strong><div class="driver-sub-meta">${formatarMetaMotoristaKmm(m)}</div></td>
                            <td class="num">${fmtNum(m.km_rodado, 1)} km</td>
                            <td class="num"><span class="nota-badge ${classeNota(m.pontuacao?.nota_final)}">${fmtNum(m.pontuacao?.nota_final, 1)}</span></td>
                          </tr>
                        `;
                      })
                      .join('')
                  : '<tr><td colspan="4" class="empty-cell">Sem motoristas elegíveis para alerta neste recorte.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- RANKING EXECUTIVO POR FILIAL KMM -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3>Desempenho Comparativo por Filial (Unidades KMM)</h3>
          <p class="section-desc">Consolidado de rodagem, faixa verde média, nota dos elegíveis e líder atual de cada unidade</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Filial / Unidade</th>
              <th class="num">Motoristas</th>
              <th class="num">Elegíveis</th>
              <th class="num">KM Auditado</th>
              <th class="num">Fx. Econ. Média</th>
              <th class="num">Embalo Médio</th>
              <th class="num">Nota Média</th>
              <th>Líder da Filial</th>
            </tr>
          </thead>
          <tbody>
            ${porFilial
              .map(
                (f) => `
                <tr>
                  <td><strong>${f.filial}</strong></td>
                  <td class="num">${fmtInt(f.motoristas)}</td>
                  <td class="num">${fmtInt(f.elegiveis)}</td>
                  <td class="num">${fmtNum(f.km_total, 1)} km</td>
                  <td class="num">${fmtNum(f.fx_econ_media, 1)}%</td>
                  <td class="num">${fmtNum(f.embalo_medio, 1)}%</td>
                  <td class="num"><span class="nota-badge ${classeNota(f.nota_media)}">${fmtNum(f.nota_media, 1)}</span></td>
                  <td>${f.campeao ? `<strong>${f.campeao.nome_motorista}</strong> (${fmtNum(f.campeao.pontuacao?.nota_final, 1)})` : '--'}</td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderizarAbaEconomia() {
  const container = document.getElementById('economiaConteudoGrid');
  if (!container) return;

  const lista = Array.isArray(listaMotoristasIdentificados) ? listaMotoristasIdentificados : [];
  const metaKml = Math.max(0.5, Number(document.getElementById('econMetaKml')?.value || 3.5));

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="card empty-state">
        <h3>Aguardando dados de rodagem</h3>
        <p>Atualize o painel na aba <strong>1. Ranking &amp; Auditoria</strong> para calcular o volume de referência e a eficiência por unidade/frota.</p>
      </div>
    `;
    return;
  }

  // Consolida KM auditado e indicadores operacionais por filial (preparado para receber Marca/Modelo KMM)
  const porUnidade = agruparDesempenhoPorFilial(lista).map((u) => {
    const litrosRefMeta = u.km_total / metaKml;
    // Índice técnico de aproveitamento de faixa verde vs. meta de 70%
    const fatorEficiencia = Math.min(1.15, Math.max(0.75, 1 + (u.fx_econ_media - 70) / 250));
    const litrosEstimadosOp = litrosRefMeta / fatorEficiencia;
    const saldoLitros = litrosRefMeta - litrosEstimadosOp;
    return {
      ...u,
      litrosRefMeta,
      litrosEstimadosOp,
      saldoLitros
    };
  });

  const kmTotalGeral = porUnidade.reduce((acc, u) => acc + u.km_total, 0);
  const litrosMetaGeral = kmTotalGeral / metaKml;

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">KM Válido Analisado</span>
        <strong class="kpi-value">${fmtNum(kmTotalGeral, 1)} km</strong>
        <span class="kpi-foot">Rodagem auditada com condutor identificado</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Consumo Base na Meta (${fmtNum(metaKml, 2)} km/l)</span>
        <strong class="kpi-value">${fmtNum(litrosMetaGeral, 0)} L</strong>
        <span class="kpi-foot">Volume teórico de referência operacional</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Integração Cadastro Frota KMM</span>
        <strong class="kpi-value" style="font-size:18px; color:var(--accent);">Pronto p/ Sincronizar</strong>
        <span class="kpi-foot">Próximo passo: Marca, Modelo, Porte e Abastecimentos</span>
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <div>
          <h3>Consumo de Referência &amp; Aproveitamento Operacional por Unidade</h3>
          <p class="section-desc">Base estrutural para cruzamento com Marca/Modelo de veículo e abastecimentos reais do Data Lake KMM</p>
        </div>
        <span class="badge-info">Meta Ref.: ${fmtNum(metaKml, 2)} km/l</span>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Unidade / Filial KMM</th>
              <th class="num">KM Auditado</th>
              <th class="num">Fx. Verde Média</th>
              <th class="num">Embalo Médio</th>
              <th class="num">Volume Ref. Meta (L)</th>
              <th class="num">Eficiência de Giro</th>
            </tr>
          </thead>
          <tbody>
            ${porUnidade
              .map(
                (u) => `
                <tr>
                  <td><strong>${u.filial}</strong></td>
                  <td class="num">${fmtNum(u.km_total, 1)} km</td>
                  <td class="num">${fmtNum(u.fx_econ_media, 1)}%</td>
                  <td class="num">${fmtNum(u.embalo_medio, 1)}%</td>
                  <td class="num"><strong>${fmtNum(u.litrosRefMeta, 1)} L</strong></td>
                  <td class="num">
                    <span class="pill ${u.fx_econ_media >= 70 ? 'pill-ok' : u.fx_econ_media >= 55 ? 'pill-warn' : 'pill-danger'}">
                      ${u.fx_econ_media >= 70 ? 'Dentro da Meta' : 'Oportunidade de Ganho'}
                    </span>
                  </td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
