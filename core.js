// ============================================================================
// CORE.JS — INFRAESTRUTURA COMPARTILHADA, CACHE E MOTOR DE RÉGUAS POR PERFIL
// ============================================================================

const API_BASE = 'https://api-telemetria-sascar.klapowsko.workers.dev';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos de cache na sessão para navegação instantânea e economia de cota D1
const MARCADOR_REGRA_TRANSF = '||TRANSF:';

// Fonte Única da Verdade para equivalência entre bases de Frota KMM e Unidades RH KMM
const MAPA_EQUIVALENCIA_FILIAIS_KMM = Object.freeze({
  FORTALEZA: 'EUSEBIO',
  GOIANIA: 'AP DE GOIÂNIA',
  'AP DE GOIANIA': 'AP DE GOIÂNIA',
  'APARECIDA DE GOIANIA': 'AP DE GOIÂNIA',
  'APARECIDA DE GOIÂNIA': 'AP DE GOIÂNIA',
  MATRIZ: 'COLOMBO',
  'RIO DE JANEIRO': 'DUQUE DE CAXIAS',
  'SIMOES FILHO': 'SIMÕES FILHO',
  'RIBEIRAO PRETO': 'RIBEIRÃO PRETO',
  JABOATAO: 'CONTAGEM',
  LONDRINA: 'CAMBÉ'
});

let aplicacaoInicializada = false;
let cacheRegrasPorPerfil = null;

function isAcessoDiretoriaLiberado() {
  if (typeof obterSessaoAutenticada === 'function') {
    const sessao = obterSessaoAutenticada();
    return Boolean(sessao && sessao.diretoria);
  }
  return false;
}

function obterDatasMesAtual() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return {
    inicio: `${ano}-${mes}-01`,
    fim: `${ano}-${mes}-${dia}`,
    competencia: `${ano}-${mes}`
  };
}

function fmtNum(valor, casas = 1) {
  const n = Number(valor || 0);
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas
  });
}

function fmtInt(valor) {
  return Math.round(Number(valor || 0)).toLocaleString('pt-BR');
}

function normalizarFilialCanonica(filial) {
  const limpa = String(filial || '')
    .trim()
    .replace(/^CARGOSOFT\s*-\s*/i, '')
    .trim()
    .toUpperCase();
  if (!limpa || limpa === 'SEM FILIAL VINCULADA' || limpa === 'SEM FILIAL ALOCAÇÃO' || limpa === 'SEM FILIAL ALOCACAO') {
    return '';
  }
  return MAPA_EQUIVALENCIA_FILIAIS_KMM[limpa] || limpa;
}

function formatarFilialCurta(filial) {
  const canonica = normalizarFilialCanonica(filial);
  if (!canonica) return 'Sem Filial';
  return canonica;
}

function formatarMetaMotoristaKmm(m) {
  const partes = [];
  if (m?.matricula_kmm) partes.push(`Mat. ${m.matricula_kmm}`);
  const filialCurta = formatarFilialCurta(m?.filial_kmm);
  if (filialCurta && filialCurta !== 'Sem Filial') partes.push(filialCurta);
  return partes.join(' • ');
}

function mostrarToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

// Semáforo dinâmico baseado na nota mínima de corte da régua vigente
function classeNota(nota, notaMinima = 50) {
  const n = Number(nota || 0);
  const corte = Number(notaMinima || 50);
  if (n >= corte + 15) return 'nota-alta';  // Verde: meta consolidada (>= 65 com corte 50)
  if (n >= corte) return 'nota-media';      // Amarelo: zona de corte / atenção (50 a 64,9)
  return 'nota-baixa';                      // Vermelho: abaixo da nota mínima (< 50)
}

function limparCacheApi() {
  cacheRegrasPorPerfil = null;
  try {
    const chaves = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('sascar_cache_')) chaves.push(k);
    }
    chaves.forEach((k) => sessionStorage.removeItem(k));
  } catch (_) {}
}

async function apiGet(params, usarCache = true, forcarAtualizacao = false) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v).trim());
    }
  });

  const url = `${API_BASE}/?${qs.toString()}`;
  const cacheKey = `sascar_cache_${qs.toString()}`;

  if (usarCache && !forcarAtualizacao) {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.ts < CACHE_TTL_MS) {
          return parsed.data;
        }
      }
    } catch (_) {}
  }

  const resp = await fetch(url);
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }

  if (usarCache) {
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: json }));
    } catch (_) {}
  }

  return json;
}

async function apiPost(acao, bodyObj) {
  const resp = await fetch(`${API_BASE}/?acao=${encodeURIComponent(acao)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj)
  });
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }
  limparCacheApi();
  return json;
}

// ============================================================================
// MOTOR DE RÉGUAS POR PERFIL OPERACIONAL (DISTRIBUIÇÃO VS. TRANSFERÊNCIA)
// ============================================================================
function normalizarObjetoRegra(raw = {}, fallback = {}) {
  const base = {
    id_regra: raw.id_regra ?? fallback.id_regra ?? null,
    nome_regra_limpo: raw.nome_regra_limpo ?? fallback.nome_regra_limpo ?? 'Régua Padrão',
    vigencia_inicio: raw.vigencia_inicio ?? fallback.vigencia_inicio ?? '',
    vigencia_fim: raw.vigencia_fim ?? fallback.vigencia_fim ?? null,
    distancia_minima_km: Number(raw.distancia_minima_km ?? fallback.distancia_minima_km ?? 500),
    nota_minima: Number(raw.nota_minima ?? fallback.nota_minima ?? 50),
    pontos_premiacao_max: Number(raw.pontos_premiacao_max ?? fallback.pontos_premiacao_max ?? 1000),
    meta_faixa_economica_pct: Number(raw.meta_faixa_economica_pct ?? fallback.meta_faixa_economica_pct ?? 70),
    peso_faixa_economica: Number(raw.peso_faixa_economica ?? fallback.peso_faixa_economica ?? 35),
    meta_embalo_pct: Number(raw.meta_embalo_pct ?? fallback.meta_embalo_pct ?? 35),
    peso_embalo: Number(raw.peso_embalo ?? fallback.peso_embalo ?? 20),
    meta_extra_economica_pct: Number(raw.meta_extra_economica_pct ?? fallback.meta_extra_economica_pct ?? 40),
    peso_extra_economica: Number(raw.peso_extra_economica ?? fallback.peso_extra_economica ?? 20),
    meta_faixa_amarela_com_acel_max_pct: Number(
      raw.meta_faixa_amarela_com_acel_max_pct ?? fallback.meta_faixa_amarela_com_acel_max_pct ?? 1
    ),
    peso_faixa_amarela_com_acel: Number(
      raw.peso_faixa_amarela_com_acel ?? fallback.peso_faixa_amarela_com_acel ?? 10
    ),
    meta_faixa_amarela_sem_acel_max_pct: Number(
      raw.meta_faixa_amarela_sem_acel_max_pct ?? fallback.meta_faixa_amarela_sem_acel_max_pct ?? 3
    ),
    peso_faixa_amarela_sem_acel: Number(
      raw.peso_faixa_amarela_sem_acel ?? fallback.peso_faixa_amarela_sem_acel ?? 5
    ),
    meta_parado_ligado_max_pct: Number(
      raw.meta_parado_ligado_max_pct ?? fallback.meta_parado_ligado_max_pct ?? 10
    ),
    peso_parado_ligado: Number(raw.peso_parado_ligado ?? fallback.peso_parado_ligado ?? 10),
    limite_excesso_velocidade: Number(
      raw.limite_excesso_velocidade ?? fallback.limite_excesso_velocidade ?? 10
    ),
    desconto_excesso_velocidade: Number(
      raw.desconto_excesso_velocidade ?? fallback.desconto_excesso_velocidade ?? 10
    ),
    limite_freada_brusca: Number(raw.limite_freada_brusca ?? fallback.limite_freada_brusca ?? 5),
    desconto_freada_brusca: Number(raw.desconto_freada_brusca ?? fallback.desconto_freada_brusca ?? 5),
    limite_aceleracao_brusca: Number(
      raw.limite_aceleracao_brusca ?? fallback.limite_aceleracao_brusca ?? 5
    ),
    desconto_aceleracao_brusca: Number(
      raw.desconto_aceleracao_brusca ?? fallback.desconto_aceleracao_brusca ?? 5
    )
  };
  base.meta_faixa_amarela_max_pct =
    base.meta_faixa_amarela_com_acel_max_pct + base.meta_faixa_amarela_sem_acel_max_pct;
  base.peso_faixa_amarela =
    base.peso_faixa_amarela_com_acel + base.peso_faixa_amarela_sem_acel;
  return base;
}

function extrairRegrasPorPerfil(regraBruta) {
  const raw = regraBruta || {};
  const nomeCompleto = String(raw.nome_regra || 'Régua Padrão');
  const idxMarcador = nomeCompleto.indexOf(MARCADOR_REGRA_TRANSF);

  let nomeLimpo = nomeCompleto.trim();
  let jsonTransf = null;

  if (idxMarcador !== -1) {
    nomeLimpo = nomeCompleto.slice(0, idxMarcador).trim();
    const parteJson = nomeCompleto.slice(idxMarcador + MARCADOR_REGRA_TRANSF.length).trim();
    try {
      jsonTransf = JSON.parse(parteJson);
    } catch (_) {
      jsonTransf = null;
    }
  }

  const dist = normalizarObjetoRegra({
    ...raw,
    nome_regra_limpo: nomeLimpo
  });
  dist.nome_regra = nomeLimpo;
  dist.perfil_operacao = 'DISTRIBUICAO';
  dist.perfil_label = 'Distribuição';

  const transf = normalizarObjetoRegra(
    {
      ...(jsonTransf || {}),
      id_regra: dist.id_regra,
      nome_regra_limpo: nomeLimpo,
      vigencia_inicio: dist.vigencia_inicio,
      vigencia_fim: dist.vigencia_fim
    },
    dist
  );
  transf.nome_regra = nomeLimpo;
  transf.perfil_operacao = 'TRANSFERENCIA';
  transf.perfil_label = 'Transferência';

  return {
    nome_regra_limpo: nomeLimpo,
    possui_config_transferencia: Boolean(jsonTransf),
    DISTRIBUICAO: dist,
    TRANSFERENCIA: transf
  };
}

async function carregarRegrasPorPerfilGlobais(forcarAtualizacao = false) {
  if (cacheRegrasPorPerfil && !forcarAtualizacao) {
    return cacheRegrasPorPerfil;
  }
  const resp = await apiGet({ acao: 'regras' }, true, forcarAtualizacao);
  const extraido = extrairRegrasPorPerfil(resp?.regra_ativa || {});
  extraido.historico_regras = (resp?.historico_regras || []).map((item) => ({
    ...item,
    perfis: extrairRegrasPorPerfil(item)
  }));
  cacheRegrasPorPerfil = extraido;
  return extraido;
}

function identificarPerfilOperacaoMotorista(reg = {}, placaFiltro = '', mapaVeiculos = null) {
  const portePred = String(reg.porte_veiculo_predominante || reg.porte_veiculo || '')
    .trim()
    .toUpperCase();
  if (portePred.includes('CARRETA')) return 'TRANSFERENCIA';
  if (portePred.includes('TRUCK') || portePred.includes('TOCO') || portePred.includes('3/4')) {
    return 'DISTRIBUICAO';
  }

  if (placaFiltro && mapaVeiculos instanceof Map) {
    const metaPlaca = mapaVeiculos.get(String(placaFiltro).trim().toUpperCase());
    const portePlaca = String(metaPlaca?.porte_veiculo || '').trim().toUpperCase();
    if (portePlaca.includes('CARRETA')) return 'TRANSFERENCIA';
    if (portePlaca) return 'DISTRIBUICAO';
  }

  const placas = Array.isArray(reg.placas_utilizadas) ? reg.placas_utilizadas : [];
  if (placas.length > 0 && mapaVeiculos instanceof Map) {
    for (const p of placas) {
      const metaV = mapaVeiculos.get(String(p || '').trim().toUpperCase());
      if (String(metaV?.porte_veiculo || '').toUpperCase().includes('CARRETA')) {
        return 'TRANSFERENCIA';
      }
    }
  }

  const cargo = String(reg.cargo_kmm || '').trim().toUpperCase();
  if (cargo.includes('CARRET')) return 'TRANSFERENCIA';

  return 'DISTRIBUICAO';
}

function calcularPontosIndicadorMenorMelhor(realPct, limiteMaxPct, pesoMax) {
  const real = Math.max(0, Number(realPct || 0));
  const limite = Math.max(0, Number(limiteMaxPct || 0));
  const peso = Math.max(0, Number(pesoMax || 0));
  if (peso <= 0) return 0;
  if (real <= limite) return peso;
  const tetoZero = limite > 0 ? limite * 3 : 5;
  if (real >= tetoZero) return 0;
  const fator = 1 - (real - limite) / (tetoZero - limite);
  return Math.max(0, peso * fator);
}

function recalcularAvaliacaoPorPerfil(indicadores = {}, eventosRisco = {}, kmRodado = 0, regraPerfil = {}, ignorarParado = true) {
  const r = normalizarObjetoRegra(regraPerfil);
  const ind = indicadores || {};
  const ev = eventosRisco || {};
  const km = Number(kmRodado || 0);

  const fxEcon = Number(ind.faixa_economica_pct || 0);
  const embalo = Number(ind.embalo_pct || 0);
  const extraEcon = Number(ind.extra_economica_pct || 0);
  const amarelaCom = Number(ind.faixa_amarela_com_acel_pct ?? 0);
  const amarelaSem = Number(ind.faixa_amarela_sem_acel_pct ?? 0);
  const parado = Number(ind.parado_ligado_pct || 0);

  const ptsFxEcon =
    r.meta_faixa_economica_pct > 0
      ? Math.min(1, Math.max(0, fxEcon / r.meta_faixa_economica_pct)) * r.peso_faixa_economica
      : r.peso_faixa_economica;

  const ptsEmbalo =
    r.meta_embalo_pct > 0
      ? Math.min(1, Math.max(0, embalo / r.meta_embalo_pct)) * r.peso_embalo
      : r.peso_embalo;

  const ptsExtraEcon =
    r.meta_extra_economica_pct > 0
      ? Math.min(1, Math.max(0, extraEcon / r.meta_extra_economica_pct)) * r.peso_extra_economica
      : r.peso_extra_economica;

  const ptsAmarelaCom = calcularPontosIndicadorMenorMelhor(
    amarelaCom,
    r.meta_faixa_amarela_com_acel_max_pct,
    r.peso_faixa_amarela_com_acel
  );

  const ptsAmarelaSem = calcularPontosIndicadorMenorMelhor(
    amarelaSem,
    r.meta_faixa_amarela_sem_acel_max_pct,
    r.peso_faixa_amarela_sem_acel
  );

  const ptsParado = ignorarParado
    ? r.peso_parado_ligado
    : calcularPontosIndicadorMenorMelhor(parado, r.meta_parado_ligado_max_pct, r.peso_parado_ligado);

  const somaPesos =
    r.peso_faixa_economica +
    r.peso_embalo +
    r.peso_extra_economica +
    r.peso_faixa_amarela_com_acel +
    r.peso_faixa_amarela_sem_acel +
    r.peso_parado_ligado;

  const somaPtsBruta =
    ptsFxEcon + ptsEmbalo + ptsExtraEcon + ptsAmarelaCom + ptsAmarelaSem + ptsParado;
  const notaBase = somaPesos > 0 ? Math.min(100, (somaPtsBruta / somaPesos) * 100) : 0;

  let descontos = 0;
  const alertasPenalidade = [];

  const qtdVel = Number(ev.excesso_velocidade || 0);
  if (qtdVel > r.limite_excesso_velocidade) {
    descontos += r.desconto_excesso_velocidade;
    alertasPenalidade.push(
      `Excesso de velocidade (${qtdVel} > ${r.limite_excesso_velocidade}): -${fmtNum(r.desconto_excesso_velocidade, 1)} pts`
    );
  }

  const qtdFreada = Number(ev.freada_brusca || 0);
  if (qtdFreada > r.limite_freada_brusca) {
    descontos += r.desconto_freada_brusca;
    alertasPenalidade.push(
      `Freada brusca (${qtdFreada} > ${r.limite_freada_brusca}): -${fmtNum(r.desconto_freada_brusca, 1)} pts`
    );
  }

  const qtdAcel = Number(ev.aceleracao_brusca || 0);
  if (qtdAcel > r.limite_aceleracao_brusca) {
    descontos += r.desconto_aceleracao_brusca;
    alertasPenalidade.push(
      `Aceleração brusca / Força G (${qtdAcel} > ${r.limite_aceleracao_brusca}): -${fmtNum(r.desconto_aceleracao_brusca, 1)} pts`
    );
  }

  const notaFinal = Math.max(0, Math.min(100, notaBase - descontos));
  const atingiuKmMinimo = km >= r.distancia_minima_km;
  const elegivelPremiacao = atingiuKmMinimo && notaFinal >= r.nota_minima;
  const pontosPremiacao = elegivelPremiacao
    ? Math.round((notaFinal / 100) * r.pontos_premiacao_max)
    : 0;

  return {
    indicadores: {
      ...ind,
      meta_faixa_economica_pct: r.meta_faixa_economica_pct,
      meta_embalo_pct: r.meta_embalo_pct,
      meta_extra_economica_pct: r.meta_extra_economica_pct,
      meta_faixa_amarela_com_acel_max_pct: r.meta_faixa_amarela_com_acel_max_pct,
      meta_faixa_amarela_sem_acel_max_pct: r.meta_faixa_amarela_sem_acel_max_pct,
      meta_faixa_amarela_max_pct: r.meta_faixa_amarela_max_pct,
      meta_parado_ligado_max_pct: r.meta_parado_ligado_max_pct,
      parado_ligado_ignorado: Boolean(ignorarParado)
    },
    pontuacao: {
      pts_faixa_economica: ptsFxEcon,
      pts_embalo: ptsEmbalo,
      pts_extra_economica: ptsExtraEcon,
      pts_faixa_amarela_com_acel: ptsAmarelaCom,
      pts_faixa_amarela_sem_acel: ptsAmarelaSem,
      pts_faixa_amarela: ptsAmarelaCom + ptsAmarelaSem,
      pts_parado_ligado: ptsParado,
      nota_base: notaBase,
      descontos_aplicados: descontos,
      alertas_penalidade: alertasPenalidade,
      nota_final: notaFinal,
      atingiu_km_minimo: atingiuKmMinimo,
      elegivel_premiacao: elegivelPremiacao,
      pontos_premiacao: pontosPremiacao
    },
    regra_aplicada: r
  };
}

function ativarAba(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === tabId);
  });
}

function navegarParaAba(target) {
  if (typeof usuarioPodeAcessarAba === 'function' && !usuarioPodeAcessarAba(target)) {
    mostrarToast('Seu perfil não possui permissão para acessar esta aba.');
    return;
  }

  ativarAba(target);
  if (target === 'tab-fechamento' && typeof carregarCompetenciasFechadas === 'function') {
    carregarCompetenciasFechadas();
  }
  if (target === 'tab-parametros' && typeof carregarRegras === 'function') {
    carregarRegras();
  }
  if (target === 'tab-executiva' && typeof renderizarCentralExecutiva === 'function') {
    renderizarCentralExecutiva();
  }
  if (target === 'tab-economia' && typeof renderizarAbaEconomia === 'function') {
    renderizarAbaEconomia();
  }
}

function configurarNavegacaoAbas() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      navegarParaAba(target);
    });
  });

  const btnSair = document.getElementById('btnSairSistema');
  if (btnSair) {
    btnSair.addEventListener('click', () => {
      if (typeof encerrarSessaoVoctt === 'function') {
        encerrarSessaoVoctt();
      }
    });
  }

  if (typeof obterSessaoAutenticada === 'function' && typeof aplicarPermissoesInterface === 'function') {
    const sessao = obterSessaoAutenticada();
    if (sessao) aplicarPermissoesInterface(sessao);
  }
}

async function carregarBaseInicial() {
  const datas = obterDatasMesAtual();
  document.getElementById('filtroInicio').value = datas.inicio;
  document.getElementById('filtroFim').value = datas.fim;
  document.getElementById('raioxInicio').value = datas.inicio;
  document.getElementById('raioxFim').value = datas.fim;
  document.getElementById('fechamentoMes').value = datas.competencia;
  document.getElementById('paramVigencia').value = datas.fim;

  try {
    const [statusData, filtrosData] = await Promise.all([
      apiGet({ acao: 'status' }, true, false),
      apiGet({ acao: 'filtros_base' }, true, false)
    ]);

    const frotaTotal = statusData?.resumo_armazenamento?.veiculos_frota_telemetria || 0;
    document.getElementById('statusTexto').textContent = `Base Online • ${frotaTotal} veículos ativos`;

    const selFilial = document.getElementById('filtroFilial');
    if (selFilial) {
      const filiaisUnicas = Array.from(
        new Set(
          (filtrosData.filiais || [])
            .map((f) => normalizarFilialCanonica(f))
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

      filiaisUnicas.forEach((filialCanonica) => {
        selFilial.add(new Option(filialCanonica, filialCanonica));
      });
    }

    const selPorte = document.getElementById('filtroPorte');
    if (selPorte) {
      const portesLista = Array.isArray(filtrosData.portes) && filtrosData.portes.length > 0
        ? filtrosData.portes
        : ['CARRETA', 'TRUCK / TOCO', '3/4'];
      portesLista.forEach((porte) => {
        selPorte.add(new Option(porte, porte));
      });
    }

    const selPlaca = document.getElementById('filtroPlaca');
    const selRxPlaca = document.getElementById('raioxPlaca');
    (filtrosData.veiculos || []).forEach((v) => {
      const modeloKmm = [v.marca_kmm, v.modelo_kmm].filter(Boolean).join(' ');
      const descVeiculo = modeloKmm
        ? `${modeloKmm}${v.porte_veiculo ? ` (${v.porte_veiculo})` : ''}`
        : (v.descricao_equipamento || 'Frota');
      const labelPlaca = `${v.placa} — ${descVeiculo}`;
      selPlaca.add(new Option(labelPlaca, v.placa));
      selRxPlaca.add(new Option(labelPlaca, v.placa));
    });

    const selRxMot = document.getElementById('raioxMotorista');
    (filtrosData.motoristas || []).forEach((m) => {
      const meta = formatarMetaMotoristaKmm(m);
      const label = meta ? `${m.nome} (${meta})` : m.nome;
      const opt = new Option(label, m.id_motorista);
      if (m.matricula_kmm) opt.dataset.matricula = m.matricula_kmm;
      if (m.filial_kmm) opt.dataset.filial = normalizarFilialCanonica(m.filial_kmm);
      selRxMot.add(opt);
    });
  } catch (err) {
    document.getElementById('statusTexto').textContent = 'Erro de conexão com Worker';
    mostrarToast(`Falha ao conectar: ${err.message}`);
  }
}

async function inicializarAplicacaoPosLogin() {
  if (aplicacaoInicializada) return;
  const sessao = typeof obterSessaoAutenticada === 'function' ? obterSessaoAutenticada() : null;
  if (!sessao) return;

  aplicacaoInicializada = true;
  configurarNavegacaoAbas();
  if (typeof inicializarRanking === 'function') inicializarRanking();
  if (typeof inicializarRaioX === 'function') inicializarRaioX();
  if (typeof inicializarFechamento === 'function') inicializarFechamento();
  if (typeof inicializarParametros === 'function') inicializarParametros();
  if (typeof inicializarExecutiva === 'function') inicializarExecutiva();

  await carregarBaseInicial();
  if (typeof carregarRanking === 'function') await carregarRanking(false);
}

document.addEventListener('DOMContentLoaded', async () => {
  const sessao = typeof obterSessaoAutenticada === 'function' ? obterSessaoAutenticada() : null;
  if (sessao) {
    await inicializarAplicacaoPosLogin();
  }
});
