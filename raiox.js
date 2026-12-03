// ============================================================================
// RAIOX.JS — ABA 2: RAIO-X INDIVIDUAL, AUDITORIA DE PLACA & EMISSÃO DE PDF
// ============================================================================

let ultimaPosicaoRaioX = null;
let ultimaMatriculaRaioX = '';

function inicializarRaioX() {
  document.getElementById('btnConsultarRaioX').addEventListener('click', () => {
    ultimaPosicaoRaioX = null;
    ultimaMatriculaRaioX = '';
    consultarRaioX(true);
  });
  document.getElementById('btnImprimirPdf').addEventListener('click', () => {
    window.print();
  });
}

function selecionarMotoristaNoDropdown(selMot, idMotorista, matriculaKmm) {
  const matLimpa = String(matriculaKmm || '').trim();
  if (matLimpa) {
    const optPorMat = Array.from(selMot.options).find(
      (opt) => String(opt.dataset?.matricula || '').trim() === matLimpa
    );
    if (optPorMat) {
      selMot.value = optPorMat.value;
      return;
    }
  }
  if (idMotorista && Number(idMotorista) > 0) {
    selMot.value = String(idMotorista);
  } else {
    selMot.value = '';
  }
}

window.abrirRaioXDoRanking = function (idMotorista, placaFallback, posicaoRanking = null, matriculaKmm = '') {
  ativarAba('tab-raiox');
  document.getElementById('raioxInicio').value = document.getElementById('filtroInicio').value;
  document.getElementById('raioxFim').value = document.getElementById('filtroFim').value;
  document.getElementById('raioxIgnorarParado').checked = document.getElementById('chkIgnorarParado').checked;

  ultimaPosicaoRaioX = posicaoRanking ? Number(posicaoRanking) : null;
  ultimaMatriculaRaioX = String(matriculaKmm || '').trim();

  const selMot = document.getElementById('raioxMotorista');
  const selPlaca = document.getElementById('raioxPlaca');

  if ((idMotorista && Number(idMotorista) > 0) || ultimaMatriculaRaioX) {
    selecionarMotoristaNoDropdown(selMot, idMotorista, ultimaMatriculaRaioX);
    selPlaca.value = '';
  } else {
    selMot.value = '';
    selPlaca.value = placaFallback || '';
  }

  consultarRaioX(false);
};

async function buscarPosicaoNoRanking(idMotorista, matriculaKmm, inicio, fim, ignorarParado) {
  const matAlvo = String(matriculaKmm || '').trim();
  const idAlvo = Number(idMotorista || 0);
  if (!matAlvo && idAlvo <= 0) return null;

  // Se o ranking da Aba 1 já estiver carregado para o mesmo período, aproveita a posição recalculada
  if (
    Array.isArray(listaMotoristasIdentificados) &&
    listaMotoristasIdentificados.length > 0 &&
    document.getElementById('filtroInicio')?.value === inicio &&
    document.getElementById('filtroFim')?.value === fim
  ) {
    const naMemoria = listaMotoristasIdentificados.find((r) => {
      if (matAlvo && String(r.matricula_kmm || '').trim() === matAlvo) return true;
      if (idAlvo > 0 && Number(r.id_motorista) === idAlvo) return true;
      if (idAlvo > 0 && Array.isArray(r.ids_sascar_vinculados) && r.ids_sascar_vinculados.map(Number).includes(idAlvo)) {
        return true;
      }
      return false;
    });
    if (naMemoria) return Number(naMemoria.posicao);
  }

  try {
    const [rankData, regrasGlobais] = await Promise.all([
      apiGet(
        {
          acao: 'ranking',
          inicio,
          fim,
          ignorar_parado: ignorarParado
        },
        false,
        false
      ),
      carregarRegrasPorPerfilGlobais(false).catch(() => null)
    ]);

    const perfisBase = regrasGlobais || extrairRegrasPorPerfil(rankData?.regra_aplicada || {});
    const ignorarBool = String(ignorarParado) === '1';

    const listaRecalc = (rankData?.ranking || [])
      .filter((m) => Number(m.id_motorista) > 0)
      .map((item) => {
        const perfilChave = identificarPerfilOperacaoMotorista(item, '', mapaMetaVeiculosRanking);
        const regraPerfil = perfisBase[perfilChave] || perfisBase.DISTRIBUICAO;
        const recalc = recalcularAvaliacaoPorPerfil(
          item.indicadores,
          item.eventos_risco,
          item.km_rodado,
          regraPerfil,
          ignorarBool
        );
        return {
          ...item,
          pontuacao: recalc.pontuacao
        };
      });

    listaRecalc.sort((a, b) => {
      const elegA = a.pontuacao?.elegivel_premiacao ? 1 : 0;
      const elegB = b.pontuacao?.elegivel_premiacao ? 1 : 0;
      if (elegB !== elegA) return elegB - elegA;
      const diffNota = Number(b.pontuacao?.nota_final || 0) - Number(a.pontuacao?.nota_final || 0);
      if (Math.abs(diffNota) > 0.001) return diffNota;
      return Number(b.km_rodado || 0) - Number(a.km_rodado || 0);
    });

    const idx = listaRecalc.findIndex((r) => {
      if (matAlvo && String(r.matricula_kmm || '').trim() === matAlvo) return true;
      if (idAlvo > 0 && Number(r.id_motorista) === idAlvo) return true;
      if (idAlvo > 0 && Array.isArray(r.ids_sascar_vinculados) && r.ids_sascar_vinculados.map(Number).includes(idAlvo)) {
        return true;
      }
      return false;
    });

    return idx !== -1 ? idx + 1 : null;
  } catch (_) {
    return null;
  }
}

async function consultarRaioX(forcarAtualizacao = false) {
  const selMot = document.getElementById('raioxMotorista');
  const idMotorista = selMot.value;
  const optSelecionada = selMot.selectedOptions?.[0];
  const matriculaDropdown = String(optSelecionada?.dataset?.matricula || ultimaMatriculaRaioX || '').trim();

  const placa = document.getElementById('raioxPlaca').value;
  const inicio = document.getElementById('raioxInicio').value;
  const fim = document.getElementById('raioxFim').value;
  const ignorarParadoBool = document.getElementById('raioxIgnorarParado').checked;
  const ignorarParado = ignorarParadoBool ? '1' : '0';

  if (!idMotorista && !matriculaDropdown && !placa) {
    mostrarToast('Selecione um motorista ou uma placa para gerar o Raio-X.');
    return;
  }

  try {
    const [data, posicaoResolvida, regrasGlobais] = await Promise.all([
      apiGet(
        {
          acao: 'raio_x',
          idMotorista: idMotorista || undefined,
          matricula: matriculaDropdown || undefined,
          placa: placa || undefined,
          inicio,
          fim,
          ignorar_parado: ignorarParado
        },
        true,
        forcarAtualizacao
      ),
      ultimaPosicaoRaioX !== null
        ? Promise.resolve(ultimaPosicaoRaioX)
        : buscarPosicaoNoRanking(idMotorista, matriculaDropdown, inicio, fim, ignorarParado),
      carregarRegrasPorPerfilGlobais(forcarAtualizacao).catch(() => null)
    ]);

    if (!data.encontrado) {
      document.getElementById('raioxConteudo').style.display = 'none';
      document.getElementById('raioxVazio').style.display = 'block';
      document.getElementById('btnImprimirPdf').disabled = true;
      mostrarToast(data.mensagem || 'Sem registros neste período.');
      return;
    }

    // Recalcula avaliação do Raio-X com a régua específica do perfil (Distribuição vs. Transferência)
    const perfisBase = extrairRegrasPorPerfil(data.regra_aplicada || {});
    if (regrasGlobais && regrasGlobais.possui_config_transferencia && !perfisBase.possui_config_transferencia) {
      perfisBase.TRANSFERENCIA = regrasGlobais.TRANSFERENCIA;
    }

    const contextoPerfil = {
      ...(data.motorista || {}),
      placas_utilizadas: data.motorista?.placas_utilizadas || (placa ? [placa] : [])
    };
    const perfilChave = identificarPerfilOperacaoMotorista(contextoPerfil, placa, mapaMetaVeiculosRanking);
    const regraPerfil = perfisBase[perfilChave] || perfisBase.DISTRIBUICAO;

    const recalc = recalcularAvaliacaoPorPerfil(
      data.avaliacao?.indicadores,
      data.avaliacao?.eventos_risco,
      data.avaliacao?.km_rodado,
      regraPerfil,
      ignorarParadoBool
    );

    const dataRecalculada = {
      ...data,
      perfil_operacao: perfilChave,
      perfil_operacao_label: perfilChave === 'TRANSFERENCIA' ? 'Transferência' : 'Distribuição',
      regra_aplicada: recalc.regra_aplicada,
      avaliacao: {
        ...data.avaliacao,
        indicadores: recalc.indicadores,
        pontuacao: recalc.pontuacao
      }
    };

    let posFinal = posicaoResolvida;
    if (!posFinal && dataRecalculada.motorista?.matricula_kmm) {
      posFinal = await buscarPosicaoNoRanking(
        dataRecalculada.motorista.id_motorista,
        dataRecalculada.motorista.matricula_kmm,
        inicio,
        fim,
        ignorarParado
      );
    }

    renderizarRaioX(dataRecalculada, placa, posFinal, ignorarParadoBool);
  } catch (err) {
    mostrarToast(`Erro ao gerar Raio-X: ${err.message}`);
  }
}

function formatarDuracaoCompacta(segundos) {
  const seg = Math.round(Number(segundos) || 0);
  if (seg <= 0) return '--';
  if (seg < 60) return `${seg}s`;
  const min = Math.floor(seg / 60);
  const restoSeg = seg % 60;
  return restoSeg > 0 ? `${min}m ${restoSeg}s` : `${min}m`;
}

function formatarDataBrCurta(isoDateStr) {
  const str = String(isoDateStr || '').slice(0, 10);
  const partes = str.split('-');
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  return str;
}

function renderizarRaioX(data, placaFiltro = '', posicaoRanking = null, ignorarParado = true) {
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
  const listaEvBruta = data.historico_infracoes || [];

  const bannerAntigo = document.getElementById('rxBannerAnomalia');
  if (bannerAntigo) bannerAntigo.remove();

  const isSemCondutor = Number(mot.id_motorista) === 0;
  const tituloPrincipal =
    placaFiltro && isSemCondutor
      ? `Auditoria de Veículo: ${placaFiltro} (Sem Condutor Logado)`
      : mot.nome_motorista;

  document.getElementById('rxNomeMotorista').textContent = tituloPrincipal;
  document.getElementById('rxAssinaturaNome').textContent =
    !isSemCondutor && mot.matricula_kmm
      ? `${mot.nome_motorista} (Mat. ${mot.matricula_kmm})`
      : mot.nome_motorista;

  // Chips organizados de metadados
  const chipsMeta = [];
  if (!isSemCondutor) {
    if (mot.matricula_kmm) {
      chipsMeta.push(`<span class="rx-meta-chip">Mat. <strong>${mot.matricula_kmm}</strong></span>`);
    }
    if (mot.filial_kmm) {
      chipsMeta.push(`<span class="rx-meta-chip">${mot.filial_kmm}</span>`);
    }
    if (mot.cargo_kmm) {
      chipsMeta.push(`<span class="rx-meta-chip">${mot.cargo_kmm}</span>`);
    }
  }

  const perfilLabel = data.perfil_operacao_label || (data.perfil_operacao === 'TRANSFERENCIA' ? 'Transferência' : 'Distribuição');
  chipsMeta.push(`<span class="rx-meta-chip">Operação: <strong>${perfilLabel}</strong></span>`);

  const dtIniBr = formatarDataBrCurta(data.periodo.inicio);
  const dtFimBr = formatarDataBrCurta(data.periodo.fim);
  chipsMeta.push(`<span class="rx-meta-chip">Período: <strong>${dtIniBr} a ${dtFimBr}</strong></span>`);

  if (placasLista.length > 0) {
    const resumoPlacasMeta =
      placasLista.length <= 3
        ? placasLista.join(', ')
        : `${placasLista.slice(0, 3).join(', ')} (+${placasLista.length - 3})`;
    chipsMeta.push(`<span class="rx-meta-chip" title="${placasLista.join(', ')}">Frota: <strong>${resumoPlacasMeta}</strong></span>`);
  }

  const nomeRegraLimpo = String(regra.nome_regra_limpo || regra.nome_regra || 'Padrão')
    .split(MARCADOR_REGRA_TRANSF)[0]
    .trim();
  chipsMeta.push(`<span class="rx-meta-chip">${nomeRegraLimpo} (Mín. ${fmtInt(regra.distancia_minima_km)} km)</span>`);

  const metaEl = document.getElementById('rxMetaMotorista');
  metaEl.className = 'rx-meta-chips';
  metaEl.innerHTML = chipsMeta.join('');

  // Card da Nota Final dinâmico (Ouro / Prata / Bronze ou Semáforo de Nota)
  const notaNum = Number(pt.nota_final || 0);
  const posNum = !isSemCondutor && posicaoRanking && Number(posicaoRanking) > 0 ? Number(posicaoRanking) : null;

  document.getElementById('rxNotaFinal').textContent = fmtNum(notaNum, 1);
  document.getElementById('rxPontosPremio').textContent = `${fmtInt(pt.pontos_premiacao)} pts`;

  const scoreBoxEl = document.querySelector('.rx-score-box');
  if (scoreBoxEl) {
    let tierClass = 'score-tier-media';
    if (posNum === 1) tierClass = 'score-tier-ouro';
    else if (posNum === 2) tierClass = 'score-tier-prata';
    else if (posNum === 3) tierClass = 'score-tier-bronze';
    else if (notaNum >= 75) tierClass = 'score-tier-alta';
    else if (notaNum < 55) tierClass = 'score-tier-baixa';

    scoreBoxEl.className = `rx-score-box ${tierClass}`;
  }

  const badgePosEl = document.getElementById('rxPosicaoBadge');
  if (badgePosEl) {
    if (posNum) {
      badgePosEl.style.display = 'inline-block';
      badgePosEl.className = `rx-rank-badge ${posNum === 1 ? 'top1' : posNum === 2 ? 'top2' : posNum === 3 ? 'top3' : ''}`;
      badgePosEl.textContent = `#${posNum}º no Ranking`;
    } else {
      badgePosEl.style.display = 'none';
    }
  }

  // KPIs da Ficha
  document.getElementById('rxKm').textContent = `${fmtNum(av.km_rodado, 1)} km`;

  const placasEl = document.getElementById('rxPlacasQtd');
  if (placasEl) {
    placasEl.title = placasLista.join(', ');
    if (placasLista.length === 0) {
      placasEl.innerHTML = '--';
    } else if (placasLista.length <= 2) {
      placasEl.innerHTML = `${placasLista.length} (${placasLista.join(', ')})`;
    } else {
      placasEl.innerHTML = `${placasLista.length} veículos<small>${placasLista.slice(0, 2).join(', ')} +${placasLista.length - 2} placas</small>`;
    }
  }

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

  // Card de Eventos de Risco refinado
  const itensEventos = [
    { label: 'Excesso Velocidade', qtd: Number(ev.excesso_velocidade || 0) },
    { label: 'Freada Brusca', qtd: Number(ev.freada_brusca || 0) },
    { label: 'Aceleração / Força G', qtd: Number(ev.aceleracao_brusca || 0) },
    { label: 'Excesso Rotação', qtd: Number(ev.excesso_rotacao || 0) },
    { label: 'Pé na Embreagem', qtd: Number(ev.pe_embreagem || 0) },
    { label: 'Banguela', qtd: Number(ev.banguela || 0) }
  ];

  const totalEventosCriticos = itensEventos.reduce((acc, item) => acc + item.qtd, 0);
  const qtdCinto = listaEvBruta.filter((e) => Number(e.id_evento) === 211).length;

  const eventosEl = document.getElementById('rxEventosResumo');
  const colEventosEl = eventosEl?.closest('.card-inner');
  if (colEventosEl) colEventosEl.classList.add('rx-events-col');

  eventosEl.innerHTML = itensEventos
    .map((item) => {
      const isOk = item.qtd === 0;
      return `
        <div class="ev-chip ${isOk ? 'ev-ok' : 'ev-alert'}">
          <span>${item.label}</span>
          <div class="ev-chip-val-row">
            <strong>${fmtInt(item.qtd)}</strong>
            <small>${isOk ? 'OK' : 'Alerta'}</small>
          </div>
        </div>
      `;
    })
    .join('');

  const penalidadesHtml = (pt.alertas_penalidade || []).map((a) => `<div>&bull; ${a}</div>`).join('');
  document.getElementById('rxAlertasPenalidade').innerHTML = penalidadesHtml;

  if (colEventosEl) {
    let safetyBox = colEventosEl.querySelector('.rx-safety-status-box');
    if (!safetyBox) {
      safetyBox = document.createElement('div');
      safetyBox.className = 'rx-safety-status-box';
      colEventosEl.appendChild(safetyBox);
    }
    safetyBox.innerHTML = `
      <strong>Resumo de Segurança & Conformidade</strong>
      <div class="rx-safety-row">
        <span>Infrações críticas de condução</span>
        <strong style="color:${totalEventosCriticos === 0 ? '#15803D' : '#B91C1C'};">${totalEventosCriticos === 0 ? 'Zero ocorrências' : `${totalEventosCriticos} registro(s)`}</strong>
      </div>
      <div class="rx-safety-row">
        <span>Uso de cinto de segurança</span>
        <strong style="color:${qtdCinto === 0 ? '#15803D' : '#B45309'};">${qtdCinto === 0 ? '100% conforme' : `${qtdCinto} alerta(s)`}</strong>
      </div>
      <div class="rx-safety-row">
        <span>Impacto na nota final</span>
        <strong>${pt.descontos_aplicados > 0 ? `-${fmtNum(pt.descontos_aplicados, 1)} pts` : 'Sem descontos'}</strong>
      </div>
    `;
  }

  // Boletim Visual e Semáforo do Instrutor
  const boletim =
    typeof gerarBoletimInstrutorPersonalizado === 'function'
      ? gerarBoletimInstrutorPersonalizado(data, ignorarParado, posicaoRanking)
      : { saudacao: '', resumo_geral: '', cards_semaforo: [], html_paineis_visuais: '' };

  const paineisVisuaisEl = document.getElementById('rxPaineisVisuais');
  if (paineisVisuaisEl) {
    paineisVisuaisEl.innerHTML = boletim.html_paineis_visuais || '';
  }

  const introDiagEl = document.getElementById('rxDiagnosticoIntro');
  if (introDiagEl) {
    if (boletim.saudacao || boletim.resumo_geral) {
      introDiagEl.style.display = 'block';
      introDiagEl.innerHTML = `<strong>${boletim.saudacao}</strong> ${boletim.resumo_geral}`;
    } else {
      introDiagEl.style.display = 'none';
    }
  }

  const semaforoEl = document.getElementById('rxSemaforoLista');
  if (semaforoEl) {
    const cards = boletim.cards_semaforo || [];
    semaforoEl.innerHTML =
      cards.length > 0
        ? cards
            .map(
              (c) => `
            <div class="rx-sem-card sem-${c.nivel}">
              <div class="rx-sem-head">
                <span class="rx-sem-dot"></span>
                <strong>${c.titulo}</strong>
                <span class="rx-sem-badge">${c.badge}</span>
              </div>
              <p>${c.texto}</p>
            </div>
          `
            )
            .join('')
        : '<p class="empty-cell">Sem orientações pendentes neste período.</p>';
  }

  // Resumo agrupado de ocorrências
  const resumoEv =
    typeof agruparEventosParaResumoRaioX === 'function'
      ? agruparEventosParaResumoRaioX(listaEvBruta)
      : [];

  document.getElementById('tbodyRxEventos').innerHTML =
    resumoEv.length > 0
      ? resumoEv
          .map(
            (r) => `
          <tr>
            <td><strong>${r.descricao_evento}</strong></td>
            <td>${r.placas.join(', ') || '--'}</td>
            <td class="num"><strong>${fmtInt(r.quantidade)}x</strong></td>
            <td class="num">${formatarDuracaoCompacta(r.duracao_total_seg)}</td>
            <td class="num">${r.velocidade_maxima ? `${r.velocidade_maxima} / ${r.velocidade_referencia || '-'} km/h` : '--'}</td>
            <td>${r.pior_data_hora}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="6" class="empty-cell">Nenhuma ocorrência registrada no período.</td></tr>';
}
