// ============================================================================
// RAIOX.JS — ABA 2: RAIO-X INDIVIDUAL, AUDITORIA DE PLACA & EMISSÃO DE PDF
// ============================================================================

function inicializarRaioX() {
  document.getElementById('btnConsultarRaioX').addEventListener('click', () => {
    consultarRaioX(true);
  });
  document.getElementById('btnImprimirPdf').addEventListener('click', () => {
    window.print();
  });
}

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

  consultarRaioX(false);
};

async function consultarRaioX(forcarAtualizacao = false) {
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
    const data = await apiGet(
      {
        acao: 'raio_x',
        idMotorista: idMotorista || undefined,
        placa: placa || undefined,
        inicio,
        fim,
        ignorar_parado: ignorarParado
      },
      true,
      forcarAtualizacao
    );

    if (!data.encontrado) {
      document.getElementById('raioxConteudo').style.display = 'none';
      document.getElementById('raioxVazio').style.display = 'block';
      document.getElementById('btnImprimirPdf').disabled = true;
      mostrarToast(data.mensagem || 'Sem registros neste período.');
      return;
    }

    renderizarRaioX(data, placa);
  } catch (err) {
    mostrarToast(`Erro ao gerar Raio-X: ${err.message}`);
  }
}

function renderizarRaioX(data, placaFiltro = '') {
  document.getElementById('raioxVazio').style.display = 'none';
  document.getElementById('raioxConteudo').style.display = 'block';
  document.getElementById('btnImprimirPdf').disabled = false;

  const mot = data.motorista;
  const av = data.avaliacao;
  const ind = av.indicadores;
  const pt = av.pontuacao;
  const ev = av.eventos_risco;
  const regra = data.regra_aplicada;
  const placasLista = mot.placas_utilizadas || [];
  const placasAnormais = mot.placas_km_anormal || [];

  const isSemCondutor = Number(mot.id_motorista) === 0;
  const tituloPrincipal =
    placaFiltro && isSemCondutor
      ? `Auditoria de Veículo: ${placaFiltro} (Sem Condutor Logado)`
      : mot.nome_motorista;

  const partesIdentificacao = [];
  if (!isSemCondutor) {
    const metaKmm = formatarMetaMotoristaKmm(mot);
    if (metaKmm) partesIdentificacao.push(metaKmm);
    if (mot.cargo_kmm) partesIdentificacao.push(mot.cargo_kmm);
  }

  const linhaIdentificacao = partesIdentificacao.length > 0 ? `${partesIdentificacao.join(' • ')} • ` : '';

  document.getElementById('rxNomeMotorista').textContent = tituloPrincipal;
  document.getElementById('rxAssinaturaNome').textContent =
    !isSemCondutor && mot.matricula_kmm
      ? `${mot.nome_motorista} (Mat. ${mot.matricula_kmm})`
      : mot.nome_motorista;

  document.getElementById('rxMetaMotorista').textContent =
    `${linhaIdentificacao}` +
    `Período: ${data.periodo.inicio.slice(0, 10)} a ${data.periodo.fim.slice(0, 10)} • ` +
    `Veículo(s): ${placasLista.join(', ') || '--'} • ` +
    `Régua: ${regra.nome_regra}`;

  document.getElementById('rxNotaFinal').textContent = fmtNum(pt.nota_final, 1);
  document.getElementById('rxPontosPremio').textContent = `${fmtInt(pt.pontos_premiacao)} pts`;

  // Banner de auditoria técnica caso haja falha estrutural (>= 5 km) de odômetro/CAN
  const sheetEl = document.getElementById('raioxConteudo');
  const bannerAntigo = document.getElementById('rxBannerAnomalia');
  if (bannerAntigo) bannerAntigo.remove();

  if (av.km_anormal) {
    const diagnosticoSensor =
      av.tipo_anomalia_km === 'VELOCIDADE_IMPOSSIVEL'
        ? `pulso de velocidade fisicamente impossível (pico de <strong>${fmtNum(av.vel_max_trecho_kmh, 0)} km/h</strong>, totalizando <strong>${fmtNum(av.km_anormal_descartado, 1)} km</strong> isolados)`
        : `salto de hodômetro / falha de leitura na rede CAN (totalizando <strong>${fmtNum(av.km_anormal_descartado, 1)} km</strong> isolados do KM válido)`;

    const banner = document.createElement('div');
    banner.id = 'rxBannerAnomalia';
    banner.className = 'rx-anomaly-banner';
    banner.innerHTML =
      `<strong>AUDITORIA DE SENSOR — KM ANORMAL ISOLADO:</strong> O rastreador da(s) placa(s) ` +
      `<strong>${placasAnormais.join(', ') || '--'}</strong> registrou ${diagnosticoSensor}. ` +
      `Os tempos de condução permanecem íntegros e <strong>a nota do motorista não foi penalizada</strong>.`;
    const headerEl = sheetEl.querySelector('.raiox-header');
    headerEl.insertAdjacentElement('afterend', banner);
  }

  document.getElementById('rxKm').innerHTML = av.km_anormal
    ? `<span class="km-cell-wrap">${fmtNum(av.km_rodado, 1)} km <span class="badge-km-anormal-mini">${fmtNum(av.km_anormal_descartado, 0)} km isolado</span></span>`
    : `${fmtNum(av.km_rodado, 1)} km`;

  document.getElementById('rxPlacasQtd').textContent =
    placasLista.length > 0 ? `${placasLista.length} (${placasLista.slice(0, 2).join(', ')})` : '--';
  document.getElementById('rxNotaBase').textContent = `${fmtNum(pt.nota_base, 1)} pts`;
  document.getElementById('rxDescontos').textContent =
    pt.descontos_aplicados > 0 ? `-${fmtNum(pt.descontos_aplicados, 1)} pts` : '0 pts';

  const metaAmarelaComAcel = Number(ind.meta_faixa_amarela_com_acel_max_pct ?? regra.meta_faixa_amarela_com_acel_max_pct ?? 1);
  const pesoAmarelaComAcel = Number(regra.peso_faixa_amarela_com_acel ?? 10);
  const metaAmarelaSemAcel = Number(ind.meta_faixa_amarela_sem_acel_max_pct ?? regra.meta_faixa_amarela_sem_acel_max_pct ?? 3);
  const pesoAmarelaSemAcel = Number(regra.peso_faixa_amarela_sem_acel ?? 5);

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
      titulo: 'Faixa Amarela c/ Aceleração (Giro Alto)',
      real: ind.faixa_amarela_com_acel_pct ?? 0,
      meta: metaAmarelaComAcel,
      tipo: 'menor',
      pts: `${fmtNum(pt.pts_faixa_amarela_com_acel ?? pt.pts_faixa_amarela, 1)} / ${pesoAmarelaComAcel} pts`
    },
    {
      titulo: 'Faixa Amarela s/ Aceleração (Freio Motor)',
      real: ind.faixa_amarela_sem_acel_pct ?? 0,
      meta: metaAmarelaSemAcel,
      tipo: 'menor',
      pts: `${fmtNum(pt.pts_faixa_amarela_sem_acel ?? 0, 1)} / ${pesoAmarelaSemAcel} pts`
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

  const pos = data.diagnostico_instrutor?.pontos_positivos || [];
  const imp = data.diagnostico_instrutor?.pontos_melhoria || [];

  document.getElementById('rxPontosPositivos').innerHTML =
    pos.length > 0 ? pos.map((p) => `<li>${p}</li>`).join('') : '<li>Nenhum destaque acima da meta no período.</li>';

  document.getElementById('rxPontosMelhoria').innerHTML =
    imp.length > 0 ? imp.map((p) => `<li>${p}</li>`).join('') : '<li>Todos os indicadores operacionais dentro da meta!</li>';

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
