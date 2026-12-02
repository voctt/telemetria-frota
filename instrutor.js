// ============================================================================
// INSTRUTOR.JS — BASE DE CONHECIMENTO & MOTOR DE ORIENTAÇÃO PERSONALIZADA
// ============================================================================

const BASE_CONHECIMENTO_INSTRUTOR = {
  faixa_verde: {
    titulo: 'Faixa Econômica (Torque Pleno)',
    dica_pratica:
      'Mantenha o ponteiro do conta-giros dentro da faixa verde (entre 1.200 e 1.600 RPM). Ali o motor entrega força máxima com a mistura ideal de ar e diesel, garantindo média e preservação mecânica.'
  },
  extra_economica: {
    titulo: 'Ponto Extra Econômico (1º Terço do Verde)',
    dica_pratica:
      'Divida mentalmente a área verde em três partes e tente trabalhar com o ponteiro no 1º terço em velocidade de cruzeiro. É nessa faixa inicial que sai o melhor resultado na bomba de combustível.'
  },
  embalo: {
    titulo: 'Aproveitamento de Inércia / Embalo (Cut-Off)',
    dica_pratica:
      'Ao avistar lombadas, rotatórias, semáforos ou descidas, antecipe a desaceleração tirando o pé do acelerador com antecedência e mantendo a marcha engatada. O módulo corta 100% da injeção de diesel a custo zero. Nunca utilize banguela.'
  },
  amarela_com_acel: {
    titulo: 'Não Esticar a Marcha (Mito do Torque)',
    dica_pratica:
      'Passou da faixa verde acelerando, o torque cai: o caminhão só faz barulho, perde força e bebe diesel. Realize as trocas de marcha com suavidade antes de sair da área verde.'
  },
  amarela_sem_acel: {
    titulo: 'Dosagem de Giro no Freio Motor',
    dica_pratica:
      'Em descidas longas, inicie a redução de marcha antes de o giro subir demais para aproveitar o freio motor dentro da rotação segura sem sobrecarregar o cabeçote.'
  },
  parado_ligado: {
    titulo: 'Veículo Parado e Ligado',
    dica_pratica:
      'Um motor diesel parado ligado consome cerca de 1 a 1,5 litro por hora sem produzir quilometragem. Sempre que a operação não exigir refrigeração ativa do baú, desligue o veículo em paradas prolongadas.'
  },
  velocidade: {
    titulo: 'Controle de Velocidade de Cruzeiro',
    dica_pratica:
      'Manter velocidade constante dentro do limite da via evita multas, reduz o risco na estrada e melhora a média. Baixar o ritmo em apenas 3 a 4 km/h nas descidas e retas elimina os excessos pontuais.'
  },
  direcao_preventiva: {
    titulo: 'Direção Defensiva e Antecipação',
    dica_pratica:
      'Mantenha distância segura do veículo à frente e amplo campo de visão. Conduzir por antecipação evita freadas e arrancadas bruscas, poupando pneus, lonas de freio e transmissão.'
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

  const pontosPositivos = [];
  const pontosMelhoria = [];

  // 1. Saudação e leitura humana contextualizada pelo período e nota
  const saudacao = isSemCondutor
    ? 'Auditoria Técnica de Veículo Sem Condutor Logado'
    : `Olá, ${primeiroNome}! Tudo bem?`;

  const textoPosicao =
    !isSemCondutor && posicaoRanking && Number(posicaoRanking) > 0
      ? ` ocupando atualmente o #${posicaoRanking}º lugar no ranking do período`
      : '';

  let resumoGeral = '';
  if (isSemCondutor) {
    resumoGeral = `Este relatório consolida a rodagem registrada sem identificação de motorista no teclado. É fundamental garantir o login individual antes da partida para que o desempenho seja atribuído corretamente ao condutor.`;
  } else if (pt.nota_final >= 85 && pt.descontos_aplicados === 0) {
    resumoGeral = `Parabéns pelo padrão de condução neste período! Você fechou com nota ${fmtNum(pt.nota_final, 1)}${textoPosicao}, trabalhando com giro inteligente, preservação mecânica e direção preventiva exemplar. Continue nesse ritmo para garantir a bonificação.`;
  } else if (pt.nota_final >= 65) {
    resumoGeral = `Você fechou o período com nota ${fmtNum(pt.nota_final, 1)}${textoPosicao} e já demonstra pontos muito sólidos ao volante. Com pequenos ajustes finos no tempo de troca de marcha e antecipação de pedal, você ganha média e sobe ainda mais sua pontuação.`;
  } else {
    resumoGeral = `Preparamos este raio-x para te apoiar na condução do dia a dia (nota atual ${fmtNum(pt.nota_final, 1)}${textoPosicao}). O segredo aqui não é correr mais ou esticar marcha, mas usar a força inteligente da Faixa Verde e o embalo do caminhão para melhorar sua média e sua pontuação.`;
  }

  // 2. Pontos Fortes (o que o motorista já faz bem e deve manter)
  if (ind.faixa_economica_pct >= regra.meta_faixa_economica_pct) {
    pontosPositivos.push(
      `Domínio da Faixa Econômica (${fmtNum(ind.faixa_economica_pct, 1)}% vs. meta ≥ ${regra.meta_faixa_economica_pct}%): você manteve o motor na zona ideal de torque, extraindo força plena com menor consumo de diesel.`
    );
  }

  if (ind.extra_economica_pct >= regra.meta_extra_economica_pct) {
    pontosPositivos.push(
      `Trabalho na Faixa de Ouro (${fmtNum(ind.extra_economica_pct, 1)}% no 1º terço do verde vs. meta ≥ ${regra.meta_extra_economica_pct}%): excelente controle do pedal em velocidade de cruzeiro.`
    );
  }

  if (ind.embalo_pct >= regra.meta_embalo_pct) {
    pontosPositivos.push(
      `Aproveitamento inteligente de inércia/embalo (${fmtNum(ind.embalo_pct, 1)}% vs. meta ≥ ${regra.meta_embalo_pct}%): ótimo uso da energia do caminhão engrenado sem gastar diesel à toa.`
    );
  }

  if ((ind.faixa_amarela_com_acel_pct ?? 0) <= metaAmarelaComAcel) {
    pontosPositivos.push(
      `Preservação mecânica exemplar (${fmtNum(ind.faixa_amarela_com_acel_pct ?? 0, 1)}% na Faixa Amarela c/ aceleração, dentro do limite ≤ ${metaAmarelaComAcel}%): praticamente zero marcha esticada em giro alto.`
    );
  }

  if (ev.excesso_velocidade === 0) {
    pontosPositivos.push(
      `Respeito integral aos limites de velocidade: zero infrações registradas no período, garantindo segurança e economia de combustível.`
    );
  }

  if (ev.freada_brusca === 0 && ev.aceleracao_brusca === 0) {
    pontosPositivos.push(
      `Condução preventiva suave: zero freadas ou arrancadas bruscas, poupando pneus, lonas de freio e conjunto de transmissão.`
    );
  }

  // 3. Plano Prático de Evolução (cruzando causas reais e ações práticas no pedal)
  if (ind.faixa_economica_pct < regra.meta_faixa_economica_pct) {
    if ((ind.faixa_amarela_com_acel_pct ?? 0) <= metaAmarelaComAcel) {
      pontosMelhoria.push(
        `Ganhar tempo na Faixa Verde (${fmtNum(ind.faixa_economica_pct, 1)}% vs. meta ≥ ${regra.meta_faixa_economica_pct}%): você não está esticando até a faixa amarela, mas está rodando bastante na faixa branca de transição. Antecipe a passagem para marchas mais altas e estabilize o ponteiro entre 1.200 e 1.600 RPM.`
      );
    } else {
      pontosMelhoria.push(
        `Concentrar o giro na Faixa Econômica (${fmtNum(ind.faixa_economica_pct, 1)}% vs. meta ≥ ${regra.meta_faixa_economica_pct}%): ${BASE_CONHECIMENTO_INSTRUTOR.faixa_verde.dica_pratica}`
      );
    }
  }

  if (ind.extra_economica_pct < regra.meta_extra_economica_pct) {
    pontosMelhoria.push(
      `Buscar o 1º Terço da Faixa Verde (${fmtNum(ind.extra_economica_pct, 1)}% vs. meta ≥ ${regra.meta_extra_economica_pct}%): ${BASE_CONHECIMENTO_INSTRUTOR.extra_economica.dica_pratica}`
    );
  }

  if (ind.embalo_pct < regra.meta_embalo_pct) {
    pontosMelhoria.push(
      `Antecipar desacelerações para aproveitar o embalo (${fmtNum(ind.embalo_pct, 1)}% vs. meta ≥ ${regra.meta_embalo_pct}%): ${BASE_CONHECIMENTO_INSTRUTOR.embalo.dica_pratica}`
    );
  }

  if ((ind.faixa_amarela_com_acel_pct ?? 0) > metaAmarelaComAcel) {
    pontosMelhoria.push(
      `Evitar esticar marcha na Faixa Amarela (${fmtNum(ind.faixa_amarela_com_acel_pct, 1)}% vs. limite ≤ ${metaAmarelaComAcel}%): ${BASE_CONHECIMENTO_INSTRUTOR.amarela_com_acel.dica_pratica}`
    );
  }

  if ((ind.faixa_amarela_sem_acel_pct ?? 0) > metaAmarelaSemAcel) {
    pontosMelhoria.push(
      `Dosar o giro no freio motor (${fmtNum(ind.faixa_amarela_sem_acel_pct, 1)}% vs. limite ≤ ${metaAmarelaSemAcel}%): ${BASE_CONHECIMENTO_INSTRUTOR.amarela_sem_acel.dica_pratica}`
    );
  }

  if (!ignorarParado && ind.parado_ligado_pct > regra.meta_parado_ligado_max_pct) {
    pontosMelhoria.push(
      `Reduzir motor ligado parado (${fmtNum(ind.parado_ligado_pct, 1)}% vs. limite ≤ ${regra.meta_parado_ligado_max_pct}%): ${BASE_CONHECIMENTO_INSTRUTOR.parado_ligado.dica_pratica}`
    );
  }

  if (ev.excesso_velocidade > regra.limite_excesso_velocidade) {
    const excessosReais = listaEventos.filter(
      (e) =>
        [217, 218, 228, 229, 230, 231].includes(Number(e.id_evento)) &&
        Number(e.velocidade_maxima) > Number(e.velocidade_referencia || 0)
    );
    const picoVel = excessosReais.reduce((max, e) => Math.max(max, Number(e.velocidade_maxima || 0)), 0);
    const detalhePico = picoVel > 0 ? ` (pico registrado de ${picoVel} km/h)` : '';
    pontosMelhoria.push(
      `Ajustar velocidade de cruzeiro (${ev.excesso_velocidade} ocorrências${detalhePico} > tolerância de ${regra.limite_excesso_velocidade}): você perdeu ${fmtNum(regra.desconto_excesso_velocidade, 1)} pontos aqui. ${BASE_CONHECIMENTO_INSTRUTOR.velocidade.dica_pratica}`
    );
  }

  if (ev.freada_brusca > regra.limite_freada_brusca || ev.aceleracao_brusca > regra.limite_aceleracao_brusca) {
    pontosMelhoria.push(
      `Condução por antecipação (${ev.freada_brusca} freadas bruscas / ${ev.aceleracao_brusca} acelerações bruscas): ${BASE_CONHECIMENTO_INSTRUTOR.direcao_preventiva.dica_pratica}`
    );
  }

  const qtdCinto = listaEventos.filter((e) => Number(e.id_evento) === 211).length;
  if (qtdCinto > 0) {
    pontosMelhoria.push(
      `Lembrete preventivo de segurança (${qtdCinto} alerta(s) de cinto de segurança): mesmo sem descontar pontos na régua, afivele o cinto antes de iniciar qualquer deslocamento, inclusive em manobras ou trechos curtos.`
    );
  }

  return {
    saudacao,
    resumo_geral: resumoGeral,
    pontos_positivos: pontosPositivos,
    pontos_melhoria: pontosMelhoria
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
    // Ignora leituras de velocidade menores que a referência (ruído de sensor em evento de velocidade)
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
