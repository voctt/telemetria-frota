// ============================================================================
// EXECUTIVA.JS — ABAS 4 E 5 (DIRETORIA): CENTRAL EXECUTIVA & ANÁLISE DE FROTA
// ============================================================================

let cacheUltimaAnaliseFrota = null;

function inicializarExecutiva() {
  document.getElementById('execAnoFiltro')?.addEventListener('change', () => {
    renderizarCentralExecutiva();
  });

  document.getElementById('econMetaKml')?.addEventListener('input', () => {
    renderizarAbaEconomia(false);
  });
}

// ============================================================================
// MOTOR ESTATÍSTICO: WILSON SCORE LOWER BOUND (95% CONFIANÇA, Z = 1.96)
// ============================================================================
function calcularWilsonScore(sucessos, total, z = 1.96) {
  const n = Number(total || 0);
  if (n <= 0) return 0;
  const k = Math.max(0, Math.min(n, Number(sucessos || 0)));
  const p = k / n;
  const z2 = z * z;
  const denominador = 1 + z2 / n;
  const centro = p + z2 / (2 * n);
  const margem = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return Math.max(0, ((centro - margem) / denominador) * 100);
}

function obterPeriodoFiltroExecutiva() {
  const inicioEl = document.getElementById('filtroInicio');
  const fimEl = document.getElementById('filtroFim');
  const hoje = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const inicioMes = `${hoje.slice(0, 8)}01`;

  const inicio = (inicioEl && inicioEl.value) ? inicioEl.value : inicioMes;
  const fim = (fimEl && fimEl.value) ? fimEl.value : hoje;
  return { inicio, fim };
}

function obterMetaFaixaEconomicaAtiva() {
  if (typeof regrasAtivas !== 'undefined' && regrasAtivas && regrasAtivas.meta_faixa_economica_pct != null) {
    return Number(regrasAtivas.meta_faixa_economica_pct);
  }
  return 70;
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
  const notaMinima = (typeof regrasAtivas !== 'undefined' && regrasAtivas?.nota_minima_elegivel != null)
    ? Number(regrasAtivas.nota_minima_elegivel)
    : 70;

  lista.forEach((m) => {
    const filialBruta = String(m.filial_kmm || '').trim();
    const filialNome = filialBruta ? formatarFilialCurta(filialBruta) : 'Sem Filial KMM';

    if (!mapa.has(filialNome)) {
      mapa.set(filialNome, {
        filial: filialNome,
        motoristas: 0,
        elegiveis_km: 0,
        aprovados_nota: 0,
        elegiveis_premiacao: 0,
        km_total: 0,
        soma_nota_elegiveis: 0,
        soma_fx_econ_km: 0,
        soma_embalo_km: 0,
        campeao: null
      });
    }

    const item = mapa.get(filialNome);
    const km = Number(m.km_rodado || 0);
    const nota = Number(m.pontuacao?.nota_final || 0);
    const atingiuKm = Boolean(m.pontuacao?.atingiu_km_minimo);
    const elegivelPremiacao = Boolean(m.pontuacao?.elegivel_premiacao);

    item.motoristas += 1;
    item.km_total += km;
    item.soma_fx_econ_km += Number(m.indicadores?.faixa_economica_pct || 0) * km;
    item.soma_embalo_km += Number(m.indicadores?.embalo_pct || 0) * km;

    if (atingiuKm) {
      item.elegiveis_km += 1;
      item.soma_nota_elegiveis += nota;
      if (nota >= notaMinima) {
        item.aprovados_nota += 1;
      }
    }

    if (elegivelPremiacao) {
      item.elegiveis_premiacao += 1;
      if (!item.campeao || nota > Number(item.campeao.pontuacao?.nota_final || 0)) {
        item.campeao = m;
      }
    }
  });

  return Array.from(mapa.values())
    .map((f) => {
      const notaMedia = f.elegiveis_km > 0 ? f.soma_nota_elegiveis / f.elegiveis_km : 0;
      const taxaAprovacaoPct = f.elegiveis_km > 0 ? (f.aprovados_nota / f.elegiveis_km) * 100 : 0;
      // Wilson Score equilibra a taxa de motoristas acima da nota mínima pelo tamanho da amostra da filial
      const wilsonFilial = calcularWilsonScore(f.aprovados_nota, f.elegiveis_km);

      return {
        filial: f.filial,
        motoristas: f.motoristas,
        elegiveis_km: f.elegiveis_km,
        aprovados_nota: f.aprovados_nota,
        elegiveis: f.elegiveis_premiacao,
        km_total: f.km_total,
        nota_media: notaMedia,
        taxa_aprovacao_pct: taxaAprovacaoPct,
        wilson_score: wilsonFilial,
        fx_econ_media: f.km_total > 0 ? f.soma_fx_econ_km / f.km_total : 0,
        embalo_medio: f.km_total > 0 ? f.soma_embalo_km / f.km_total : 0,
        campeao: f.campeao
      };
    })
    .sort((a, b) => b.wilson_score - a.wilson_score || b.nota_media - a.nota_media || b.km_total - a.km_total);
}

// ============================================================================
// ABA 4: CENTRAL EXECUTIVA
// ============================================================================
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

    <!-- RANKING EXECUTIVO POR FILIAL KMM (COM WILSON SCORE) -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3>Desempenho Comparativo por Filial (Unidades KMM)</h3>
          <p class="section-desc">Ranqueamento estatístico via <strong>Wilson Score (95%)</strong> equilibrando taxa de aprovação e tamanho da equipe por unidade</p>
        </div>
        <span class="badge-info">Ordenado por Wilson Score</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Filial / Unidade</th>
              <th class="num">Equipe / Eleg.</th>
              <th class="num">KM Auditado</th>
              <th class="num">Fx. Econ. Média</th>
              <th class="num">Embalo Médio</th>
              <th class="num">Nota Média</th>
              <th class="num" title="Limite inferior de Wilson (95% confiança) sobre aprovados na meta de nota">Índice Wilson</th>
              <th>Líder da Filial</th>
            </tr>
          </thead>
          <tbody>
            ${porFilial
              .map(
                (f, idx) => `
                <tr>
                  <td><strong>${idx + 1}º</strong></td>
                  <td><strong>${f.filial}</strong></td>
                  <td class="num">${fmtInt(f.motoristas)} <span style="color:#64748B; font-size:11.5px;">(${fmtInt(f.elegiveis)} eleg.)</span></td>
                  <td class="num">${fmtNum(f.km_total, 1)} km</td>
                  <td class="num">${fmtNum(f.fx_econ_media, 1)}%</td>
                  <td class="num">${fmtNum(f.embalo_medio, 1)}%</td>
                  <td class="num"><span class="nota-badge ${classeNota(f.nota_media)}">${fmtNum(f.nota_media, 1)}</span></td>
                  <td class="num">
                    <span class="pill ${f.wilson_score >= 60 ? 'pill-ok' : f.wilson_score >= 35 ? 'pill-warn' : 'pill-danger'}" title="${f.aprovados_nota} de ${f.elegiveis_km} com KM mínimo atingiram a nota de corte (${fmtNum(f.taxa_aprovacao_pct, 1)}% bruto)">
                      ${fmtNum(f.wilson_score, 1)}%
                    </span>
                  </td>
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

// ============================================================================
// ABA 5: FROTA, ECONOMIA & RENDIMENTO POR MARCA/MODELO (VIA ?acao=analise_frota)
// ============================================================================
function calcularIndicadoresVeiculoBruto(v, metaFxEcon) {
  const tempoMov = Number(v.tempo_movimento_seg || 0);
  const tempoParadoLigado = Number(v.tempo_parado_ligado_seg || 0);
  const tempoLigadoTotal = tempoMov + tempoParadoLigado;

  const fxVerdeBase = Number(v.tempo_faixa_verde_total_seg || 0);
  const fxExtraEcon = Number(v.tempo_faixa_verde_econ_sem_inercia_seg || 0);
  const embaloSeg = Number(v.tempo_faixa_verde_econ_inercia_seg || 0);
  const fxVerdeTotalSeg = Math.max(fxVerdeBase, fxExtraEcon + embaloSeg);

  const fxAmarelaComAcel = Number(v.tempo_faixa_amarela_com_acel_seg || 0);
  const fxAmarelaSemAcel = Number(v.tempo_faixa_amarela_sem_acel_seg || 0);

  const fxEconPct = tempoMov > 0 ? (fxVerdeTotalSeg / tempoMov) * 100 : 0;
  const fxExtraEconPct = tempoMov > 0 ? (fxExtraEcon / tempoMov) * 100 : 0;
  const embaloPct = tempoMov > 0 ? (embaloSeg / tempoMov) * 100 : 0;
  const fxAmarelaComAcelPct = tempoMov > 0 ? (fxAmarelaComAcel / tempoMov) * 100 : 0;
  const fxAmarelaSemAcelPct = tempoMov > 0 ? (fxAmarelaSemAcel / tempoMov) * 100 : 0;
  const paradoLigadoPct = tempoLigadoTotal > 0 ? (tempoParadoLigado / tempoLigadoTotal) * 100 : 0;

  const kmRodado = Number(v.km_rodado || 0);
  const kmSemMotorista = Number(v.km_sem_motorista || 0);
  const litrosConsumidos = Number(v.litros_consumidos || 0);
  const kmlReal = (litrosConsumidos > 0 && kmRodado > 0) ? (kmRodado / litrosConsumidos) : 0;

  // Identifica se o veículo possui vínculo validado na frota própria do KMM
  const vinculadoKmm = Boolean(String(v.marca_kmm || '').trim() && String(v.modelo_kmm || '').trim());

  // Veículo é considerado auditável para meta se rodou >= 100 km e possui tempo de movimento válido
  const auditavel = kmRodado >= 100 && tempoMov > 0;
  const abaixoMeta = auditavel && fxEconPct < metaFxEcon;

  return {
    ...v,
    vinculado_kmm: vinculadoKmm,
    placa_exibicao: String(v.placa_kmm || v.placa || 'SEM-PLACA').trim().toUpperCase(),
    marca_exibicao: String(v.marca_kmm || 'NÃO VINCULADO').trim().toUpperCase(),
    modelo_exibicao: String(v.modelo_kmm || 'SEM MODELO KMM').trim().toUpperCase(),
    porte_exibicao: String(v.porte_veiculo || 'NÃO CLASSIFICADO').trim().toUpperCase(),
    filial_alocacao: v.filial_veiculo_kmm ? formatarFilialCurta(v.filial_veiculo_kmm) : 'Sem Filial Frota',
    km_rodado: kmRodado,
    km_sem_motorista: kmSemMotorista,
    litros_consumidos: litrosConsumidos,
    kml_real: kmlReal,
    tempo_movimento_seg: tempoMov,
    tempo_ligado_total_seg: tempoLigadoTotal,
    fx_verde_total_seg: fxVerdeTotalSeg,
    fx_extra_econ_seg: fxExtraEcon,
    embalo_seg: embaloSeg,
    fx_amarela_com_acel_seg: fxAmarelaComAcel,
    fx_amarela_sem_acel_seg: fxAmarelaSemAcel,
    tempo_parado_ligado_seg: tempoParadoLigado,
    fx_econ_pct: fxEconPct,
    fx_extra_econ_pct: fxExtraEconPct,
    embalo_pct: embaloPct,
    fx_amarela_com_acel_pct: fxAmarelaComAcelPct,
    fx_amarela_sem_acel_pct: fxAmarelaSemAcelPct,
    parado_ligado_pct: paradoLigadoPct,
    auditavel,
    abaixo_meta: abaixoMeta
  };
}

function agruparFrotaPorMarcaModelo(veiculosCalculados) {
  const mapa = new Map();

  veiculosCalculados.forEach((v) => {
    const chave = `${v.marca_exibicao}|||${v.modelo_exibicao}|||${v.porte_exibicao}`;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        marca: v.marca_exibicao,
        modelo: v.modelo_exibicao,
        porte: v.porte_exibicao,
        placas_lista: [],
        placas_totais: 0,
        placas_auditaveis: 0,
        placas_abaixo_meta: 0,
        km_rodado: 0,
        km_sem_motorista: 0,
        litros_consumidos: 0,
        tempo_movimento_seg: 0,
        tempo_ligado_total_seg: 0,
        fx_verde_total_seg: 0,
        fx_extra_econ_seg: 0,
        embalo_seg: 0,
        fx_amarela_com_acel_seg: 0,
        tempo_parado_ligado_seg: 0
      });
    }

    const g = mapa.get(chave);
    g.placas_lista.push({
      placa: v.placa_exibicao,
      km: v.km_rodado,
      fx_econ: v.fx_econ_pct,
      filial: v.filial_alocacao
    });
    g.placas_totais += 1;
    if (v.auditavel) g.placas_auditaveis += 1;
    if (v.abaixo_meta) g.placas_abaixo_meta += 1;

    g.km_rodado += v.km_rodado;
    g.km_sem_motorista += v.km_sem_motorista;
    g.litros_consumidos += v.litros_consumidos;
    g.tempo_movimento_seg += v.tempo_movimento_seg;
    g.tempo_ligado_total_seg += v.tempo_ligado_total_seg;
    g.fx_verde_total_seg += v.fx_verde_total_seg;
    g.fx_extra_econ_seg += v.fx_extra_econ_seg;
    g.embalo_seg += v.embalo_seg;
    g.fx_amarela_com_acel_seg += v.fx_amarela_com_acel_seg;
    g.tempo_parado_ligado_seg += v.tempo_parado_ligado_seg;
  });

  return Array.from(mapa.values())
    .map((g) => {
      const fxEconPct = g.tempo_movimento_seg > 0 ? (g.fx_verde_total_seg / g.tempo_movimento_seg) * 100 : 0;
      const fxExtraEconPct = g.tempo_movimento_seg > 0 ? (g.fx_extra_econ_seg / g.tempo_movimento_seg) * 100 : 0;
      const embaloPct = g.tempo_movimento_seg > 0 ? (g.embalo_seg / g.tempo_movimento_seg) * 100 : 0;
      const fxAmarelaAcelPct = g.tempo_movimento_seg > 0 ? (g.fx_amarela_com_acel_seg / g.tempo_movimento_seg) * 100 : 0;
      const paradoLigadoPct = g.tempo_ligado_total_seg > 0 ? (g.tempo_parado_ligado_seg / g.tempo_ligado_total_seg) * 100 : 0;
      const kmlReal = (g.litros_consumidos > 0 && g.km_rodado > 0) ? (g.km_rodado / g.litros_consumidos) : 0;

      // Wilson Score de Criticidade: mede a confiança estatística de que o modelo opera abaixo da meta
      const wilsonCriticidade = calcularWilsonScore(g.placas_abaixo_meta, g.placas_auditaveis);
      const pctAbaixoBruto = g.placas_auditaveis > 0 ? (g.placas_abaixo_meta / g.placas_auditaveis) * 100 : 0;

      // Ordena as placas do grupo por maior KM rodado para o tooltip ficar claro e direto
      const placasOrdenadas = [...g.placas_lista].sort((a, b) => b.km - a.km);
      const tooltipPlacas = placasOrdenadas
        .map((p) => `${p.placa} (${fmtNum(p.km, 0)} km • Fx.Econ ${fmtNum(p.fx_econ, 1)}%)`)
        .join(' | ');

      return {
        ...g,
        placas_ordenadas: placasOrdenadas,
        tooltip_placas: tooltipPlacas,
        fx_econ_pct: fxEconPct,
        fx_extra_econ_pct: fxExtraEconPct,
        embalo_pct: embaloPct,
        fx_amarela_acel_pct: fxAmarelaAcelPct,
        parado_ligado_pct: paradoLigadoPct,
        kml_real: kmlReal,
        wilson_criticidade: wilsonCriticidade,
        pct_abaixo_bruto: pctAbaixoBruto
      };
    })
    .sort((a, b) => b.wilson_criticidade - a.wilson_criticidade || b.km_rodado - a.km_rodado);
}

function filtrarTabelaFrotaExecutiva() {
  renderizarAbaEconomia(false);
}

async function renderizarAbaEconomia(forcarBuscaApi = true) {
  const container = document.getElementById('economiaConteudoGrid');
  if (!container) return;

  const { inicio, fim } = obterPeriodoFiltroExecutiva();
  const metaKml = Math.max(0.5, Number(document.getElementById('econMetaKml')?.value || 3.5));
  const metaFxEcon = obterMetaFaixaEconomicaAtiva();

  // Preserva filtros locais caso o usuário esteja interagindo na própria Aba 5
  const porteSelecionado = document.getElementById('econFiltroPorte')?.value || '';
  const buscaTexto = (document.getElementById('econBuscaModelo')?.value || '').trim().toUpperCase();
  const chkOcultarNaoVinc = document.getElementById('econOcultarNaoVinculados');
  const ocultarNaoVinculados = chkOcultarNaoVinc ? chkOcultarNaoVinc.checked : true;

  let dadosBrutosFrota = null;

  if (
    !forcarBuscaApi &&
    cacheUltimaAnaliseFrota &&
    cacheUltimaAnaliseFrota.inicio === inicio &&
    cacheUltimaAnaliseFrota.fim === fim
  ) {
    dadosBrutosFrota = cacheUltimaAnaliseFrota.veiculos;
  } else {
    container.innerHTML = `
      <div class="card empty-state">
        <h3>Consolidando telemetria bruta da frota (${inicio} a ${fim})...</h3>
        <p>Cruzando tempos de RPM, quilometragem auditada e metadados KMM por Marca e Modelo.</p>
      </div>
    `;
    try {
      const resp = await apiGet({ acao: 'analise_frota', inicio, fim }, true, false);
      dadosBrutosFrota = Array.isArray(resp?.veiculos) ? resp.veiculos : [];
      cacheUltimaAnaliseFrota = {
        inicio,
        fim,
        veiculos: dadosBrutosFrota
      };
    } catch (erro) {
      container.innerHTML = `
        <div class="card empty-state">
          <h3>Falha ao carregar análise de frota</h3>
          <p>${erro?.message || 'Não foi possível consultar ?acao=analise_frota no momento.'}</p>
        </div>
      `;
      return;
    }
  }

  if (!dadosBrutosFrota || dadosBrutosFrota.length === 0) {
    container.innerHTML = `
      <div class="card empty-state">
        <h3>Sem movimentação de frota no período (${inicio} a ${fim})</h3>
        <p>Nenhum veículo registrou rodagem válida entre as datas selecionadas.</p>
      </div>
    `;
    return;
  }

  const todosVeiculos = dadosBrutosFrota.map((v) => calcularIndicadoresVeiculoBruto(v, metaFxEcon));
  const veiculosNaoVinculados = todosVeiculos.filter((v) => !v.vinculado_kmm);
  const tooltipNaoVinculados = veiculosNaoVinculados
    .map((v) => `${v.placa_exibicao} (${fmtNum(v.km_rodado, 1)} km)`)
    .join(' | ');

  // Aplica filtro de frota própria KMM antes de montar as opções e métricas
  const baseFrotaAtiva = ocultarNaoVinculados
    ? todosVeiculos.filter((v) => v.vinculado_kmm)
    : todosVeiculos;

  const portesDisponiveis = Array.from(new Set(baseFrotaAtiva.map((v) => v.porte_exibicao))).sort();

  const veiculosFiltrados = baseFrotaAtiva.filter((v) => {
    if (porteSelecionado && v.porte_exibicao !== porteSelecionado) return false;
    if (buscaTexto) {
      const alvo = `${v.placa_exibicao} ${v.marca_exibicao} ${v.modelo_exibicao} ${v.filial_alocacao}`;
      if (!alvo.includes(buscaTexto)) return false;
    }
    return true;
  });

  const gruposModelo = agruparFrotaPorMarcaModelo(veiculosFiltrados);

  // Totais reais do recorte filtrado
  const kmTotalFrota = veiculosFiltrados.reduce((acc, v) => acc + v.km_rodado, 0);
  const kmSemLoginFrota = veiculosFiltrados.reduce((acc, v) => acc + v.km_sem_motorista, 0);
  const litrosReaisFrota = veiculosFiltrados.reduce((acc, v) => acc + v.litros_consumidos, 0);
  const tempoMovTotal = veiculosFiltrados.reduce((acc, v) => acc + v.tempo_movimento_seg, 0);
  const fxVerdeTotal = veiculosFiltrados.reduce((acc, v) => acc + v.fx_verde_total_seg, 0);
  const fxEconMediaFrota = tempoMovTotal > 0 ? (fxVerdeTotal / tempoMovTotal) * 100 : 0;

  const kmlRealMedioFrota = (litrosReaisFrota > 0 && kmTotalFrota > 0) ? (kmTotalFrota / litrosReaisFrota) : 0;
  const litrosRefMeta = kmTotalFrota / metaKml;
  const placasAbaixoMetaTotal = veiculosFiltrados.filter((v) => v.abaixo_meta).length;
  const placasAuditaveisTotal = veiculosFiltrados.filter((v) => v.auditavel).length;

  container.innerHTML = `
    <!-- KPIs EXECUTIVOS DA FROTA -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">KM Auditado da Frota</span>
        <strong class="kpi-value">${fmtNum(kmTotalFrota, 1)} km</strong>
        <span class="kpi-foot">${fmtInt(veiculosFiltrados.length)} veículos no recorte (${inicio} a ${fim})</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Faixa Econômica Média (Frota)</span>
        <strong class="kpi-value" style="color:${fxEconMediaFrota >= metaFxEcon ? '#15803D' : '#B45309'};">${fmtNum(fxEconMediaFrota, 1)}%</strong>
        <span class="kpi-foot">Meta atual: ≥ ${fmtNum(metaFxEcon, 0)}% | ${placasAbaixoMetaTotal}/${placasAuditaveisTotal} placas abaixo</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">${litrosReaisFrota > 0 ? 'Consumo Real Telemetria (CAN)' : 'Volume Ref. na Meta (' + fmtNum(metaKml, 2) + ' km/l)'}</span>
        <strong class="kpi-value">${litrosReaisFrota > 0 ? fmtNum(litrosReaisFrota, 0) + ' L' : fmtNum(litrosRefMeta, 0) + ' L'}</strong>
        <span class="kpi-foot">${litrosReaisFrota > 0 ? 'Média real medida: ' + fmtNum(kmlRealMedioFrota, 2) + ' km/l' : 'Aguardando leitura CAN/abastecimentos KMM'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">KM Sem Motorista Logado</span>
        <strong class="kpi-value" style="color:${kmSemLoginFrota > 0 ? '#DC2626' : '#0F172A'};">${fmtNum(kmSemLoginFrota, 1)} km</strong>
        <span class="kpi-foot">${kmTotalFrota > 0 ? fmtNum((kmSemLoginFrota / kmTotalFrota) * 100, 1) : '0,0'}% da rodagem total sem login</span>
      </div>
    </div>

    <!-- MATRIZ DE RENDIMENTO POR MARCA & MODELO (WILSON SCORE) -->
    <div class="card" style="margin-bottom:20px;">
      <div class="section-header" style="flex-wrap:wrap; gap:12px;">
        <div>
          <h3>Rendimento Técnico por Marca &amp; Modelo (Cadastro KMM)</h3>
          <p class="section-desc">
            Indicadores ponderados pelo tempo real de condução. Passe o mouse sobre o <strong>número de placas</strong> para ver as placas de cada modelo.
          </p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          ${
            veiculosNaoVinculados.length > 0
              ? `<label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:600; color:#475569; background:#F8FAFC; border:1px solid #CBD5E1; padding:6px 10px; border-radius:8px; cursor:pointer;" title="Placas fora da frota própria KMM (possíveis terceiros): ${tooltipNaoVinculados}">
                  <input type="checkbox" id="econOcultarNaoVinculados" ${ocultarNaoVinculados ? 'checked' : ''} onchange="filtrarTabelaFrotaExecutiva()" />
                  <span>Ocultar não vinculados KMM (${veiculosNaoVinculados.length})</span>
                </label>`
              : ''
          }
          <select id="econFiltroPorte" onchange="filtrarTabelaFrotaExecutiva()" style="min-width:165px;">
            <option value="">Todos os Portes</option>
            ${portesDisponiveis
              .map((p) => `<option value="${p}" ${porteSelecionado === p ? 'selected' : ''}>${p}</option>`)
              .join('')}
          </select>
          <input
            type="text"
            id="econBuscaModelo"
            value="${buscaTexto}"
            oninput="filtrarTabelaFrotaExecutiva()"
            placeholder="Filtrar marca, modelo ou placa..."
            style="min-width:220px;"
          />
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Marca / Modelo KMM</th>
              <th>Porte</th>
              <th class="num">Placas</th>
              <th class="num">KM Auditado</th>
              <th class="num">Fx. Econômica</th>
              <th class="num">Extra Econ.</th>
              <th class="num">Embalo</th>
              <th class="num">Amarela c/ Acel.</th>
              <th class="num">Abaixo Meta</th>
              <th class="num" title="Índice inferior de Wilson (95% confiança) para criticidade da frota do modelo">Wilson Criticidade</th>
              <th class="num">Litros / km/l</th>
            </tr>
          </thead>
          <tbody>
            ${
              gruposModelo.length > 0
                ? gruposModelo
                    .map((g) => {
                      const classeWilson =
                        g.wilson_criticidade >= 45
                          ? 'pill-danger'
                          : g.wilson_criticidade >= 20
                            ? 'pill-warn'
                            : 'pill-ok';

                      const consumoTexto =
                        g.litros_consumidos > 0
                          ? `<strong>${fmtNum(g.litros_consumidos, 0)} L</strong><div class="driver-sub-meta">${fmtNum(g.kml_real, 2)} km/l</div>`
                          : `<span style="color:#64748B;">--</span>`;

                      const tooltipSeguro = g.tooltip_placas.replace(/"/g, '&quot;');

                      return `
                        <tr>
                          <td title="Placas neste grupo: ${tooltipSeguro}">
                            <strong>${g.marca}</strong>
                            <div class="driver-sub-meta">${g.modelo}</div>
                          </td>
                          <td><span class="badge-info">${g.porte}</span></td>
                          <td class="num" title="Placas neste grupo: ${tooltipSeguro}">
                            <span style="display:inline-block; padding:2px 8px; border-radius:999px; background:#F1F5F9; border:1px solid #CBD5E1; font-weight:700; cursor:help;">
                              ${fmtInt(g.placas_totais)}
                            </span>
                          </td>
                          <td class="num">${fmtNum(g.km_rodado, 1)} km</td>
                          <td class="num">
                            <strong style="color:${g.fx_econ_pct >= metaFxEcon ? '#15803D' : '#DC2626'};">
                              ${fmtNum(g.fx_econ_pct, 1)}%
                            </strong>
                          </td>
                          <td class="num">${fmtNum(g.fx_extra_econ_pct, 1)}%</td>
                          <td class="num">${fmtNum(g.embalo_pct, 1)}%</td>
                          <td class="num" style="color:${g.fx_amarela_acel_pct > 1 ? '#DC2626' : '#0F172A'};">
                            ${fmtNum(g.fx_amarela_acel_pct, 2)}%
                          </td>
                          <td class="num">
                            ${g.placas_abaixo_meta}/${g.placas_auditaveis}
                            <span style="color:#64748B; font-size:11px;">(${fmtNum(g.pct_abaixo_bruto, 0)}%)</span>
                          </td>
                          <td class="num">
                            <span class="pill ${classeWilson}" title="Limite inferior de Wilson (95%) para placas abaixo de ${fmtNum(metaFxEcon, 0)}% na Faixa Econômica">
                              ${fmtNum(g.wilson_criticidade, 1)}%
                            </span>
                          </td>
                          <td class="num">${consumoTexto}</td>
                        </tr>
                      `;
                    })
                    .join('')
                : '<tr><td colspan="11" class="empty-cell">Nenhum modelo encontrado para o filtro aplicado.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- DETALHAMENTO INDIVIDUAL POR PLACA (TOP 25 MAIOR RODAGEM NO RECORTE) -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3>Desempenho Individual por Veículo (Top 25 Maior Rodagem)</h3>
          <p class="section-desc">Clique na placa para abrir o Raio-X técnico do equipamento no período</p>
        </div>
        <span class="badge-info">Exibindo até 25 de ${fmtInt(veiculosFiltrados.length)} veículos</span>
      </div>
      <div class="table-wrap">
        <table class="data-table clickable">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Marca / Modelo</th>
              <th>Porte</th>
              <th>Filial Alocação</th>
              <th class="num">KM Auditado</th>
              <th class="num">KM s/ Login</th>
              <th class="num">Fx. Econômica</th>
              <th class="num">Embalo</th>
              <th class="num">Amarela c/ Acel.</th>
            </tr>
          </thead>
          <tbody>
            ${[...veiculosFiltrados]
              .sort((a, b) => b.km_rodado - a.km_rodado)
              .slice(0, 25)
              .map(
                (v) => `
                <tr onclick="abrirRaioXDoRanking(0, '${v.placa_exibicao.replace(/'/g, '')}', 0, '')">
                  <td><strong>${v.placa_exibicao}</strong></td>
                  <td>${v.marca_exibicao} <span style="color:#64748B;">${v.modelo_exibicao}</span></td>
                  <td><span class="badge-info">${v.porte_exibicao}</span></td>
                  <td>${v.filial_alocacao}</td>
                  <td class="num"><strong>${fmtNum(v.km_rodado, 1)} km</strong></td>
                  <td class="num" style="color:${v.km_sem_motorista > 5 ? '#DC2626' : '#64748B'};">${fmtNum(v.km_sem_motorista, 1)} km</td>
                  <td class="num"><strong style="color:${v.fx_econ_pct >= metaFxEcon ? '#15803D' : '#DC2626'};">${fmtNum(v.fx_econ_pct, 1)}%</strong></td>
                  <td class="num">${fmtNum(v.embalo_pct, 1)}%</td>
                  <td class="num">${fmtNum(v.fx_amarela_acel_pct, 2)}%</td>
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
