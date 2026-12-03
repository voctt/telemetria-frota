// ============================================================================
// PARAMETROS.JS — ABA 6: PARAMETRIZAÇÃO POR PERFIL (DISTRIBUIÇÃO VS. TRANSFERÊNCIA)
// ============================================================================

let rascunhoPerfisRegra = {
  DISTRIBUICAO: null,
  TRANSFERENCIA: null
};
let perfilAtivoEdicao = 'DISTRIBUICAO';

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

  document.querySelectorAll('#paramPerfilSwitcher .perfil-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const novoPerfil = btn.dataset.perfil || 'DISTRIBUICAO';
      if (novoPerfil === perfilAtivoEdicao) return;
      capturarFormularioParaPerfilAtual();
      perfilAtivoEdicao = novoPerfil;
      document.querySelectorAll('#paramPerfilSwitcher .perfil-tab-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      preencherFormularioComPerfil(perfilAtivoEdicao);
    });
  });

  const form = document.getElementById('formRegra');
  if (form) {
    form.addEventListener('submit', salvarNovaRegra);
  }
}

function capturarFormularioParaPerfilAtual() {
  const atual = rascunhoPerfisRegra[perfilAtivoEdicao] || {};
  const metaAmarelaCom = Number(document.getElementById('paramMetaAmarelaComAcel')?.value ?? 1);
  const pesoAmarelaCom = Number(document.getElementById('paramPesoAmarelaComAcel')?.value ?? 10);
  const metaAmarelaSem = Number(document.getElementById('paramMetaAmarelaSemAcel')?.value ?? 3);
  const pesoAmarelaSem = Number(document.getElementById('paramPesoAmarelaSemAcel')?.value ?? 5);

  rascunhoPerfisRegra[perfilAtivoEdicao] = normalizarObjetoRegra({
    ...atual,
    distancia_minima_km: Number(document.getElementById('paramDistMin')?.value ?? 500),
    nota_minima: Number(document.getElementById('paramNotaMin')?.value ?? 50),
    pontos_premiacao_max: Number(document.getElementById('paramPontosMax')?.value ?? 1000),
    meta_faixa_economica_pct: Number(document.getElementById('paramMetaFxEcon')?.value ?? 70),
    peso_faixa_economica: Number(document.getElementById('paramPesoFxEcon')?.value ?? 35),
    meta_embalo_pct: Number(document.getElementById('paramMetaEmbalo')?.value ?? 35),
    peso_embalo: Number(document.getElementById('paramPesoEmbalo')?.value ?? 20),
    meta_extra_economica_pct: Number(document.getElementById('paramMetaExtraEcon')?.value ?? 40),
    peso_extra_economica: Number(document.getElementById('paramPesoExtraEcon')?.value ?? 20),
    meta_faixa_amarela_com_acel_max_pct: metaAmarelaCom,
    peso_faixa_amarela_com_acel: pesoAmarelaCom,
    meta_faixa_amarela_sem_acel_max_pct: metaAmarelaSem,
    peso_faixa_amarela_sem_acel: pesoAmarelaSem,
    meta_parado_ligado_max_pct: Number(document.getElementById('paramMetaParado')?.value ?? 10),
    peso_parado_ligado: Number(document.getElementById('paramPesoParado')?.value ?? 10),
    limite_excesso_velocidade: Number(document.getElementById('paramLimVel')?.value ?? 10),
    desconto_excesso_velocidade: Number(document.getElementById('paramDescVel')?.value ?? 10),
    limite_freada_brusca: Number(document.getElementById('paramLimFreada')?.value ?? 5),
    desconto_freada_brusca: Number(document.getElementById('paramDescFreada')?.value ?? 5),
    limite_aceleracao_brusca: Number(document.getElementById('paramLimAcel')?.value ?? 5),
    desconto_aceleracao_brusca: Number(document.getElementById('paramDescAcel')?.value ?? 5)
  });
}

function preencherFormularioComPerfil(perfil) {
  const reg = rascunhoPerfisRegra[perfil] || normalizarObjetoRegra();
  const isTransf = perfil === 'TRANSFERENCIA';
  const nomePerfil = isTransf ? 'Transferência (Carreta)' : 'Distribuição (Truck / 3/4)';

  const lblDist = document.getElementById('lblParamDistMin');
  const lblNota = document.getElementById('lblParamNotaMin');
  const lblPts = document.getElementById('lblParamPontosMax');
  const titPilares = document.getElementById('tituloPilaresPerfil');
  const titEventos = document.getElementById('tituloEventosPerfil');
  const lblSomaPerfil = document.getElementById('nomePerfilSomaLabel');

  if (lblDist) lblDist.textContent = `Distância Mínima (KM) — ${isTransf ? 'Transferência' : 'Distribuição'}`;
  if (lblNota) lblNota.textContent = `Nota Mínima de Corte — ${isTransf ? 'Transferência' : 'Distribuição'}`;
  if (lblPts) lblPts.textContent = `Pontuação Máxima — ${isTransf ? 'Transferência' : 'Distribuição'}`;
  if (titPilares) titPilares.textContent = `2. Metas de Condução e Pesos — ${nomePerfil} (Soma = 100 pts)`;
  if (titEventos) titEventos.textContent = `3. Tolerância e Descontos por Eventos de Risco — ${nomePerfil}`;
  if (lblSomaPerfil) lblSomaPerfil.textContent = isTransf ? 'Transferência' : 'Distribuição';

  document.getElementById('paramDistMin').value = reg.distancia_minima_km;
  document.getElementById('paramNotaMin').value = reg.nota_minima;
  document.getElementById('paramPontosMax').value = reg.pontos_premiacao_max;

  document.getElementById('paramMetaFxEcon').value = reg.meta_faixa_economica_pct;
  document.getElementById('paramPesoFxEcon').value = reg.peso_faixa_economica;
  document.getElementById('paramMetaEmbalo').value = reg.meta_embalo_pct;
  document.getElementById('paramPesoEmbalo').value = reg.peso_embalo;
  document.getElementById('paramMetaExtraEcon').value = reg.meta_extra_economica_pct;
  document.getElementById('paramPesoExtraEcon').value = reg.peso_extra_economica;

  document.getElementById('paramMetaAmarelaComAcel').value = reg.meta_faixa_amarela_com_acel_max_pct;
  document.getElementById('paramPesoAmarelaComAcel').value = reg.peso_faixa_amarela_com_acel;
  document.getElementById('paramMetaAmarelaSemAcel').value = reg.meta_faixa_amarela_sem_acel_max_pct;
  document.getElementById('paramPesoAmarelaSemAcel').value = reg.peso_faixa_amarela_sem_acel;

  document.getElementById('paramMetaParado').value = reg.meta_parado_ligado_max_pct;
  document.getElementById('paramPesoParado').value = reg.peso_parado_ligado;

  document.getElementById('paramLimVel').value = reg.limite_excesso_velocidade;
  document.getElementById('paramDescVel').value = reg.desconto_excesso_velocidade;
  document.getElementById('paramLimFreada').value = reg.limite_freada_brusca;
  document.getElementById('paramDescFreada').value = reg.desconto_freada_brusca;
  document.getElementById('paramLimAcel').value = reg.limite_aceleracao_brusca;
  document.getElementById('paramDescAcel').value = reg.desconto_aceleracao_brusca;

  atualizarSomaPesos();
}

function renderizarCardsResumoPerfis(perfis) {
  const grid = document.getElementById('resumoPerfisRegraGrid');
  if (!grid) return;

  const blocos = [
    {
      chave: 'DISTRIBUICAO',
      titulo: '🚚 Perfil Distribuição (Truck / Toco / 3/4)',
      badge: 'Operação Regional & Urbana',
      classe: ''
    },
    {
      chave: 'TRANSFERENCIA',
      titulo: '🚛 Perfil Transferência (Carreta / Cavalo Mec.)',
      badge: perfis.possui_config_transferencia ? 'Régua Específica Ativa' : 'Herdando Base (Configure abaixo)',
      classe: 'transf'
    }
  ];

  grid.innerHTML = blocos
    .map((b) => {
      const r = perfis[b.chave];
      if (!r) return '';
      return `
        <div class="param-perfil-summary-card ${b.classe}">
          <div class="param-perfil-summary-head">
            <strong>${b.titulo}</strong>
            <span class="badge-info">${b.badge}</span>
          </div>
          <div class="param-perfil-kpis">
            <div class="param-perfil-kpi">
              <span>Distância Mínima</span>
              <strong>${fmtInt(r.distancia_minima_km)} km</strong>
            </div>
            <div class="param-perfil-kpi">
              <span>Nota de Corte</span>
              <strong>${fmtNum(r.nota_minima, 1)} pts</strong>
            </div>
            <div class="param-perfil-kpi">
              <span>Premiação Máx.</span>
              <strong>${fmtInt(r.pontos_premiacao_max)} pts</strong>
            </div>
          </div>
          <div class="param-perfil-metas-list">
            <div><span>Fx. Econômica Total:</span><strong>≥ ${fmtNum(r.meta_faixa_economica_pct, 1)}% (${fmtNum(r.peso_faixa_economica, 0)} pts)</strong></div>
            <div><span>Extra Econômica (1º ⅓):</span><strong>≥ ${fmtNum(r.meta_extra_economica_pct, 1)}% (${fmtNum(r.peso_extra_economica, 0)} pts)</strong></div>
            <div><span>Aproveit. Embalo:</span><strong>≥ ${fmtNum(r.meta_embalo_pct, 1)}% (${fmtNum(r.peso_embalo, 0)} pts)</strong></div>
            <div><span>Amarela c/ Acel.:</span><strong>≤ ${fmtNum(r.meta_faixa_amarela_com_acel_max_pct, 1)}% (${fmtNum(r.peso_faixa_amarela_com_acel, 0)} pts)</strong></div>
            <div><span>Amarela s/ Acel. (Freio):</span><strong>≤ ${fmtNum(r.meta_faixa_amarela_sem_acel_max_pct, 1)}% (${fmtNum(r.peso_faixa_amarela_sem_acel, 0)} pts)</strong></div>
            <div><span>Parado e Ligado:</span><strong>≤ ${fmtNum(r.meta_parado_ligado_max_pct, 1)}% (${fmtNum(r.peso_parado_ligado, 0)} pts)</strong></div>
          </div>
        </div>
      `;
    })
    .join('');
}

async function carregarRegras(forcarAtualizacao = false) {
  try {
    const perfis = await carregarRegrasPorPerfilGlobais(forcarAtualizacao);
    const dist = perfis.DISTRIBUICAO;
    const transf = perfis.TRANSFERENCIA;
    const hist = perfis.historico_regras || [];

    rascunhoPerfisRegra = {
      DISTRIBUICAO: normalizarObjetoRegra(dist),
      TRANSFERENCIA: normalizarObjetoRegra(transf)
    };

    renderizarCardsResumoPerfis(perfis);

    if (dist) {
      document.getElementById('badgeRegraAtivaParam').textContent =
        `Regra Ativa: ${perfis.nome_regra_limpo} (desde ${dist.vigencia_inicio})`;

      const datas = obterDatasMesAtual();
      document.getElementById('paramNome').value = `${perfis.nome_regra_limpo} (Revisão)`;
      document.getElementById('paramVigencia').value = datas.fim;

      preencherFormularioComPerfil(perfilAtivoEdicao);
    }

    document.getElementById('tbodyHistoricoRegras').innerHTML = hist
      .map((r) => {
        const pHist = r.perfis || extrairRegrasPorPerfil(r);
        const kmDist = fmtInt(pHist.DISTRIBUICAO.distancia_minima_km);
        const kmTransf = fmtInt(pHist.TRANSFERENCIA.distancia_minima_km);
        return `
          <tr>
            <td>#${r.id_regra}</td>
            <td><strong>${pHist.nome_regra_limpo}</strong></td>
            <td>${r.vigencia_inicio}</td>
            <td>${r.vigencia_fim || '<span class="pill pill-ok">Vigente Atual</span>'}</td>
            <td class="num">${kmDist} / ${kmTransf} km</td>
            <td class="num">${fmtNum(pHist.DISTRIBUICAO.nota_minima, 1)} / ${fmtNum(pHist.TRANSFERENCIA.nota_minima, 1)}</td>
            <td class="num">${fmtInt(pHist.DISTRIBUICAO.pontos_premiacao_max)} pts</td>
          </tr>
        `;
      })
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

  capturarFormularioParaPerfilAtual();

  const dist = rascunhoPerfisRegra.DISTRIBUICAO;
  const transf = rascunhoPerfisRegra.TRANSFERENCIA;
  const nomeBase = String(document.getElementById('paramNome').value || '')
    .split(MARCADOR_REGRA_TRANSF)[0]
    .trim();

  const blocoTransferenciaCompacto = {
    distancia_minima_km: transf.distancia_minima_km,
    nota_minima: transf.nota_minima,
    pontos_premiacao_max: transf.pontos_premiacao_max,
    meta_faixa_economica_pct: transf.meta_faixa_economica_pct,
    peso_faixa_economica: transf.peso_faixa_economica,
    meta_embalo_pct: transf.meta_embalo_pct,
    peso_embalo: transf.peso_embalo,
    meta_extra_economica_pct: transf.meta_extra_economica_pct,
    peso_extra_economica: transf.peso_extra_economica,
    meta_faixa_amarela_com_acel_max_pct: transf.meta_faixa_amarela_com_acel_max_pct,
    peso_faixa_amarela_com_acel: transf.peso_faixa_amarela_com_acel,
    meta_faixa_amarela_sem_acel_max_pct: transf.meta_faixa_amarela_sem_acel_max_pct,
    peso_faixa_amarela_sem_acel: transf.peso_faixa_amarela_sem_acel,
    meta_parado_ligado_max_pct: transf.meta_parado_ligado_max_pct,
    peso_parado_ligado: transf.peso_parado_ligado,
    limite_excesso_velocidade: transf.limite_excesso_velocidade,
    desconto_excesso_velocidade: transf.desconto_excesso_velocidade,
    limite_freada_brusca: transf.limite_freada_brusca,
    desconto_freada_brusca: transf.desconto_freada_brusca,
    limite_aceleracao_brusca: transf.limite_aceleracao_brusca,
    desconto_aceleracao_brusca: transf.desconto_aceleracao_brusca
  };

  const payload = {
    nome_regra: `${nomeBase} ${MARCADOR_REGRA_TRANSF}${JSON.stringify(blocoTransferenciaCompacto)}`,
    vigencia_inicio: document.getElementById('paramVigencia').value,
    distancia_minima_km: dist.distancia_minima_km,
    nota_minima: dist.nota_minima,
    pontos_premiacao_max: dist.pontos_premiacao_max,
    meta_faixa_economica_pct: dist.meta_faixa_economica_pct,
    peso_faixa_economica: dist.peso_faixa_economica,
    meta_embalo_pct: dist.meta_embalo_pct,
    peso_embalo: dist.peso_embalo,
    meta_extra_economica_pct: dist.meta_extra_economica_pct,
    peso_extra_economica: dist.peso_extra_economica,
    meta_faixa_amarela_max_pct:
      dist.meta_faixa_amarela_com_acel_max_pct + dist.meta_faixa_amarela_sem_acel_max_pct,
    peso_faixa_amarela:
      dist.peso_faixa_amarela_com_acel + dist.peso_faixa_amarela_sem_acel,
    meta_faixa_amarela_com_acel_max_pct: dist.meta_faixa_amarela_com_acel_max_pct,
    peso_faixa_amarela_com_acel: dist.peso_faixa_amarela_com_acel,
    meta_faixa_amarela_sem_acel_max_pct: dist.meta_faixa_amarela_sem_acel_max_pct,
    peso_faixa_amarela_sem_acel: dist.peso_faixa_amarela_sem_acel,
    meta_parado_ligado_max_pct: dist.meta_parado_ligado_max_pct,
    peso_parado_ligado: dist.peso_parado_ligado,
    limite_excesso_velocidade: dist.limite_excesso_velocidade,
    desconto_excesso_velocidade: dist.desconto_excesso_velocidade,
    limite_freada_brusca: dist.limite_freada_brusca,
    desconto_freada_brusca: dist.desconto_freada_brusca,
    limite_aceleracao_brusca: dist.limite_aceleracao_brusca,
    desconto_aceleracao_brusca: dist.desconto_aceleracao_brusca
  };

  try {
    await apiPost('salvar_regra', payload);
    mostrarToast('Nova régua (Distribuição + Transferência) salva e ativada!');
    await carregarRegras(true);
    if (typeof carregarRanking === 'function') {
      await carregarRanking(true);
    }
  } catch (err) {
    mostrarToast(`Erro ao salvar régua: ${err.message}`);
  }
}
