/* ============================================================================
   INSTRUTOR.JS — BASE DE CONHECIMENTO, GRÁFICOS VISUAIS & SEMÁFORO DO INSTRUTOR
   ============================================================================ */

const BASE_CONHECIMENTO_INSTRUTOR = {
  faixa_verde: {
    titulo: 'Faixa Econômica (Torque Pleno)',
    dica_pratica:
      'Mantenha o ponteiro do conta-giros dentro da faixa verde do painel. Ali o motor entrega força máxima com menor consumo de diesel e maior preservação mecânica.'
  },
  extra_economica: {
    titulo: 'Ponto Extra Econômico (1º Terço do Verde)',
    dica_pratica:
      'Divida mentalmente a área verde do painel em três partes e mantenha o ponteiro no 1º terço em velocidade de cruzeiro. É nessa faixa inicial que sai a melhor média na bomba.'
  },
  embalo: {
    titulo: 'Aproveitamento de Embalo / Inércia (Cut-Off)',
    dica_pratica:
      'Ao avistar lombadas, rotatórias, semáforos ou descidas, tire o pé do acelerador com antecedência mantendo a marcha engatada (injeção zero). Nunca utilize banguela.'
  },
  amarela_com_acel: {
    titulo: 'Não Esticar a Marcha (Mito do Torque)',
    dica_pratica:
      'Passou da faixa verde acelerando, o torque cai: o caminhão só faz barulho, perde força e bebe diesel. Passe a marcha suavemente antes de entrar na faixa amarela.'
  },
  amarela_sem_acel: {
    titulo: 'Dosagem de Giro no Freio Motor',
    dica_pratica:
      'Em descidas longas, inicie a redução antes de o giro subir demais para aproveitar o freio motor dentro da rotação segura.'
  },
  parado_ligado: {
    titulo: 'Veículo Parado e Ligado',
    dica_pratica:
      'Motor diesel parado ligado consome combustível sem gerar quilometragem. Sempre que a operação não exigir refrigeração do baú, desligue em paradas longas.'
  },
  velocidade: {
    titulo: 'Velocidade de Cruzeiro Controlada',
    dica_pratica:
      'Baixar o ritmo em apenas 3 a 4 km/h nas descidas e retas elimina os excessos pontuais, evita penalidades na nota e melhora a média.'
  },
  direcao_preventiva: {
    titulo: 'Direção Defensiva e Antecipação',
    dica_pratica:
      'Mantenha distância segura do veículo à frente para ler o trânsito antes e evitar freadas ou arrancadas bruscas.'
  }
};

function extrairPrimeiroNomeInstrutor(nomeCompleto) {
  const limpo = String(nomeCompleto || '')
    .replace(/^\d{1,6}\s*[-–.]\s*/, '')
    .trim();
  if (!limpo || limpo.toUpperCase().includes('NÃO IDENTIFICADO')) return 'Motorista';
  const primeiro = limpo.split(/\s+/)[0] || 'Motorista';
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

function polarParaCartesiano(cx, cy, r, anguloGraus) {
  const rad = ((anguloGraus - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  };
}

// Painel Mostrador Híbrido (GAUGE.png espelhado: Verde à esquerda [-125°] -> Amarelo topo [-35° a +40°] -> Vermelho à direita [+55° a +125°])
function gerarSvgContaGirosRpm(ind, kmValido = 0) {
  const pctVerde = Math.max(0, Math.min(100, Number(ind.faixa_economica_pct || 0)));
  const pctExtra = Math.max(0, Math.min(100, Number(ind.extra_economica_pct || 0)));
  const pctAmarela = Math.max(0, Math.min(100, Number(ind.faixa_amarela_pct || 0)));
  const pctAmarelaComAcel = Math.max(0, Math.min(100, Number(ind.faixa_amarela_com_acel_pct ?? pctAmarela)));
  const pctTransicao = Math.max(0, Math.min(100, 100 - pctVerde - pctAmarela));

  let anguloPonteiro = -76;
  let zonaTexto = 'ZONA IDEAL (FAIXA VERDE)';
  let corBadgeZona = '#15803D';
  let bgBadgeZona = '#DCFCE7';
  let borderBadgeZona = '#BBF7D0';

  if (pctAmarelaComAcel > 2 || pctAmarela > 6) {
    // Aponta diretamente sobre o arco amarelo/laranja superior do mostrador (+14° a +42°)
    const intensidadeAmarela = Math.min(1, Math.max(0, (pctAmarela - 6) / 14));
    anguloPonteiro = 14 + intensidadeAmarela * 28;
    zonaTexto = 'ATENÇÃO: GIRO ALTO (AMARELA)';
    corBadgeZona = '#B45309';
    bgBadgeZona = '#FEF3C7';
    borderBadgeZona = '#FDE68A';
  } else if (pctVerde < 55) {
    // Aponta para o início da faixa amarela superior (-22° a +4°)
    const fatorTransicao = Math.min(1, Math.max(0, (55 - pctVerde) / 35));
    anguloPonteiro = -22 + fatorTransicao * 26;
    zonaTexto = 'FAIXA DE TRANSIÇÃO (ATENÇÃO)';
    corBadgeZona = '#B45309';
    bgBadgeZona = '#FEF3C7';
    borderBadgeZona = '#FDE68A';
  } else if (pctExtra >= 35) {
    // Aponta para o 1º terço do verde à esquerda (-95° a -115°)
    const bonusExtra = Math.min(1, Math.max(0, (pctExtra - 35) / 25));
    anguloPonteiro = -95 - bonusExtra * 20;
    zonaTexto = '1º TERÇO DA FAIXA VERDE';
    corBadgeZona = '#15803D';
    bgBadgeZona = '#DCFCE7';
    borderBadgeZona = '#BBF7D0';
  } else {
    // Aponta dentro da faixa verde à esquerda (-55° a -88°)
    const fatorVerde = Math.min(1, Math.max(0, (pctVerde - 55) / 30));
    anguloPonteiro = -55 - fatorVerde * 33;
  }

  const cx = 100;
  const cy = 100;
  const ponta = polarParaCartesiano(cx, cy, 66, anguloPonteiro);
  const contrapeso = polarParaCartesiano(cx, cy, 16, anguloPonteiro + 180);
  const kmTexto = `${fmtNum(kmValido, 1)} km`;

  return `
    <div class="rx-visual-card">
      <div class="rx-visual-title">
        <strong>Painel de Eficiência de RPM</strong>
        <span>Índice visual de operação</span>
      </div>
      <div class="rx-gauge-wrap">
        <div class="rx-png-gauge-stage">
          <img src="./GAUGE.png" alt="Mostrador de eficiência RPM" class="rx-png-gauge-bg" />
          <svg viewBox="0 0 200 200" class="rx-png-gauge-needle-svg" role="img" aria-label="Ponteiro do mostrador de RPM">
            <line x1="${contrapeso.x.toFixed(1)}" y1="${contrapeso.y.toFixed(1)}" x2="${ponta.x.toFixed(1)}" y2="${ponta.y.toFixed(1)}" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round" />
            <line x1="${cx}" y1="${cy}" x2="${ponta.x.toFixed(1)}" y2="${ponta.y.toFixed(1)}" stroke="#F8FAFC" stroke-width="1.4" stroke-linecap="round" opacity="0.85" />
            <circle cx="${cx}" cy="${cy}" r="8.5" fill="#0F172A" />
            <circle cx="${cx}" cy="${cy}" r="4" fill="#E2E8F0" />
          </svg>
          <div class="rx-png-gauge-odo" title="KM válido auditado no período">${kmTexto}</div>
        </div>
        <div class="rx-zone-pill" style="background:${bgBadgeZona}; color:${corBadgeZona}; border-color:${borderBadgeZona};">
          ${zonaTexto}
        </div>
      </div>
      <div class="rx-rpm-legend">
        <span><i style="background:#15803D"></i> Extra Econ: <b>${fmtNum(pctExtra, 1)}%</b></span>
        <span><i style="background:#22C55E"></i> Verde Total: <b>${fmtNum(pctVerde, 1)}%</b></span>
        <span><i style="background:#94A3B8"></i> Transição: <b>${fmtNum(pctTransicao, 1)}%</b></span>
        <span><i style="background:#F59E0B"></i> Amarela: <b>${fmtNum(pctAmarela, 1)}%</b></span>
      </div>
    </div>
  `;
}

// Gráfico de Rosca SVG Ampliado (Composição do Tempo em Movimento)
function gerarSvgRoscaDistribuicao(ind) {
  const extra = Math.max(0, Number(ind.extra_economica_pct || 0));
  const verdeTotal = Math.max(extra, Number(ind.faixa_economica_pct || 0));
  const embalo = Math.max(0, Number(ind.embalo_pct || 0));
  const amarela = Math.max(0, Number(ind.faixa_amarela_pct || 0));

  const verdeSemInercia = Math.max(0, verdeTotal - embalo);
  const extraCap = Math.min(extra, verdeSemInercia);
  const verdeComum = Math.max(0, verdeSemInercia - extraCap);
  const transicao = Math.max(0, 100 - verdeTotal - amarela);

  const fatias = [
    { label: 'Extra Econômica (1º Terço)', valor: extraCap, cor: '#15803D' },
    { label: 'Faixa Verde (Cruzeiro)', valor: verdeComum, cor: '#22C55E' },
    { label: 'Embalo / Inércia (Cut-Off)', valor: embalo, cor: '#0284C7' },
    { label: 'Transição (Faixa Branca)', valor: transicao, cor: '#94A3B8' },
    { label: 'Faixa Amarela (Giro Alto)', valor: amarela, cor: '#F59E0B' }
  ];

  const soma = fatias.reduce((acc, f) => acc + f.valor, 0) || 100;
  const cx = 80;
  const cy = 80;
  const r = 58;
  const circunferencia = 2 * Math.PI * r;
  let offsetAcumulado = 0;

  const circulosSvg = fatias
    .filter((f) => f.valor > 0.2)
    .map((f) => {
      const pctNorm = (f.valor / soma) * 100;
      const dash = (pctNorm / 100) * circunferencia;
      const circle = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="${f.cor}" stroke-width="22" stroke-dasharray="${dash.toFixed(2)} ${circunferencia.toFixed(2)}" stroke-dashoffset="${(-offsetAcumulado).toFixed(2)}" />`;
      offsetAcumulado += dash;
      return circle;
    })
    .join('');

  const legendaHtml = fatias
    .map(
      (f) => `
      <div class="rx-donut-leg-row">
        <span class="rx-donut-dot" style="background:${f.cor};"></span>
        <span class="rx-donut-name">${f.label}</span>
        <strong>${fmtNum(f.valor, 1)}%</strong>
      </div>
    `
    )
    .join('');

  return `
    <div class="rx-visual-card">
      <div class="rx-visual-title">
        <strong>Divisão do Tempo em Movimento</strong>
        <span>Aproveitamento de giro e inércia</span>
      </div>
      <div class="rx-donut-body">
        <svg viewBox="0 0 160 160" class="rx-donut-svg" role="img" aria-label="Gráfico de rosca da condução">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="#E2E8F0" stroke-width="22" />
          <g transform="rotate(-90 ${cx} ${cy})">
            ${circulosSvg}
          </g>
          <text x="${cx}" y="76" text-anchor="middle" font-size="18" font-weight="800" fill="#0F172A">${fmtNum(verdeTotal, 0)}%</text>
          <text x="${cx}" y="92" text-anchor="middle" font-size="9.5" font-weight="700" fill="#64748B">FAIXA VERDE</text>
        </svg>
        <div class="rx-donut-legend">
          ${legendaHtml}
        </div>
      </div>
    </div>
  `;
}

function gerarBoletimInstrutorPersonalizado(data, ignorarParado = true, posicaoRanking = null) {
  const mot = data.motorista || {};
  const av = data.avaliacao || {};
  const res = av.resumo_operacional || {};
  const ind = av.indicadores || {};
  const ev = av.eventos_risco || {};
  const pt = av.pontuacao || {};
  const regra = data.regra_aplicada || {};
  const listaEventos = data.historico_infracoes || [];

  const kmValido = Number(
    av.km_rodado ?? res.km_percorrido_valido ?? res.km_total_bruto ?? 0
  );
  const isSemCondutor = Number(mot.id_motorista) === 0;
  const primeiroNome = isSemCondutor ? 'Equipe' : extrairPrimeiroNomeInstrutor(mot.nome_motorista);

  const metaAmarelaComAcel = Number(ind.meta_faixa_amarela_com_acel_max_pct ?? regra.meta_faixa_amarela_com_acel_max_pct ?? 1);

  const saudacao = isSemCondutor
    ? 'Auditoria Técnica de Veículo Sem Condutor Logado'
    : `Olá, ${primeiroNome}! Tudo bem?`;

  const textoPosicao =
    !isSemCondutor && posicaoRanking && Number(posicaoRanking) > 0
      ? ` (#${posicaoRanking}º lugar no ranking do período)`
      : '';

  let resumoGeral = '';
  if (isSemCondutor) {
    resumoGeral = `Este relatório consolida a rodagem registrada sem identificação de motorista no teclado. Garanta o login individual antes da partida para atribuir o desempenho ao condutor.`;
  } else if (pt.nota_final >= 85 && pt.descontos_aplicados === 0) {
    resumoGeral = `Parabéns pelo padrão de condução${textoPosicao}! Você fechou com nota ${fmtNum(pt.nota_final, 1)}, trabalhando com giro inteligente e direção preventiva exemplar.`;
  } else if (pt.nota_final >= 65) {
    resumoGeral = `Você fechou com nota ${fmtNum(pt.nota_final, 1)}${textoPosicao} e já mostra pontos sólidos ao volante. Com pequenos ajustes de pedal nos itens em amarelo/vermelho abaixo, você ganha média e sobe sua pontuação.`;
  } else {
    resumoGeral = `Preparamos este painel para te apoiar na condução do dia a dia (nota atual ${fmtNum(pt.nota_final, 1)}${textoPosicao}). Siga o semáforo abaixo para usar a força inteligente da Faixa Verde e o embalo do caminhão.`;
  }

  const cardsSemaforo = [];

  // 1. Faixa Econômica
  if (ind.faixa_economica_pct >= regra.meta_faixa_economica_pct) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'NO ALVO',
      titulo: `Faixa Econômica: ${fmtNum(ind.faixa_economica_pct, 1)}% (Meta ≥ ${regra.meta_faixa_economica_pct}%)`,
      texto: 'Excelente! Você manteve o motor na zona de torque pleno do painel, extraindo força com menor consumo de diesel.'
    });
  } else {
    const isTransicao = (ind.faixa_amarela_com_acel_pct ?? 0) <= metaAmarelaComAcel;
    cardsSemaforo.push({
      nivel: ind.faixa_economica_pct >= regra.meta_faixa_economica_pct * 0.75 ? 'amarelo' : 'vermelho',
      badge: 'AJUSTAR MARCHA',
      titulo: `Faixa Econômica: ${fmtNum(ind.faixa_economica_pct, 1)}% (Meta ≥ ${regra.meta_faixa_economica_pct}%)`,
      texto: isTransicao
        ? 'Você não esticou na faixa amarela, mas rodou bastante na faixa branca de transição. Antecipe a troca para marchas mais altas e estabilize o ponteiro dentro da faixa verde do painel.'
        : BASE_CONHECIMENTO_INSTRUTOR.faixa_verde.dica_pratica
    });
  }

  // 2. Ponto Extra Econômico
  if (ind.extra_economica_pct >= regra.meta_extra_economica_pct) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'FAIXA DE OURO',
      titulo: `1º Terço do Verde: ${fmtNum(ind.extra_economica_pct, 1)}% (Meta ≥ ${regra.meta_extra_economica_pct}%)`,
      texto: 'Ótimo controle do acelerador em cruzeiro, trabalhando logo no início da faixa verde.'
    });
  } else {
    cardsSemaforo.push({
      nivel: 'amarelo',
      badge: 'GANHO DE MÉDIA',
      titulo: `1º Terço do Verde: ${fmtNum(ind.extra_economica_pct, 1)}% (Meta ≥ ${regra.meta_extra_economica_pct}%)`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.extra_economica.dica_pratica
    });
  }

  // 3. Embalo / Inércia
  if (ind.embalo_pct >= regra.meta_embalo_pct) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'NO ALVO',
      titulo: `Aproveitamento de Embalo: ${fmtNum(ind.embalo_pct, 1)}% (Meta ≥ ${regra.meta_embalo_pct}%)`,
      texto: 'Bom aproveitamento da energia cinética com marcha engatada e injeção cortada.'
    });
  } else {
    cardsSemaforo.push({
      nivel: ind.embalo_pct < regra.meta_embalo_pct * 0.5 ? 'vermelho' : 'amarelo',
      badge: 'CORTE DE INJEÇÃO',
      titulo: `Aproveitamento de Embalo: ${fmtNum(ind.embalo_pct, 1)}% (Meta ≥ ${regra.meta_embalo_pct}%)`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.embalo.dica_pratica
    });
  }

  // 4. Faixa Amarela com Aceleração
  if ((ind.faixa_amarela_com_acel_pct ?? 0) <= metaAmarelaComAcel) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'PRESERVAÇÃO OK',
      titulo: `Giro Alto (Amarela c/ Acel.): ${fmtNum(ind.faixa_amarela_com_acel_pct ?? 0, 1)}% (Limite ≤ ${metaAmarelaComAcel}%)`,
      texto: 'Praticamente zero marcha esticada em giro alto. Ótima preservação do conjunto mecânico.'
    });
  } else {
    cardsSemaforo.push({
      nivel: 'vermelho',
      badge: 'MITO DO TORQUE',
      titulo: `Giro Alto (Amarela c/ Acel.): ${fmtNum(ind.faixa_amarela_com_acel_pct, 1)}% (Limite ≤ ${metaAmarelaComAcel}%)`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.amarela_com_acel.dica_pratica
    });
  }

  // 5. Excesso de Velocidade
  if (ev.excesso_velocidade === 0) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'ZERO INFRAÇÃO',
      titulo: 'Controle de Velocidade: 0 ocorrências',
      texto: 'Respeito total aos limites da via no período, garantindo segurança e economia de diesel.'
    });
  } else if (ev.excesso_velocidade > regra.limite_excesso_velocidade) {
    const excessosReais = listaEventos.filter(
      (e) =>
        [217, 218, 228, 229, 230, 231].includes(Number(e.id_evento)) &&
        Number(e.velocidade_maxima) > Number(e.velocidade_referencia || 0)
    );
    const picoVel = excessosReais.reduce((max, e) => Math.max(max, Number(e.velocidade_maxima || 0)), 0);
    const detalhePico = picoVel > 0 ? ` (pico de ${picoVel} km/h)` : '';
    cardsSemaforo.push({
      nivel: 'vermelho',
      badge: `-${fmtNum(regra.desconto_excesso_velocidade, 0)} PTS NA NOTA`,
      titulo: `Excesso de Velocidade: ${ev.excesso_velocidade} ocorrências${detalhePico}`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.velocidade.dica_pratica
    });
  }

  // 6. Direção Preventiva
  if (ev.freada_brusca === 0 && ev.aceleracao_brusca === 0) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'DIREÇÃO SUAVE',
      titulo: 'Prevenção de Acidentes: 0 freadas ou arrancadas bruscas',
      texto: 'Condução antecipada e segura, poupando pneus, freios e transmissão.'
    });
  } else if (ev.freada_brusca > regra.limite_freada_brusca || ev.aceleracao_brusca > regra.limite_aceleracao_brusca) {
    cardsSemaforo.push({
      nivel: 'vermelho',
      badge: 'ANTECIPAÇÃO',
      titulo: `Freadas (${ev.freada_brusca}) / Acelerações Bruscas (${ev.aceleracao_brusca})`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.direcao_preventiva.dica_pratica
    });
  }

  // 7. Lembrete de Cinto
  const qtdCinto = listaEventos
    .filter((e) => Number(e.id_evento) === 211)
    .reduce((acc, e) => acc + Number(e.quantidade || 1), 0);
  if (qtdCinto > 0) {
    cardsSemaforo.push({
      nivel: 'amarelo',
      badge: 'SEGURANÇA',
      titulo: `Alerta de Cinto de Segurança: ${qtdCinto} registro(s)`,
      texto: 'Mesmo sem descontar pontos na régua, afivele o cinto antes de movimentar o veículo, inclusive em manobras.'
    });
  }

  return {
    saudacao,
    resumo_geral: resumoGeral,
    cards_semaforo: cardsSemaforo,
    html_paineis_visuais: `
      <div class="rx-visuals-grid">
        ${gerarSvgContaGirosRpm(ind, kmValido)}
        ${gerarSvgRoscaDistribuicao(ind)}
      </div>
    `
  };
}

function agruparEventosParaResumoRaioX(eventosLista = []) {
  const mapa = new Map();

  for (const e of eventosLista) {
    const idEv = Number(e.id_evento || 0);
    const desc = String(e.descricao_evento || `Evento ${idEv}`).trim();
    const chave = `${idEv}_${desc}`;

    if (!mapa.has(chave)) {
      mapa.set(chave, {
        id_evento: idEv,
        descricao_evento: desc,
        quantidade: 0,
        duracao_total_seg: 0,
        velocidade_maxima: 0,
        velocidade_referencia: Number(e.velocidade_referencia || 0),
        pior_data_hora: e.data_posicao || '--',
        placas: new Set()
      });
    }

    const item = mapa.get(chave);
    item.quantidade += Number(e.quantidade || 1);
    item.duracao_total_seg += Number(e.tempo_duracao_seg || 0);
    if (e.placa) item.placas.add(e.placa);
    if (Array.isArray(e.placas)) {
      e.placas.forEach((p) => {
        if (p) item.placas.add(p);
      });
    }

    const velMax = Number(e.velocidade_maxima || 0);
    const velRef = Number(e.velocidade_referencia || 0);
    if (velMax > item.velocidade_maxima && (velRef === 0 || velMax >= velRef || idEv === 211)) {
      item.velocidade_maxima = velMax;
      item.velocidade_referencia = velRef || item.velocidade_referencia;
      item.pior_data_hora = e.data_posicao || item.pior_data_hora;
    }
  }

  return Array.from(mapa.values())
    .map((item) => ({
      id_evento: item.id_evento,
      descricao_evento: item.descricao_evento,
      quantidade: item.quantidade,
      duracao_total_seg: item.duracao_total_seg,
      velocidade_maxima: item.velocidade_maxima,
      velocidade_referencia: item.velocidade_referencia,
      pior_data_hora: item.pior_data_hora,
      placas: Array.from(item.placas)
    }))
    .sort((a, b) => b.quantidade - a.quantidade);
}
