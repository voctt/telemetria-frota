// ============================================================================
// CORE.JS — NÚCLEO DE CONEXÃO, CACHE LEVE, FORMATAÇÃO E NAVEGAÇÃO
// ============================================================================

const API_BASE = 'https://api-telemetria-sascar.klapowsko.workers.dev';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de cache na sessão do navegador

function fmtNum(valor, casas = 1) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas
  });
}

function fmtInt(valor) {
  return Math.round(Number(valor || 0)).toLocaleString('pt-BR');
}

function mostrarToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3600);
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

function classeNota(nota) {
  const n = Number(nota || 0);
  if (n >= 70) return 'nota-alta';
  if (n >= 50) return 'nota-media';
  return 'nota-baixa';
}

// Consulta GET com suporte a cache em sessionStorage para evitar tráfego repetido
async function apiGet(paramsObj, usarCache = false, forcarAtualizacao = false) {
  const url = new URL(API_BASE);
  Object.entries(paramsObj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  const chaveCache = `cache_tel_${url.search}`;
  if (usarCache && !forcarAtualizacao) {
    try {
      const salvo = sessionStorage.getItem(chaveCache);
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (Date.now() - parsed.ts < CACHE_TTL_MS) {
          return parsed.data;
        }
      }
    } catch (_) {}
  }

  const resp = await fetch(url.toString());
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }

  if (usarCache) {
    try {
      sessionStorage.setItem(chaveCache, JSON.stringify({ ts: Date.now(), data: json }));
    } catch (_) {}
  }

  return json;
}

async function apiPost(acao, payload) {
  const url = `${API_BASE}/?acao=${encodeURIComponent(acao)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const json = await resp.json();
  if (!resp.ok || json.sucesso === false) {
    throw new Error(json.erro || `Erro HTTP ${resp.status}`);
  }
  // Limpa cache de leitura após alteração de parâmetros/dados
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith('cache_tel_'))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch (_) {}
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

function configurarAbas() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      ativarAba(target);
      if (target === 'tab-fechamento' && typeof carregarListaFechamentos === 'function') {
        carregarListaFechamentos();
      }
      if (target === 'tab-parametros' && typeof carregarRegras === 'function') {
        carregarRegras();
      }
    });
  });
}

async function carregarStatusECadastros() {
  try {
    const [statusData, baseData] = await Promise.all([
      apiGet({ acao: 'status' }, true),
      apiGet({ acao: 'filtros_base' }, true)
    ]);

    const deltasTot = statusData?.resumo_armazenamento?.deltas_armazenados?.total || 0;
    const veicTot = statusData?.resumo_armazenamento?.veiculos_frota_telemetria || 0;
    document.getElementById('statusTexto').textContent =
      `D1 Online • ${veicTot} veículos • ${fmtInt(deltasTot)} trechos`;

    const selPlacaRanking = document.getElementById('filtroPlaca');
    const selPlacaRaiox = document.getElementById('raioxPlaca');
    (baseData.veiculos || []).forEach((v) => {
      const label = v.descricao_equipamento ? `${v.placa} — ${v.descricao_equipamento}` : v.placa;
      selPlacaRanking.add(new Option(label, v.placa));
      selPlacaRaiox.add(new Option(label, v.placa));
    });

    const selMotRaiox = document.getElementById('raioxMotorista');
    (baseData.motoristas || []).forEach((m) => {
      selMotRaiox.add(new Option(m.nome, m.id_motorista));
    });
  } catch (err) {
    document.getElementById('statusTexto').textContent = 'Falha ao conectar API';
    mostrarToast(`Erro de conexão: ${err.message}`);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  configurarAbas();

  const datas = obterDatasMesAtual();
  document.getElementById('filtroInicio').value = '2026-11-30';
  document.getElementById('filtroFim').value = datas.fim;
  document.getElementById('raioxInicio').value = '2026-11-30';
  document.getElementById('raioxFim').value = datas.fim;
  document.getElementById('fechCompetencia').value = datas.competencia;

  if (typeof inicializarRanking === 'function') inicializarRanking();
  if (typeof inicializarRaioX === 'function') inicializarRaioX();
  if (typeof inicializarFechamento === 'function') inicializarFechamento();
  if (typeof inicializarParametros === 'function') inicializarParametros();

  await carregarStatusECadastros();
  if (typeof carregarRanking === 'function') {
    await carregarRanking(false);
  }
});
