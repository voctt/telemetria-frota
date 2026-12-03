/* ============================================================================
   LOGIN.JS — AUTENTICAÇÃO FIREBASE & CONTROLE DE PERMISSÕES POR USUÁRIO
   Painel de Telemetria & Eficiência de Condução | VOCTT / Cargosoft
   ============================================================================ */

const FIREBASE_API_KEY = "AIzaSyDT2fbjOk1TvkzJhiw_Wm5Xf9sIO1WH-PA";
const CHAVE_SESSAO_AUTH = "voctt_telemetria_usuario_auth_v1";

/**
 * MAPA DE PERMISSÕES POR E-MAIL (PARAMETRIZAÇÃO MANUAL)
 * Abas disponíveis:
 * - 'tab-ranking'    (1. Ranking & Auditoria)
 * - 'tab-raiox'      (2. Raio-X Individual & PDF)
 * - 'tab-fechamento' (3. Fechamento Mensal)
 * - 'tab-executiva'  (4. Central Executiva)
 * - 'tab-economia'   (5. Frota, Economia & Litros)
 * - 'tab-parametros' (6. Parâmetros & Régua)
 */
const PERMISSOES_USUARIOS_VOCTT = {
  "willian.klapowsko@cargosoft.com.br": {
    nome: "Willian Klapowsko",
    cargo: "Consultor de Frotas • Admin",
    diretoria: true,
    abas: [
      "tab-ranking",
      "tab-raiox",
      "tab-fechamento",
      "tab-executiva",
      "tab-economia",
      "tab-parametros"
    ]
  },
  "ivan.ias@cargosoft.com.br": {
    nome: "Ivan",
    cargo: "Diretoria",
    diretoria: true,
    abas: [
      "tab-ranking",
      "tab-raiox",
      "tab-fechamento",
      "tab-executiva",
      "tab-economia",
      "tab-parametros"
    ]
  },
  "alexandre.caf@cargosoft.com.br": {
    nome: "Alexandre",
    cargo: "Gestão de Frotas",
    diretoria: true,
    abas: [
      "tab-ranking",
      "tab-raiox",
      "tab-fechamento",
      "tab-executiva",
      "tab-economia"
    ]
  },
  "thayane.souza@cargosoft.com.br": {
    nome: "Thayane Souza",
    cargo: "Operacional",
    diretoria: false,
    abas: [
      "tab-ranking",
      "tab-raiox",
      "tab-fechamento"
    ]
  }
};

// Perfil aplicado caso um e-mail válido no Firebase ainda não esteja no mapa acima
const PERFIL_PADRAO_AUTENTICADO = {
  nome: "Usuário Cargosoft",
  cargo: "Operacional",
  diretoria: false,
  abas: ["tab-ranking", "tab-raiox", "tab-fechamento"]
};

let utilizadorAutenticado = null;

function resolverPermissoesPorEmail(email) {
  const emailNorm = String(email || "").trim().toLowerCase();
  if (PERMISSOES_USUARIOS_VOCTT[emailNorm]) {
    return {
      email: emailNorm,
      ...PERMISSOES_USUARIOS_VOCTT[emailNorm]
    };
  }

  // Fallback pelo prefixo antes do @ caso o domínio varie (.com vs .com.br)
  const prefixo = emailNorm.split("@")[0];
  const chaveEncontrada = Object.keys(PERMISSOES_USUARIOS_VOCTT).find(
    (k) => k.split("@")[0] === prefixo
  );
  if (chaveEncontrada) {
    return {
      email: emailNorm,
      ...PERMISSOES_USUARIOS_VOCTT[chaveEncontrada]
    };
  }

  const nomeFallback = prefixo
    ? prefixo
        .split(".")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(" ")
    : PERFIL_PADRAO_AUTENTICADO.nome;

  return {
    email: emailNorm,
    ...PERFIL_PADRAO_AUTENTICADO,
    nome: nomeFallback
  };
}

function obterSessaoAutenticada() {
  if (utilizadorAutenticado) return utilizadorAutenticado;
  try {
    const raw = sessionStorage.getItem(CHAVE_SESSAO_AUTH);
    if (!raw) return null;
    const dados = JSON.parse(raw);
    if (dados && dados.email && dados.idToken) {
      utilizadorAutenticado = dados;
      return dados;
    }
  } catch (_) {}
  return null;
}

function salvarSessaoAutenticada(sessao) {
  utilizadorAutenticado = sessao;
  try {
    sessionStorage.setItem(CHAVE_SESSAO_AUTH, JSON.stringify(sessao));
  } catch (_) {}
}

function encerrarSessaoVoctt() {
  utilizadorAutenticado = null;
  try {
    sessionStorage.removeItem(CHAVE_SESSAO_AUTH);
  } catch (_) {}
  window.location.reload();
}

function usuarioPodeAcessarAba(tabId) {
  const sessao = obterSessaoAutenticada();
  if (!sessao || !Array.isArray(sessao.abas)) return false;
  return sessao.abas.includes(tabId);
}

function aplicarPermissoesInterface(sessao) {
  if (!sessao) return;

  // 1. Atualiza pílula de identificação no cabeçalho
  const elNome = document.getElementById("usuarioLogadoNome");
  const elCargo = document.getElementById("usuarioLogadoCargo");
  if (elNome) elNome.textContent = sessao.nome || sessao.email;
  if (elCargo) elCargo.textContent = sessao.cargo || "Autenticado";

  // 2. Controla exibição e desbloqueio de cada botão de aba
  let temAbaExecutivaLiberada = false;

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const tabId = btn.dataset.tab;
    const permitido = sessao.abas.includes(tabId);
    const ico = btn.querySelector(".tab-lock-ico");

    if (permitido) {
      btn.style.display = "";
      btn.classList.remove("locked");
      if (ico) ico.textContent = "🔓";
      if (btn.dataset.restrita === "1") {
        temAbaExecutivaLiberada = true;
      }
    } else {
      btn.style.display = "none";
      btn.classList.add("locked");
      if (ico) ico.textContent = "🔒";
    }
  });

  // 3. Oculta o bloco escuro da Diretoria se o usuário não tiver nenhuma aba executiva
  const grupoExec = document.getElementById("tabsGroupExec");
  if (grupoExec) {
    grupoExec.style.display = temAbaExecutivaLiberada ? "flex" : "none";
  }

  // 4. Garante que a aba ativa seja uma aba permitida ao usuário
  const abaAtual = document.querySelector(".tab-btn.active");
  const tabAtualId = abaAtual?.dataset?.tab;
  if (!tabAtualId || !sessao.abas.includes(tabAtualId)) {
    const primeiraAba = sessao.abas[0] || "tab-ranking";
    if (typeof ativarAba === "function") {
      ativarAba(primeiraAba);
    }
  }
}

function injetarTelaBloqueioLogin() {
  if (document.getElementById("telaBloqueioLogin")) return;

  const telaLoginHtml = `
    <div id="telaBloqueioLogin" class="no-print">
      <div class="card-login-voctt">
        <img src="Logo VOCTT Telemetria.png" alt="VOCTT Telemetria" class="brand-logo-central" onerror="this.style.display='none'" />
        <div class="login-subtitulo-marca">Telemetria &amp; Eficiência de Condução</div>
        <div class="login-subtitulo-secundario">VOCTT Intelligence &bull; Cargosoft</div>

        <div id="msgErroLogin"></div>

        <form id="formAcessoVoctt" onsubmit="executarLoginFirebase(event)">
          <div class="form-floating-custom">
            <label for="campoEmailVoctt">E-mail Corporativo</label>
            <input type="email" id="campoEmailVoctt" class="input-login-voctt" placeholder="seu.email@cargosoft.com.br" required autocomplete="username" />
          </div>

          <div class="form-floating-custom">
            <label for="campoSenhaVoctt">Senha de Acesso</label>
            <input type="password" id="campoSenhaVoctt" class="input-login-voctt" placeholder="••••••••••••" required autocomplete="current-password" />
          </div>

          <button type="submit" id="btnSubmeterLogin" class="btn-login-entrar">
            <span id="txtBtnLogin">Acessar Ambiente</span>
            <span id="spinnerBtnLogin" class="login-spinner" style="display: none;"></span>
          </button>
        </form>

        <div class="login-rodape-privacidade">
          Plataforma Exclusiva &bull; Ambiente Seguro Auditado<br />
          VOCTT Inteligência &amp; Consultoria de Frotas &copy; ${new Date().getFullYear()}
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("afterbegin", telaLoginHtml);
  setTimeout(() => {
    document.getElementById("campoEmailVoctt")?.focus();
  }, 80);
}

async function executarLoginFirebase(event) {
  event.preventDefault();

  const email = document.getElementById("campoEmailVoctt").value.trim();
  const password = document.getElementById("campoSenhaVoctt").value.trim();
  const boxErro = document.getElementById("msgErroLogin");
  const btn = document.getElementById("btnSubmeterLogin");
  const txtBtn = document.getElementById("txtBtnLogin");
  const spinnerBtn = document.getElementById("spinnerBtnLogin");

  boxErro.style.display = "none";
  btn.disabled = true;
  txtBtn.textContent = "Autenticando...";
  spinnerBtn.style.display = "inline-block";

  try {
    const urlAuth = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`;
    const response = await fetch(urlAuth, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email,
        password: password,
        returnSecureToken: true
      })
    });

    const data = await response.json();

    if (!response.ok) {
      const codigoErro = data.error?.message || "ERRO_DESCONHECIDO";
      let mensagemAmigavel = "Erro ao validar credenciais. Tente novamente.";

      if (
        codigoErro.includes("EMAIL_NOT_FOUND") ||
        codigoErro.includes("INVALID_LOGIN_CREDENTIALS") ||
        codigoErro.includes("INVALID_PASSWORD")
      ) {
        mensagemAmigavel = "E-mail corporativo ou senha incorretos.";
      } else if (codigoErro.includes("USER_DISABLED")) {
        mensagemAmigavel = "Acesso temporariamente bloqueado pela administração.";
      } else if (codigoErro.includes("TOO_MANY_ATTEMPTS_TRY_LATER")) {
        mensagemAmigavel = "Muitas tentativas sem sucesso. Aguarde alguns instantes.";
      }

      throw new Error(mensagemAmigavel);
    }

    const perfil = resolverPermissoesPorEmail(data.email);
    const sessaoCompleta = {
      ...perfil,
      idToken: data.idToken,
      localId: data.localId,
      autenticadoEm: Date.now()
    };

    salvarSessaoAutenticada(sessaoCompleta);
    liberarAcessoPainelTelemetria(sessaoCompleta);
  } catch (err) {
    boxErro.textContent = err.message;
    boxErro.style.display = "block";
  } finally {
    btn.disabled = false;
    txtBtn.textContent = "Acessar Ambiente";
    spinnerBtn.style.display = "none";
  }
}

function liberarAcessoPainelTelemetria(sessao) {
  const tela = document.getElementById("telaBloqueioLogin");
  const appWrapper = document.getElementById("appProtectedWrapper");

  aplicarPermissoesInterface(sessao);

  if (appWrapper) {
    appWrapper.style.display = "block";
  }

  if (tela) {
    tela.style.opacity = "0";
    setTimeout(() => {
      tela.remove();
      if (typeof inicializarAplicacaoPosLogin === "function") {
        inicializarAplicacaoPosLogin();
      }
    }, 320);
  } else if (typeof inicializarAplicacaoPosLogin === "function") {
    inicializarAplicacaoPosLogin();
  }
}

// Inicialização imediata da guarda de sessão
(function () {
  const sessaoExistente = obterSessaoAutenticada();
  const appWrapper = document.getElementById("appProtectedWrapper");

  if (sessaoExistente) {
    if (appWrapper) appWrapper.style.display = "block";
    aplicarPermissoesInterface(sessaoExistente);
  } else {
    if (appWrapper) appWrapper.style.display = "none";
    injetarTelaBloqueioLogin();
  }
})();
