// ============================================================================
// CORE.JS — INFRAESTRUTURA COMPARTILHADA, CACHE DE SESSÃO E GOVERNANÇA DE ABAS
// ============================================================================

const API_BASE = 'https://api-telemetria-sascar.klapowsko.workers.dev';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de cache na sessão para navegação instantânea

let aplicacaoInicializada = false;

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

function formatarFilialCurta(filial) {
  const limpa = String(filial || '').trim();
  if (!limpa || limpa === 'SEM FILIAL VINCULADA') return 'Sem Filial';
  return limpa.replace(/^CARGOSOFT\s*-\s*/i, '').trim();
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
      (filtrosData.filiais || []).forEach((filial) => {
        selFilial.add(new Option(formatarFilialCurta(filial), filial));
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
      if (m.filial_kmm) opt.dataset.filial = m.filial_kmm;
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
