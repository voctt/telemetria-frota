// ============================================================================
// INSTRUTOR.JS — BASE DE CONHECIMENTO, GRÁFICOS VISUAIS & SEMÁFORO DO INSTRUTOR
// ============================================================================

const BASE_CONHECIMENTO_INSTRUTOR = {
  faixa_verde: {
    titulo: 'Faixa Econômica (Torque Pleno)',
    dica_pratica:
      'Mantenha o conta-giros na faixa verde (1.200 a 1.600 RPM). Ali o motor entrega força máxima com menor consumo de diesel e preservação mecânica.'
  },
  extra_economica: {
    titulo: 'Ponto Extra Econômico (1º Terço do Verde)',
    dica_pratica:
      'Divida mentalmente a faixa verde em três partes e mantenha o ponteiro no 1º terço em cruzeiro — é nessa faixa inicial que sai a melhor média na bomba.'
  },
  embalo: {
    titulo: 'Aproveitamento de Embalo / Inércia (Cut-Off)',
    dica_pratica:
      'Ao avistar lombadas, rotatórias, semáforos ou descidas, tire o pé do acelerador com antecedência mantendo a marcha engatada (injeção zero). Nunca use banguela.'
  },
  amarela_com_acel: {
    titulo: 'Não Esticar a Marcha (Mito do Torque)',
    dica_pratica:
      'Passou do verde acelerando, o torque cai: o caminhão só faz barulho, perde força e bebe diesel. Passe a marcha suavemente antes de entrar no amarelo.'
  },
  amarela_sem_acel: {
    titulo: 'Dosagem de Giro no Freio Motor',
    dica_pratica:
      'Em descidas longas, inicie a redução antes de o giro subir demais para aproveitar o freio motor na rotação segura.'
  },
  parado_ligado: {
    titulo: 'Veículo Parado e Ligado',
    dica_pratica:
      'Motor diesel parado ligado consome cerca de 1 a 1,5 L/h sem gerar KM. Sempre que a operação não exigir refrigeração do baú, desligue em paradas longas.'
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

function descreverArcoSvg(cx, cy, r, inicioGraus, fimGraus) {
  const start = polarParaCartesiano(cx, cy, r, fimGraus);
  const end = polarParaCartesiano(cx, cy, r, inicioGraus);
  const largeArcFlag = fimGraus - inicioGraus <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

// Painel Conta-Giros SVG (Zonas de RPM inspiradas no guia oficial Cargosoft)
function gerarSvgContaGirosRpm(ind) {
  const pctVerde = Math.max(0, Math.min(100, Number(ind.faixa_economica_pct || 0)));
  const pctExtra = Math.max(0, Math.min(100, Number(ind.extra_economica_pct || 0)));
  const pctAmarela = Math.max(0, Math.min(100, Number(ind.faixa_amarela_pct || 0)));
  const pctTransicao = Math.max(0, Math.min(100, 100 - pctVerde - pctAmarela));

  // Ângulo do ponteiro (-90° = esquerda/0 RPM, 0° = topo/1500 RPM, +90° = direita/3000 RPM)
  // Quanto maior o domínio na faixa extra econômica e verde, mais o ponteiro fica na zona ideal (-35° a -10°)
  let anguloPonteiro = -22;
  let zonaTexto = 'ZONA IDEAL (TORQUE PLENO)';
  let corBadgeZona = '#15803D';
  let bgBadgeZona = '#DCFCE7';

  if (pctAmarela > 5) {
    anguloPonteiro = 48;
    zonaTexto = 'ATENÇÃO: GIRO ALTO (AMARELA)';
    corBadgeZona = '#B91C1C';
    bgBadgeZona = '#FEE2E2';
  } else if (pctVerde < 55) {
    anguloPonteiro = 14;
    zonaTexto = 'FAIXA BRANCA (TRANSIÇÃO)';
    corBadgeZona = '#B45309';
    bgBadgeZona = '#FEF3C7';
  } else if (pctExtra >= 35) {
    anguloPonteiro = -34;
    zonaTexto = 'PONTO EXTRA ECONÔMICO';
    corBadgeZona = '#15803D';
    bgBadgeZona = '#DCFCE7';
  }

  const cx = 130;
  const cy = 118;
  const r = 84;

  // Zonas do tacômetro: -90° a +90° (180° totais)
  const arcoBaixa = descreverArcoSvg(cx, cy, r, -90, -45);      // 0 a 1000 RPM (cinza)
  const arcoExtra = descreverArcoSvg(cx, cy, r, -45, -25);      // 1000 a 1300 RPM (verde escuro - 1º terço)
  const arcoVerde = descreverArcoSvg(cx, cy, r, -25, 5);        // 1300 a 1600 RPM (verde vibrante)
  const arcoBranca = descreverArcoSvg(cx, cy, r, 5, 35);        // 1600 a 2000 RPM (transição)
  const arcoAmarela = descreverArcoSvg(cx, cy, r, 35, 70);      // 2000 a 2500 RPM (amarela)
  const arcoVermelha = descreverArcoSvg(cx, cy, r, 70, 90);     // > 2500 RPM (vermelha)

  const pontaPonteiro = polarParaCartesiano(cx, cy, 68, anguloPonteiro);

  return `
    <div class="rx-visual-card">
      <div class="rx-visual-title">
        <strong>Painel de Operação de RPM</strong>
        <span>Onde o ponteiro trabalhou na rota</span>
      </div>
      <div class="rx-gauge-wrap">
        <svg viewBox="0 0 260 145" class="rx-gauge-svg" role="img" aria-label="Conta-giros de zonas de RPM">
          <path d="${arcoBaixa}" fill="none" stroke="#CBD5E1" stroke-width="18" />
          <path d="${arcoExtra}" fill="none" stroke="#15803D" stroke-width="18" />
          <path d="${arcoVerde}" fill="none" stroke="#22C55E" stroke-width="18" />
          <path d="${arcoBranca}" fill="none" stroke="#94A3B8" stroke-width="18" />
          <path d="${arcoAmarela}" fill="none" stroke="#F59E0B" stroke-width="18" />
          <path d="${arcoVermelha}" fill="none" stroke="#DC2626" stroke-width="18" />

          <text x="34" y="122" font-size="9" font-weight="700" fill="#64748B" text-anchor="middle">0</text>
          <text x="64" y="54" font-size="9" font-weight="700" fill="#15803D" text-anchor="middle">10</text>
          <text x="130" y="25" font-size="9" font-weight="700" fill="#15803D" text-anchor="middle">15</text>
          <text x="196" y="54" font-size="9" font-weight="700" fill="#B45309" text-anchor="middle">20</text>
          <text x="226" y="122" font-size="9" font-weight="700" fill="#DC2626" text-anchor="middle">30</text>
          <text x="130" y="92" font-size="8.5" font-weight="600" fill="#64748B" text-anchor="middle">RPM x 100</text>

          <line x1="${cx}" y1="${cy}" x2="${pontaPonteiro.x.toFixed(1)}" y2="${pontaPonteiro.y.toFixed(1)}" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round" />
          <circle cx="${cx}" cy="${cy}" r="7" fill="#0F172A" />
          <circle cx="${cx}" cy="${cy}" r="3" fill="#FFFFFF" />
        </svg>
        <div class="rx-zone-pill" style="background:${bgBadgeZona}; color:${corBadgeZona};">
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

// Gráfico de Rosca SVG (Composição do Tempo em Movimento)
function gerarSvgRoscaDistribuicao(ind) {
  const extra = Math.max(0, Number(ind.extra_economica_pct || 0));
  const verdeTotal = Math.max(extra, Number(ind.faixa_economica_pct || 0));
  const embalo = Math.max(0, Number(ind.embalo_pct || 0));
  const amarela = Math.max(0, Number(ind.faixa_amarela_pct || 0));

  // Embalo na Sascar faz parte da faixa verde com inércia; separamos para visualização didática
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
  const r = 46;
  const circunferencia = 2 * Math.PI * r;
  let offsetAcumulado = 0;

  const circulosSvg = fatias
    .filter((f) => f.valor > 0.2)
    .map((f) => {
      const pctNorm = (f.valor / soma) * 100;
      const dash = (pctNorm / 100) * circunferencia;
      const circle = `<circle cx="64" cy="64" r="${r}" fill="transparent" stroke="${f.cor}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${circunferencia.toFixed(2)}" stroke-dashoffset="${(-offsetAcumulado).toFixed(2)}" />`;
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
        <svg viewBox="0 0 128 128" class="rx-donut-svg" role="img" aria-label="Gráfico de rosca da condução">
          <circle cx="64" cy="64" r="${r}" fill="transparent" stroke="#E2E8F0" stroke-width="18" />
          <g transform="rotate(-90 64 64)">
            ${circulosSvg}
          </g>
          <text x="64" y="61" text-anchor="middle" font-size="14" font-weight="800" fill="#0F172A">${fmtNum(verdeTotal, 0)}%</text>
          <text x="64" y="74" text-anchor="middle" font-size="8" font-weight="700" fill="#64748B">FAIXA VERDE</text>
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
  const ind = av.indicadores || {};
  const ev = av.eventos_risco || {};
  const pt = av.pontuacao || {};
  const regra = data.regra_aplicada || {};
  const listaEventos = data.historico_infracoes || [];

  const isSemCondutor = Number(mot.id_motorista) === 0;
  const primeiroNome = isSemCondutor ? 'Equipe' : extrairPrimeiroNomeInstrutor(mot.nome_motorista);

  const metaAmarelaComAcel = Number(ind.meta_faixa_amarela_com_acel_max_pct ?? regra.meta_faixa_amarela_com_acel_max_pct ?? 1);
  const metaAmarelaSemAcel = Number(ind.meta_faixa_amarela_sem_acel_max_pct ?? regra.meta_faixa_amarela_sem_acel_max_pct ?? 3);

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

  // Monta cards de semáforo (verde = No Alvo | amarelo = Ajustar Pedal | vermelho = Foco Imediato)
  const cardsSemaforo = [];

  // 1. Faixa Econômica
  if (ind.faixa_economica_pct >= regra.meta_faixa_economica_pct) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'NO ALVO',
      titulo: `Faixa Econômica: ${fmtNum(ind.faixa_economica_pct, 1)}% (Meta ≥ ${regra.meta_faixa_economica_pct}%)`,
      texto: 'Excelente! Você manteve o motor na zona de torque pleno, extraindo força com menor consumo de diesel.'
    });
  } else {
    const isTransicao = (ind.faixa_amarela_com_acel_pct ?? 0) <= metaAmarelaComAcel;
    cardsSemaforo.push({
      nivel: ind.faixa_economica_pct >= regra.meta_faixa_economica_pct * 0.75 ? 'amarelo' : 'vermelho',
      badge: 'AJUSTAR MARCHA',
      titulo: `Faixa Econômica: ${fmtNum(ind.faixa_economica_pct, 1)}% (Meta ≥ ${regra.meta_faixa_economica_pct}%)`,
      texto: isTransicao
        ? 'Você não esticou na amarela, mas rodou muito na faixa branca de transição. Antecipe a troca para marchas mais altas e estabilize entre 1.200 e 1.600 RPM.'
        : BASE_CONHECIMENTO_INSTRUTOR.faixa_verde.dica_pratica
    });
  }

  // 2. Ponto Extra Econômico
  if (ind.extra_economica_pct >= regra.meta_extra_economica_pct) {
    cardsSemaforo.push({
      nivel: 'verde',
      badge: 'FAIXA DE OURO',
      titulo: `1º Terço do Verde: ${fmtNum(ind.extra_economica_pct, 1)}% (Meta ≥ ${regra.meta_extra_economica_pct}%)`,
      texto: 'Ótimo controle do acelerador em cruzeiro, trabalhando no início da faixa verde.'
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
    const detalhePico = picoVel > 0 ? ` • Pico ${picoVel} km/h` : '';
    cardsSemaforo.push({
      nivel: 'vermelho',
      badge: `-${fmtNum(regra.desconto_excesso_velocidade, 0)} PTS NA NOTA`,
      titulo: `Excesso de Velocidade: ${ev.excesso_velocidade} ocorrências${detalhePico}`,
      texto: BASE_CONHECIMENTO_INSTRUTOR.velocidade.dica_pratica
    });
  }

  // 6. Direção Preventiva (Freadas / Arrancadas)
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

  // 7. Lembrete de Cinto (se houver alertas)
  const qtdCinto = listaEventos.filter((e) => Number(e.id_evento) === 211).length;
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
        ${gerarSvgContaGirosRpm(ind)}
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
    item.quantidade += 1;
    item.duracao_total_seg += Number(e.tempo_duracao_seg || 0);
    if (e.placa) item.placas.add(e.placa);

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
