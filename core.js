// ============================================================================
// CORE.JS — INFRAESTRUTURA COMPARTILHADA, CACHE DE SESSÃO E GOVERNANÇA DE ABAS
// ============================================================================

const API_BASE = 'https://api-telemetria-sascar.klapowsko.workers.dev';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de cache na sessão para navegação instantânea
const CHAVE_SESSAO_DIRETORIA = 'voctt_telemetria_diretoria_ok';
const SENHA_EXECUTIVA_PADRAO = 'CARGOSOFT2027';

let abaPendenteDesbloqueio = null;

function isAcessoDiretoriaLiberado() {
  try {
    return sessionStorage.getItem(CHAVE_SESSAO_DIRETORIA) === '1';
  } catch (_) {
    return false;
  }
}

function definirAcessoDiretoria(liberado) {
  try {
    if (liberado) {
      sessionStorage.setItem(CHAVE_SESSAO_DIRETORIA, '1');
    } else {
      sessionStorage.removeItem(CHAVE_SESSAO_DIRETORIA);
    }
  } catch (_) {}
  atualizarEstadoVisualAbasDiretoria();
}

function atualizarEstadoVisualAbasDiretoria() {
  const liberado = isAcessoDiretoriaLiberado();
  const btnPerfil = document.getElementById('btnAlternarPerfilDiretoria');
  const roleIcon = document.getElementById('roleIcon');
  const roleTexto = document.getElementById('roleTexto');

  if (btnPerfil && roleIcon && roleTexto) {
    if (liberado) {
      btnPerfil.className = 'role-pill role-diretoria';
      roleIcon.textContent = '🔓';
      roleTexto.textContent = 'Perfil: Diretoria';
    } else {
      btnPerfil.className = 'role-pill role-operacional';
      roleIcon.textContent = '🔒';
      roleTexto.textContent = 'Perfil: Operacional';
    }
  }

  document.querySelectorAll('.tab-btn[data-restrita="1"]').forEach((btn) => {
    const ico = btn.querySelector('.tab-lock-ico');
    if (liberado) {
      btn.classList.remove('locked');
      if (ico) ico.textContent = '🔓';
    } else {
      btn.classList.add('locked');
      if (ico) ico.textContent = '🔒';
    }
  });

  // Se bloqueou enquanto estava em uma aba restrita, retorna para o Ranking
  if (!liberado) {
    const abaAtiva = document.querySelector('.tab-btn.active');
    if (abaAtiva && abaAtiva.dataset.restrita === '1') {
      ativarAba('tab-ranking');
    }
  }
}

function abrirModalDesbloqueioDiretoria(tabDestino = null) {
  abaPendenteDesbloqueio = tabDestino;
  const modal = document.getElementById('modalAcessoDiretoria');
  const input = document.getElementById('inputSenhaDiretoria');
  if (!modal) return;
  if (input) input.value = '';
  modal.style.display = 'flex';
  modal.setAttribute('aria-hidden', 'false');
  setTimeout(() => input?.focus(), 60);
}

function fecharModalDesbloqueioDiretoria() {
  const modal = document.getElementById('modalAcessoDiretoria');
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  abaPendenteDesbloqueio = null;
}

function confirmarDesbloqueioDiretoria() {
  const input = document.getElementById('inputSenhaDiretoria');
  const digitado = String(input?.value || '').trim().toUpperCase();
  if (!digitado) {
    mostrarToast('Informe a senha executiva para liberar as abas restritas.');
    return;
  }
  if (digitado !== SENHA_EXECUTIVA_PADRAO) {
    mostrarToast('Senha executiva incorreta.');
    input?.focus();
    return;
  }

  const destino = abaPendenteDesbloqueio;
  definirAcessoDiretoria(true);
  fecharModalDesbloqueioDiretoria();
  mostrarToast('Acesso Diretoria desbloqueado com sucesso.');

  if (destino) {
    navegarParaAba(destino);
  }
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
      const restrita = btn.dataset.restrita === '1';

      if (restrita && !isAcessoDiretoriaLiberado()) {
        abrirModalDesbloqueioDiretoria(target);
        return;
      }

      navegarParaAba(target);
    });
  });

  const btnPerfil = document.getElementById('btnAlternarPerfilDiretoria');
  if (btnPerfil) {
    btnPerfil.addEventListener('click', () => {
      if (isAcessoDiretoriaLiberado()) {
        definirAcessoDiretoria(false);
        mostrarToast('Modo Operacional ativado: abas da Diretoria bloqueadas.');
      } else {
        abrirModalDesbloqueioDiretoria(null);
      }
    });
  }

  document.getElementById('btnFecharModalDiretoria')?.addEventListener('click', fecharModalDesbloqueioDiretoria);
  document.getElementById('btnCancelarDiretoria')?.addEventListener('click', fecharModalDesbloqueioDiretoria);
  document.getElementById('btnConfirmarDiretoria')?.addEventListener('click', confirmarDesbloqueioDiretoria);
  document.getElementById('inputSenhaDiretoria')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmarDesbloqueioDiretoria();
    }
  });

  atualizarEstadoVisualAbasDiretoria();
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

    const selPlaca = document.getElementById('filtroPlaca');
    const selRxPlaca = document.getElementById('raioxPlaca');
    (filtrosData.veiculos || []).forEach((v) => {
      const opt1 = new Option(`${v.placa} — ${v.descricao_equipamento || 'Frota'}`, v.placa);
      const opt2 = new Option(`${v.placa} — ${v.descricao_equipamento || 'Frota'}`, v.placa);
      selPlaca.add(opt1);
      selRxPlaca.add(opt2);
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

document.addEventListener('DOMContentLoaded', async () => {
  configurarNavegacaoAbas();
  if (typeof inicializarRanking === 'function') inicializarRanking();
  if (typeof inicializarRaioX === 'function') inicializarRaioX();
  if (typeof inicializarFechamento === 'function') inicializarFechamento();
  if (typeof inicializarParametros === 'function') inicializarParametros();
  if (typeof inicializarExecutiva === 'function') inicializarExecutiva();

  await carregarBaseInicial();
  if (typeof carregarRanking === 'function') await carregarRanking(false);
});
