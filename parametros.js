// ============================================================================
// PARAMETROS.JS — ABA 6: PARAMETRIZAÇÃO POR PERFIL (DISTRIBUIÇÃO VS. TRANSFERÊNCIA)
// ============================================================================

let rascunhoPerfisRegra = {
  DISTRIBUICAO: null,
  TRANSFERENCIA: null
};
let perfilAtivoEdicao = 'DISTRIBUICAO';
let listaHistoricoRegrasCache = [];
let competenciasFechadasCache = [];
let reguaAtivaGlobalCache = null;

const PILARES_SLIDER_CONFIG = [
  {
    chave: 'fxEcon',
    metaInputId: 'paramMetaFxEcon',
    metaRangeId: 'rangeMetaFxEcon',
    metaTipo: 'green',
    pesoInputId: 'paramPesoFxEcon',
    pesoRangeId: 'rangePesoFxEcon',
    cor: '#16A34A'
  },
  {
    chave: 'embalo',
    metaInputId: 'paramMetaEmbalo',
    metaRangeId: 'rangeMetaEmbalo',
    metaTipo: 'green',
    pesoInputId: 'paramPesoEmbalo',
    pesoRangeId: 'rangePesoEmbalo',
    cor: '#0284C7'
  },
  {
    chave: 'extraEcon',
    metaInputId: 'paramMetaExtraEcon',
    metaRangeId: 'rangeMetaExtraEcon',
    metaTipo: 'green',
    pesoInputId: 'paramPesoExtraEcon',
    pesoRangeId: 'rangePesoExtraEcon',
    cor: '#0D9488'
  },
  {
    chave: 'amarelaComAcel',
    metaInputId: 'paramMetaAmarelaComAcel',
    metaRangeId: 'rangeMetaAmarelaComAcel',
    metaTipo: 'amber',
    pesoInputId: 'paramPesoAmarelaComAcel',
    pesoRangeId: 'rangePesoAmarelaComAcel',
    cor: '#F59E0B'
  },
  {
    chave: 'amarelaSemAcel',
    metaInputId: 'paramMetaAmarelaSemAcel',
    metaRangeId: 'rangeMetaAmarelaSemAcel',
    metaTipo: 'amber',
    pesoInputId: 'paramPesoAmarelaSemAcel',
    pesoRangeId: 'rangePesoAmarelaSemAcel',
    cor: '#6366F1'
  },
  {
    chave: 'parado',
    metaInputId: 'paramMetaParado',
    metaRangeId: 'rangeMetaParado',
    metaTipo: 'amber',
    pesoInputId: 'paramPesoParado',
    pesoRangeId: 'rangePesoParado',
    cor: '#64748B'
  }
];

const EVENTOS_SLIDER_CONFIG = [
  {
    chave: 'vel',
    limInputId: 'paramLimVel',
    limRangeId: 'rangeLimVel',
    descInputId: 'paramDescVel',
    descRangeId: 'rangeDescVel'
  },
  {
    chave: 'freada',
    limInputId: 'paramLimFreada',
    limRangeId: 'rangeLimFreada',
    descInputId: 'paramDescFreada',
    descRangeId: 'rangeDescFreada'
  },
  {
    chave: 'acel',
    limInputId: 'paramLimAcel',
    limRangeId: 'rangeLimAcel',
    descInputId: 'paramDescAcel',
    descRangeId: 'rangeDescAcel'
  }
];

function inicializarParametros() {
  PILARES_SLIDER_CONFIG.forEach((pilar) => {
    const metaInput = document.getElementById(pilar.metaInputId);
    const metaRange = document.getElementById(pilar.metaRangeId);
    const pesoInput = document.getElementById(pilar.pesoInputId);
    const pesoRange = document.getElementById(pilar.pesoRangeId);

    // Sincronia Meta (%): Range -> Number
    if (metaRange && metaInput) {
      metaRange.addEventListener('input', () => {
        metaInput.value = metaRange.value;
        atualizarVisualControlesPilares();
      });

      // Sincronia Meta (%): Number -> Range
      metaInput.addEventListener('input', () => {
        const val = Math.max(0, Math.min(100, Number(metaInput.value || 0)));
        const maxRange = Number(metaRange.max || 100);
        metaRange.value = String(Math.min(val, maxRange));
        atualizarVisualControlesPilares();
      });
    }

    // Sincronia Peso (pts): Range -> Number com trava física no saldo disponível de 100 pts
    if (pesoRange && pesoInput) {
      pesoRange.addEventListener('input', () => {
        const somaOutros = calcularSomaOutrosPilares(pilar.pesoInputId);
        const maxPermitido = Math.max(0, Math.round((100 - somaOutros) * 10) / 10);
        let desejado = Number(pesoRange.value || 0);

        if (desejado > maxPermitido) {
          desejado = maxPermitido;
          pesoRange.value = String(desejado);
        }

        pesoInput.value = String(desejado);
        atualizarSomaPesos();
      });

      // Sincronia Peso (pts): Number -> Range (aceita digitação acima de 100 e sinaliza alerta em vermelho)
      pesoInput.addEventListener('input', () => {
        const val = Math.max(0, Number(pesoInput.value || 0));
        pesoRange.value = String(Math.min(val, 100));
        atualizarSomaPesos();
      });
    }
  });

  // Sincronia dos Sliders do Bloco 3 (Tolerância e Descontos por Eventos de Risco)
  EVENTOS_SLIDER_CONFIG.forEach((ev) => {
    const limInput = document.getElementById(ev.limInputId);
    const limRange = document.getElementById(ev.limRangeId);
    const descInput = document.getElementById(ev.descInputId);
    const descRange = document.getElementById(ev.descRangeId);

    if (limRange && limInput) {
      limRange.addEventListener('input', () => {
        limInput.value = limRange.value;
        atualizarVisualControlesEventos();
      });

      limInput.addEventListener('input', () => {
        const val = Math.max(0, Number(limInput.value || 0));
        const maxRange = Number(limRange.max || 30);
        limRange.value = String(Math.min(val, maxRange));
        atualizarVisualControlesEventos();
      });
    }

    if (descRange && descInput) {
      descRange.addEventListener('input', () => {
        descInput.value = descRange.value;
        atualizarVisualControlesEventos();
      });

      descInput.addEventListener('input', () => {
        const val = Math.max(0, Number(descInput.value || 0));
        const maxRange = Number(descRange.max || 30);
        descRange.value = String(Math.min(val, maxRange));
        atualizarVisualControlesEventos();
      });
    }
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

  const btnCancelar = document.getElementById('btnCancelarEdicaoRegra');
  if (btnCancelar) {
    btnCancelar.addEventListener('click', () => {
      sairModoEdicaoRegra();
      mostrarToast('Edição cancelada. Formulário pronto para nova versão.');
    });
  }

  const form = document.getElementById('formRegra');
  if (form) {
    form.addEventListener('submit', salvarOuAtualizarRegra);
  }

  atualizarSomaPesos();
  atualizarVisualControlesEventos();
}

function calcularSomaOutrosPilares(pesoInputIdIgnorado) {
  let soma = 0;
  PILARES_SLIDER_CONFIG.forEach((p) => {
    if (p.pesoInputId === pesoInputIdIgnorado) return;
    soma += Number(document.getElementById(p.pesoInputId)?.value || 0);
  });
  return Math.round(soma * 100) / 100;
}

function pintarTrilhoSimples(rangeEl, corAtiva) {
  if (!rangeEl) return;
  const min = Number(rangeEl.min || 0);
  const max = Number(rangeEl.max || 100);
  const val = Math.max(min, Math.min(max, Number(rangeEl.value || 0)));
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  rangeEl.style.background = `linear-gradient(to right, ${corAtiva} 0%, ${corAtiva} ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`;
}

function pintarTrilhoMeta(rangeEl, tipo) {
  const corAtiva = tipo === 'amber' ? '#D97706' : '#16A34A';
  pintarTrilhoSimples(rangeEl, corAtiva);
}

function pintarTrilhoPeso(rangeEl, valorAtual, maxPermitido, estourouGlobal) {
  if (!rangeEl) return;
  const pctAtual = Math.max(0, Math.min(100, valorAtual));
  const pctTeto = Math.max(pctAtual, Math.min(100, maxPermitido));
  const corBarra = estourouGlobal && valorAtual > maxPermitido ? '#DC2626' : '#0284C7';

  if (pctTeto < 100) {
    rangeEl.style.background = `linear-gradient(to right,
      ${corBarra} 0%,
      ${corBarra} ${pctAtual}%,
      #E2E8F0 ${pctAtual}%,
      #E2E8F0 ${pctTeto}%,
      #FEE2E2 ${pctTeto}%,
      #FEE2E2 100%)`;
  } else {
    rangeEl.style.background = `linear-gradient(to right,
      ${corBarra} 0%,
      ${corBarra} ${pctAtual}%,
      #E2E8F0 ${pctAtual}%,
      #E2E8F0 100%)`;
  }
}

function atualizarVisualControlesPilares() {
  const somaTotal = PILARES_SLIDER_CONFIG.reduce(
    (acc, p) => acc + Number(document.getElementById(p.pesoInputId)?.value || 0),
    0
  );
  const estourouGlobal = somaTotal > 100.01;

  PILARES_SLIDER_CONFIG.forEach((p) => {
    const metaInput = document.getElementById(p.metaInputId);
    const metaRange = document.getElementById(p.metaRangeId);
    const pesoInput = document.getElementById(p.pesoInputId);
    const pesoRange = document.getElementById(p.pesoRangeId);

    if (metaInput && metaRange) {
      const valMeta = Math.max(0, Math.min(100, Number(metaInput.value || 0)));
      const maxRange = Number(metaRange.max || 100);
      metaRange.value = String(Math.min(valMeta, maxRange));
      pintarTrilhoMeta(metaRange, p.metaTipo);
    }

    if (pesoInput && pesoRange) {
      const valPeso = Math.max(0, Number(pesoInput.value || 0));
      const somaOutros = calcularSomaOutrosPilares(p.pesoInputId);
      const maxPermitido = Math.max(0, 100 - somaOutros);

      pesoRange.value = String(Math.min(valPeso, 100));
      pintarTrilhoPeso(pesoRange, valPeso, maxPermitido, estourouGlobal);

      const rowEl = pesoInput.closest('.param-row-slider');
      const boxEl = pesoInput.closest('.num-unit-box');
      const excedeuEste = estourouGlobal && valPeso > 0 && valPeso > maxPermitido;

      if (rowEl) rowEl.classList.toggle('row-over-budget', excedeuEste);
      if (boxEl) boxEl.classList.toggle('input-over-budget', excedeuEste);
      pesoRange.classList.toggle('slider-over', excedeuEste);
    }
  });
}

function atualizarVisualControlesEventos() {
  let somaDescontos = 0;

  EVENTOS_SLIDER_CONFIG.forEach((ev) => {
    const limInput = document.getElementById(ev.limInputId);
    const limRange = document.getElementById(ev.limRangeId);
    const descInput = document.getElementById(ev.descInputId);
    const descRange = document.getElementById(ev.descRangeId);

    if (limInput && limRange) {
      const valLim = Math.max(0, Number(limInput.value || 0));
      const maxRange = Number(limRange.max || 30);
      limRange.value = String(Math.min(valLim, maxRange));
      pintarTrilhoSimples(limRange, '#D97706');
    }

    if (descInput && descRange) {
      const valDesc = Math.max(0, Number(descInput.value || 0));
      const maxRange = Number(descRange.max || 30);
      descRange.value = String(Math.min(valDesc, maxRange));
      pintarTrilhoSimples(descRange, '#DC2626');
      somaDescontos += valDesc;
    }
  });

  const chipPenalidade = document.getElementById('chipPenalidadeMaxEventos');
  if (chipPenalidade) {
    const somaArred = Math.round(somaDescontos * 10) / 10;
    chipPenalidade.textContent = `Penalidade máx. combinada: -${fmtNum(somaArred, somaArred % 1 === 0 ? 0 : 1)} pts`;
  }
}

function calcularSomaPerfil(reg) {
  if (!reg) return 0;
  return (
    Number(reg.peso_faixa_economica || 0) +
    Number(reg.peso_embalo || 0) +
    Number(reg.peso_extra_economica || 0) +
    Number(reg.peso_faixa_amarela_com_acel || 0) +
    Number(reg.peso_faixa_amarela_sem_acel || 0) +
    Number(reg.peso_parado_ligado || 0)
  );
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
  atualizarVisualControlesEventos();
}

function entrarModoEdicaoRegra(idRegra) {
  const alvo = listaHistoricoRegrasCache.find((r) => Number(r.id_regra) === Number(idRegra));
  if (!alvo) {
    mostrarToast('Versão da régua não encontrada.');
    return;
  }
  if (alvo.bloqueada_fechamento) {
    mostrarToast(`Esta régua pertence à competência fechada ${alvo.competencia_bloqueio} e não pode ser editada.`);
    return;
  }

  const pHist = alvo.perfis || extrairRegrasPorPerfil(alvo);
  rascunhoPerfisRegra = {
    DISTRIBUICAO: normalizarObjetoRegra(pHist.DISTRIBUICAO),
    TRANSFERENCIA: normalizarObjetoRegra(pHist.TRANSFERENCIA)
  };

  document.getElementById('paramIdRegraEdicao').value = String(alvo.id_regra);
  document.getElementById('paramNome').value = pHist.nome_regra_limpo;
  document.getElementById('paramVigencia').value = String(alvo.vigencia_inicio || '').slice(0, 10);

  const titForm = document.getElementById('tituloFormRegra');
  const descForm = document.getElementById('descFormRegra');
  const btnSubmit = document.getElementById('btnSalvarRegraSubmit');
  const btnCancelar = document.getElementById('btnCancelarEdicaoRegra');

  if (titForm) titForm.textContent = `Editando Régua #${alvo.id_regra} — "${pHist.nome_regra_limpo}"`;
  if (descForm) descForm.innerHTML = `Você está corrigindo diretamente a versão <strong>#${alvo.id_regra}</strong> (vigência a partir de <strong>${alvo.vigencia_inicio}</strong>) sem criar duplicidade no histórico.`;
  if (btnSubmit) btnSubmit.textContent = `Salvar Alterações na Régua #${alvo.id_regra}`;
  if (btnCancelar) btnCancelar.style.display = 'inline-flex';

  preencherFormularioComPerfil(perfilAtivoEdicao);
  document.getElementById('formRegra')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function sairModoEdicaoRegra() {
  document.getElementById('paramIdRegraEdicao').value = '';

  const titForm = document.getElementById('tituloFormRegra');
  const descForm = document.getElementById('descFormRegra');
  const btnSubmit = document.getElementById('btnSalvarRegraSubmit');
  const btnCancelar = document.getElementById('btnCancelarEdicaoRegra');

  if (titForm) titForm.textContent = 'Nova Versão da Régua por Perfil Operacional';
  if (descForm) descForm.innerHTML = 'Configure separadamente os parâmetros de <strong>Distribuição</strong> e <strong>Transferência</strong> abaixo. Arraste as barras ou digite os valores desejados — a soma dos pesos fecha exatamente em <strong>100 pts</strong>.';
  if (btnSubmit) btnSubmit.textContent = 'Salvar Nova Versão da Régua (Distribuição + Transferência)';
  if (btnCancelar) btnCancelar.style.display = 'none';

  if (reguaAtivaGlobalCache) {
    rascunhoPerfisRegra = {
      DISTRIBUICAO: normalizarObjetoRegra(reguaAtivaGlobalCache.DISTRIBUICAO),
      TRANSFERENCIA: normalizarObjetoRegra(reguaAtivaGlobalCache.TRANSFERENCIA)
    };
    const datas = obterDatasMesAtual();
    document.getElementById('paramNome').value = `${reguaAtivaGlobalCache.nome_regra_limpo} (Revisão)`;
    document.getElementById('paramVigencia').value = datas.fim;
    preencherFormularioComPerfil(perfilAtivoEdicao);
  }
}

window.editarVersaoRegra = function (idRegra) {
  entrarModoEdicaoRegra(idRegra);
};

window.excluirVersaoRegra = async function (idRegra) {
  const alvo = listaHistoricoRegrasCache.find((r) => Number(r.id_regra) === Number(idRegra));
  if (!alvo) return;

  if (alvo.bloqueada_fechamento) {
    mostrarToast(`Esta régua pertence à competência fechada ${alvo.competencia_bloqueio} e não pode ser excluída.`);
    return;
  }
  if (listaHistoricoRegrasCache.length <= 1) {
    mostrarToast('Não é possível excluir a única régua cadastrada no sistema.');
    return;
  }

  const pHist = alvo.perfis || extrairRegrasPorPerfil(alvo);
  const confirmou = window.confirm(
    `Deseja realmente excluir a Régua #${alvo.id_regra} ("${pHist.nome_regra_limpo}", vigência ${alvo.vigencia_inicio})?\n\nSe ela for a régua ativa atual, a versão imediatamente anterior voltará a ser a vigente.`
  );
  if (!confirmou) return;

  try {
    await apiPost('excluir_regra', { id_regra: Number(idRegra) });
    if (document.getElementById('paramIdRegraEdicao').value === String(idRegra)) {
      sairModoEdicaoRegra();
    }
    mostrarToast(`Régua #${idRegra} excluída com sucesso.`);
    await carregarRegras(true);
    if (typeof carregarRanking === 'function') {
      await carregarRanking(true);
    }
  } catch (err) {
    mostrarToast(`Erro ao excluir régua: ${err.message}`);
  }
};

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
    const resp = await apiGet({ acao: 'regras' }, true, forcarAtualizacao);
    const perfis = extrairRegrasPorPerfil(resp?.regra_ativa || {});
    const histBruto = resp?.historico_regras || [];
    competenciasFechadasCache = resp?.competencias_fechadas || [];

    listaHistoricoRegrasCache = histBruto.map((item) => ({
      ...item,
      perfis: extrairRegrasPorPerfil(item)
    }));
    reguaAtivaGlobalCache = perfis;

    const dist = perfis.DISTRIBUICAO;
    const transf = perfis.TRANSFERENCIA;

    renderizarCardsResumoPerfis(perfis);

    if (dist && !document.getElementById('paramIdRegraEdicao').value) {
      rascunhoPerfisRegra = {
        DISTRIBUICAO: normalizarObjetoRegra(dist),
        TRANSFERENCIA: normalizarObjetoRegra(transf)
      };

      document.getElementById('badgeRegraAtivaParam').textContent =
        `Regra Ativa: ${perfis.nome_regra_limpo} (desde ${dist.vigencia_inicio})`;

      const datas = obterDatasMesAtual();
      document.getElementById('paramNome').value = `${perfis.nome_regra_limpo} (Revisão)`;
      document.getElementById('paramVigencia').value = datas.fim;

      preencherFormularioComPerfil(perfilAtivoEdicao);
    } else if (dist) {
      document.getElementById('badgeRegraAtivaParam').textContent =
        `Regra Ativa: ${perfis.nome_regra_limpo} (desde ${dist.vigencia_inicio})`;
    }

    const totalVersoes = listaHistoricoRegrasCache.length;

    document.getElementById('tbodyHistoricoRegras').innerHTML = listaHistoricoRegrasCache
      .map((r) => {
        const pHist = r.perfis;
        const kmDist = fmtInt(pHist.DISTRIBUICAO.distancia_minima_km);
        const kmTransf = fmtInt(pHist.TRANSFERENCIA.distancia_minima_km);
        const bloqueada = Boolean(r.bloqueada_fechamento);

        let acoesHtml = '';
        if (bloqueada) {
          acoesHtml = `<span class="pill pill-neutral" title="Competência ${r.competencia_bloqueio} já fechada e congelada">🔒 Fechado (${r.competencia_bloqueio})</span>`;
        } else {
          const podeExcluir = totalVersoes > 1;
          acoesHtml = `
            <div style="display:inline-flex; gap:6px; justify-content:center;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="editarVersaoRegra(${r.id_regra})">Editar</button>
              ${
                podeExcluir
                  ? `<button type="button" class="btn btn-outline btn-sm" style="color:#B91C1C; border-color:#FECACA;" onclick="excluirVersaoRegra(${r.id_regra})">Excluir</button>`
                  : ''
              }
            </div>
          `;
        }

        return `
          <tr>
            <td>#${r.id_regra}</td>
            <td>
              <strong>${pHist.nome_regra_limpo}</strong>
              ${pHist.possui_config_transferencia ? ' <span class="perfil-op-pill transf" style="margin-left:4px;">Dual (Dist + Transf)</span>' : ''}
            </td>
            <td>${r.vigencia_inicio}</td>
            <td>${r.vigencia_fim || '<span class="pill pill-ok">Vigente Atual</span>'}</td>
            <td class="num">${kmDist} / ${kmTransf} km</td>
            <td class="num">${fmtNum(pHist.DISTRIBUICAO.nota_minima, 1)} / ${fmtNum(pHist.TRANSFERENCIA.nota_minima, 1)}</td>
            <td class="num">${fmtInt(pHist.DISTRIBUICAO.pontos_premiacao_max)} pts</td>
            <td class="col-center">${acoesHtml}</td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    mostrarToast(`Erro ao carregar réguas: ${err.message}`);
  }
}

function atualizarSomaPesos() {
  const valoresPorPilar = PILARES_SLIDER_CONFIG.map((p) => ({
    chave: p.chave,
    cor: p.cor,
    valor: Math.max(0, Number(document.getElementById(p.pesoInputId)?.value || 0))
  }));

  const soma = Math.round(valoresPorPilar.reduce((acc, item) => acc + item.valor, 0) * 10) / 10;
  const diff = Math.round((100 - soma) * 10) / 10;
  const fechou100 = Math.abs(diff) < 0.01;
  const estourou = diff < -0.01;

  atualizarVisualControlesPilares();

  const chipSaldo = document.getElementById('chipSaldoPesos');
  if (chipSaldo) {
    chipSaldo.classList.remove('ok', 'warn', 'over');
    if (fechou100) {
      chipSaldo.classList.add('ok');
      chipSaldo.textContent = '✓ Orçamento fechado (100 pts)';
    } else if (estourou) {
      chipSaldo.classList.add('over');
      chipSaldo.textContent = `⚠ Excedeu +${fmtNum(Math.abs(diff), 1)} pts`;
    } else {
      chipSaldo.classList.add('warn');
      chipSaldo.textContent = `Saldo livre: ${fmtNum(diff, 1)} pts`;
    }
  }

  const panel = document.getElementById('pesoBudgetPanel');
  const label = document.getElementById('somaPesosLabel');
  const totalBadge = document.getElementById('pesoTotalBadge');
  const alertaBadge = document.getElementById('alertaExcessoPesos');
  const btnSubmit = document.getElementById('btnSalvarRegraSubmit');

  if (label) {
    label.textContent = fmtNum(soma, soma % 1 === 0 ? 0 : 1);
  }

  if (panel) {
    panel.classList.remove('budget-over', 'budget-under');
    if (estourou) panel.classList.add('budget-over');
    else if (!fechou100) panel.classList.add('budget-under');
  }

  if (totalBadge) {
    totalBadge.classList.remove('ok', 'under', 'over');
    if (fechou100) totalBadge.classList.add('ok');
    else if (estourou) totalBadge.classList.add('over');
    else totalBadge.classList.add('under');
  }

  if (alertaBadge) {
    alertaBadge.classList.remove('under');
    if (fechou100) {
      alertaBadge.style.display = 'none';
    } else if (estourou) {
      alertaBadge.style.display = 'inline-block';
      alertaBadge.textContent = `Excedeu +${fmtNum(Math.abs(diff), 1)} pts — reduza algum pilar para fechar 100`;
    } else {
      alertaBadge.style.display = 'inline-block';
      alertaBadge.classList.add('under');
      alertaBadge.textContent = `Faltam ${fmtNum(diff, 1)} pts para fechar 100`;
    }
  }

  const divisorBarra = soma > 100 ? soma : 100;
  valoresPorPilar.forEach((item) => {
    const segEl = document.querySelector(`#pesoSegmentedTrack .peso-seg[data-seg="${item.chave}"]`);
    if (!segEl) return;
    const pctLargura = (item.valor / divisorBarra) * 100;
    segEl.style.width = `${pctLargura}%`;
    segEl.style.background = estourou ? '#DC2626' : item.cor;
  });

  if (btnSubmit) {
    btnSubmit.disabled = !fechou100;
    btnSubmit.style.opacity = fechou100 ? '1' : '0.55';
    btnSubmit.style.cursor = fechou100 ? 'pointer' : 'not-allowed';
  }
}

async function salvarOuAtualizarRegra(e) {
  e.preventDefault();

  capturarFormularioParaPerfilAtual();

  const dist = rascunhoPerfisRegra.DISTRIBUICAO;
  const transf = rascunhoPerfisRegra.TRANSFERENCIA;

  const somaDist = calcularSomaPerfil(dist);
  const somaTransf = calcularSomaPerfil(transf);

  if (Math.abs(somaDist - 100) > 0.01) {
    mostrarToast(`A soma dos pesos de Distribuição está em ${fmtNum(somaDist, 0)} pts. Ajuste para fechar exatamente 100 pts.`);
    return;
  }
  if (Math.abs(somaTransf - 100) > 0.01) {
    mostrarToast(`A soma dos pesos de Transferência está em ${fmtNum(somaTransf, 0)} pts. Ajuste para fechar exatamente 100 pts.`);
    return;
  }

  const idEdicao = Number(document.getElementById('paramIdRegraEdicao').value || 0);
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
    ...(idEdicao > 0 ? { id_regra: idEdicao } : {}),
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
    if (idEdicao > 0) {
      await apiPost('editar_regra', payload);
      sairModoEdicaoRegra();
      mostrarToast(`Régua #${idEdicao} atualizada com sucesso!`);
    } else {
      await apiPost('salvar_regra', payload);
      mostrarToast('Nova régua (Distribuição + Transferência) salva e ativada!');
    }

    await carregarRegras(true);
    if (typeof carregarRanking === 'function') {
      await carregarRanking(true);
    }
  } catch (err) {
    mostrarToast(`Erro ao gravar régua: ${err.message}`);
  }
}
