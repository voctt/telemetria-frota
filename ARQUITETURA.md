# Arquitetura do Sistema — Coletor & Painel de Telemetria Sascar x KMM (Cargosoft)

**Última atualização:** 09/12/2026  
**Meta de Implantação Oficial:** 01/01/2027  
**Repositório Frontend (GitHub Pages):** `https://github.com/voctt/telemetria-frota`  
**URL Pública do Painel:** `https://voctt.github.io/telemetria-frota/`  
**API / Worker Backend (Cloudflare):** `https://api-telemetria-sascar.klapowsko.workers.dev`  
**Banco de Dados Permanente:** Cloudflare D1 (`db-telemetria-sascar` | `database_id: ab0eb115-1eed-4840-b850-5bfce386eeba`)  
**Data Lake Corporativo (Master Data RH/Frota):** PostgreSQL KMM (`folha.funcionario_dados` e cadastro de frota via conexão TCP direta `node:net`)

---

## 1. Visão Geral e Premissas de Negócio

O sistema coleta, higieniza e consolida dados de telemetria da **Sascar (`SasIntegraWSService`)**, cruzando-os com a base oficial de recursos humanos do **KMM (`folha.funcionario_dados`)** e com o cadastro de frota do **KMM (`almoxarifado.equipamento` / `veiculo.veiculo`)** para mensurar o **comportamento de condução e direção defensiva dos motoristas próprios CLT** (faixa verde, faixa extra econômica, embalo/inércia, faixa amarela c/ aceleração, faixa amarela s/ aceleração - freio motor, ligado parado e eventos consolidados de risco), além de auditar a rastreabilidade operacional (viagens sem motorista identificado por unidade de alocação e falhas de pulso de odômetro/CAN).

### Separação de Responsabilidades (Sascar vs. KMM vs. Worker vs. Frontend)
* **Sascar (Sistema Atual):** Fonte oficial para **tempos de condução por faixa de RPM**, **aproveitamento de embalo**, **marcha lenta / ligado parado** e **eventos consolidados de risco**. *(A coleta de eventos de jornada/Lei do Motorista foi desativada para economizar sub-requisições; o detalhamento granular linha a linha de cada infração pontual é auditado diretamente no portal da Sascar).*
* **KMM Data Lake PostgreSQL — RH (`folha.funcionario_dados`) [Em Produção]:** Fonte Única da Verdade (Master Data) para **identificação oficial de colaboradores CLT** (`MATRICULA`, `NOME`, `CPF`, `UNIDADE_NEGOCIO`/Filial, `CARGO` e `SITUACAO`), eliminando cadastros duplicados da Sascar, terceiros/agregados e pessoal interno de manutenção/apoio.
* **KMM Data Lake PostgreSQL — Frota (`almoxarifado.equipamento` + `veiculo.*`) [Em Produção]:** Sincronizado **1x por mês** na `dim_veiculos` (`142/146` veículos vinculados) para gravar **`placa_kmm`**, **`marca_kmm`**, **`modelo_kmm`**, **`tipo_carroceria_kmm`**, **`porte_veiculo` (`CARRETA`, `TRUCK / TOCO`, `3/4`)** e **`filial_veiculo_kmm`** (unidade de alocação do veículo já convertida pelo De/Para oficial RH vs. Frota para atribuir responsabilidade sobre **KM rodado sem motorista logado**).
* **Backend / Cloudflare Worker (Camada de Ingestão, Pré-Agregação Diária e Consulta Consolidada):**
  * **Regra Estrita de Arquitetura:** O Worker atua exclusivamente como coletor agendado (`Cron Trigger`), consolidador incremental da tabela de pré-agregação **`fato_resumo_diario`**, provedor dos dados brutos filtrados pelo período (`inicio` e `fim`) selecionado na interface e gerenciador das tabelas de controle (`status`, `filtros_base`, `ranking`, `analise_frota`, `raio_x`, `consolidar_mes`, `fechamentos`, `regras`, `salvar_regra`, `editar_regra`, `excluir_regra`, `sync_kmm`, `sync_frota_kmm`, `sync_cadastros`, `coletar`, `recalcular_resumo`).
  * **Zero Cálculo Analítico de Frota/Amostra no Worker:** O Worker **não** calcula percentuais por modelo, metas de equipamento nem **Wilson Score**. Ele entrega os totais consolidados da `fato_resumo_diario` dentro das datas filtradas (e o agrupamento leve `GROUP BY id_evento` na rota `?acao=raio_x`), garantindo que 100% das fórmulas, métricas de rendimento por modelo/filial e **Wilson Score** rodem no **Frontend (GitHub Pages)** e respondam dinamicamente aos filtros de data/mês do usuário sem depender de alterações no backend.
* **Frontend Inteligente (`core.js` + `instrutor.js` + `raiox.js` + `executiva.js` + `ranking.js` + `parametros.js`):** Toda a inteligência de normalização canônica de filiais (`normalizarFilialCanonica`), régua dual por perfil operacional (`Distribuição` vs. `Transferência`), cálculo de notas/pontos no navegador, filtragem instantânea em memória (Filial, Isentar Parado/Ligado, Faixas de Nota e Busca), análise de frota/modelo, **Wilson Score** para amostras desiguais, base pedagógica de Eco-Condução, geração de painéis gráficos (Mostrador Híbrido de RPM com `GAUGE.png` + ponteiro dinâmico e Gráfico de Rosca ampliado) e cards de Semáforo de Orientação rodam diretamente no navegador.
* **Autenticação & Governança de Acesso por Perfil (`login.js` + `core.js`):** O acesso à aplicação exige autenticação via `#appProtectedWrapper` / `login.js`, exibindo o nome e perfil do usuário logado no cabeçalho (`#userSessionPill`) e separando visualmente as **3 Abas Operacionais** (fundo claro) das **3 Abas Executivas / Diretoria** (bloco escuro `#0F172A` com controle de permissão por perfil).
* **Operação Refrigerada (Farmácia 3/4):** Veículos refrigerados precisam permanecer com motor ligado durante paradas de descarga para manter o baú gelado. Por isso, o painel mantém a opção **"Isentar Parado e Ligado"** (`ignorar_parado=1`) ativada por padrão nas telas de Ranking e Raio-X.

---

## 2. Integração KMM (RH & Frota), Saneamento de Cadastro & Whitelist

Como o cadastro da Sascar contém históricos antigos, múltiplos IDs para o mesmo condutor, zeros à esquerda suprimidos no CPF e placas com sufixos operacionais (`-0`, `-1`, `-2`, `-3`), o Worker executa pipelines de saneamento e unificação:

### A. Matching de Motoristas em 4 Níveis (`sincronizarMotoristasKmm`)
Ao sincronizar com `folha.funcionario_dados` (priorizando registros ativos `DATA_DEMISSAO IS NULL` e `FUNCIONARIO_ID DESC`), cada `id_motorista` da Sascar passa pela seguinte escada:
1. **Nível 1 — Matrícula Exata:** `login_teclado` (ou prefixo numérico do nome, ex.: `1515 - NOME`) comparado com `MATRICULA`, `COD_OPERACIONAL` ou `MATRICULA_PONTO` do KMM.
2. **Nível 2 — CPF Normalizado (11 dígitos):** Limpeza de pontuação + `padStart(11, '0')` para recuperar CPFs cujo zero à esquerda foi cortado pela Sascar, descartando sequências inválidas (`00000000000` ou `< 8` dígitos).
3. **Nível 3 — Nome Completo Normalizado:** Remoção de acentos, prefixos numéricos e preposições (`DE`, `DA`, `DO`, `DOS`, `DAS`, `E`), exigindo unicidade de CPF no KMM para evitar colisão de homônimos.
4. **Nível 4 — Similaridade Levenshtein (`>= 90%`):** Absorve pequenos erros de digitação no cadastro da Sascar quando não há ambiguidade com outro colaborador do KMM.

### B. Consolidação Canônica Dual-Key (`matricula_kmm` + `id_motorista`)
* **Zero Duplicidade no Backend e Frontend:** Nas consultas de `filtros_base`, `ranking`, `raio_x` e `consolidar_mes`, todos os `id_motorista` da Sascar vinculados à mesma `matricula_kmm` são agrupados sob uma única chave canônica (`KMM_<matricula>`). No frontend (`ranking.js` e `raiox.js`), a seleção de motorista e o cálculo da posição no ranking cruzam prioritariamente pela **`matricula_kmm`** (`dataset.matricula`), resolvendo motoristas com múltiplos IDs Sascar.
* **Retrocompatibilidade (Dual-Key):** A API retorna tanto `matricula_kmm` quanto `id_motorista` (principal) e `ids_sascar_vinculados` (array completo). A rota `?acao=raio_x` resolve automaticamente tanto `?matricula=...` quanto `?idMotorista=...` para todos os IDs vinculados àquela matrícula.

### C. Regra Estrita de Elegibilidade (Whitelist CLT)
* **`ehMotoristaProprioElegivel`:** Apenas colaboradores vinculados à folha CLT do KMM (`matricula_kmm` e `filial_kmm` válidos) e cujo `cargo_kmm` contenha **`MOTORISTA`** (ex.: `MOTORISTA`, `MOTORISTA TRUCK`, `MOTORISTA CARRETEIRO`) participam do ranking competitivo, dos dropdowns de filtro e do fechamento mensal.
* **Expurgo Automático:** Terceiros/agregados sem ficha CLT na folha e colaboradores internos de apoio/manutenção/compras são automaticamente barrados da classificação.
* **Auditoria Sem Motorista (`id_motorista = 0`):** O registro `id_motorista = 0` permanece preservado no retorno do `ranking` e de `analise_frota` para alimentar o card de *KM Sem Motorista Logado* e a cobrança por filial de alocação do veículo.

### D. Matching de Placas, Frota em 3 Níveis & De/Para de Filiais (`sincronizarVeiculosKmm`)
Ao sincronizar com `almoxarifado.equipamento` + `veiculo.veiculo` + `veiculo.veiculo_marca` + `veiculo.veiculo_modelo` + `veiculo.veiculo_tipo_carroceria` + `veiculo.veiculo_grupo` (descartando `DATA_INATIVACAO IS NOT NULL`, `MODELO = 'VIRTUAL'` e grupos administrativos `DISPONIBILIZACAO` e `FILIAIS`), cada placa da Sascar passa pela seguinte escada:
1. **Nível 1 — Placa Exata Normalizada:** Remove sufixos de segundo cadastro Sascar (`-0`, `-1`, `-2`, `-3`, ex.: `BCB1D84-3` → `BCB1D84`) e compara com `PLACA` do KMM.
2. **Nível 2 — Placa Antiga (`PLACA_ANTIGA`):** Resgata veículos que migraram do padrão cinza para Mercosul (ex.: `AWR9496` → `AWR9E96`).
3. **Nível 3 — Similaridade de 1 Caractere (`contarDiferencasPlaca === 1`):** Absorve eventuais erros unitários de digitação sem ambiguidade.
* **Classificação de Porte (`porte_veiculo`):** Derivada diretamente de `TIPO_CARROCERIA_ID` / `DESCRICAO` do KMM:
  * **`CARRETA`**: IDs `4, 5, 6, 7, 11, 12` (*CAVALO MECANICO 4X2/6X2/6X4/8X2* e semi-reboques) → Governada pela régua de **Transferência**.
  * **`TRUCK / TOCO`**: IDs `1, 2, 9, 23` (*TOCO*, *TRUCK*, *SUPER TRUCK*, *BI TRUCK*) → Governada pela régua de **Distribuição**.
  * **`3/4`**: IDs `3, 8, 14` (*3/4*, *3/4 DAILY*, *3/4 DISTRIBUIÇÃO*) → Governada pela régua de **Distribuição**.
* **De/Para Canônico de Filiais (Frota KMM $\rightarrow$ Folha RH KMM):**
  * Tanto no SQL do Worker (`consultarVeiculosKmmDireto`) quanto na camada compartilhada do Frontend (`MAPA_EQUIVALENCIA_FILIAIS_KMM` / `normalizarFilialCanonica` em `core.js`), as bases de alocação da frota são unificadas ao universo oficial do RH (sem o prefixo `CARGOSOFT - `):
    * `FORTALEZA` $\rightarrow$ **`EUSEBIO`**
    * `GOIANIA` $\rightarrow$ **`AP DE GOIÂNIA`**
    * `MATRIZ` $\rightarrow$ **`COLOMBO`**
    * `RIO DE JANEIRO` $\rightarrow$ **`DUQUE DE CAXIAS`**
    * `SIMOES FILHO` $\rightarrow$ **`SIMÕES FILHO`**
    * `RIBEIRAO PRETO` $\rightarrow$ **`RIBEIRÃO PRETO`**
    * `JABOATAO` $\rightarrow$ **`CONTAGEM`**
* **Uso Distinto das Filiais:**
  * **`filial_kmm` (Folha CLT do Motorista):** Governa o ranking de motoristas e a Central Executiva por unidade.
  * **`filial_veiculo_kmm` (`veiculo_grupo` do Veículo):** Governa exclusivamente a auditoria de **KM Sem Motorista Logado**, atribuindo a responsabilidade operacional à filial onde o veículo está alocado.

---

## 3. Mapa de Arquivos do Frontend (Arquitetura Modular)

O frontend foi dividido em arquivos pequenos e independentes por responsabilidade. **Ao iniciar um novo chat para solicitar ajustes, consulte este mapa para enviar apenas o arquivo específico da tela desejada:**

| Arquivo | Responsabilidade / Escopo | Quando enviar para ajuste |
| :--- | :--- | :--- |
| **`index.html`** | Casca principal da aplicação (`#appProtectedWrapper`), cabeçalho com logos (`logo_cargo_verde- PNG.png` e `logo_voctt_grandee.png`), pílula de sessão do usuário (`#userSessionPill`), barra de abas dividida entre **Operacional (Abas 1 a 3)** e **Executiva/Diretoria (Abas 4 a 6 em bloco escuro)**, filtros rápidos por faixa de nota (`#tierFilterBar`), modal de Metodologia, seletor dual (`#paramPerfilSwitcher`) + cards comparativos (`#resumoPerfisRegraGrid`) + ações de edição/exclusão na Aba 6 e contêineres das 6 abas. | Quando precisar adicionar/remover colunas de tabela, campos de filtro, botões ou novas abas. |
| **`base.css`** | Variáveis globais `:root`, reset, cabeçalho `.topbar`, barra de abas `.tabs-bar` (operacional + bloco escuro da diretoria), `.exec-banner`, layout fluido `.container`, `.card`, formulários/botões, tabelas `.data-table`, `.pill`, `.nota-badge`, `.modal-overlay`, `.toast` e `.app-footer`. | Quando quiser ajustar cores globais, fontes, largura de tela, abas, botões, modais ou estilo base das tabelas. |
| **`ranking.css`** | Estilos exclusivos da **Aba 1**: grade dividida `.overview-split-grid`, Pódio Top 3 (`.podium-section`, `.podium-card`, emblemas de volante + troféu, pedestais), painel `.kpi-panel-card`, filtros rápidos `.tier-pill`, barras de meta na tabela (`.kpi-pill-meter`), tooltips de cabeçalho (`.tip-card`), indicador de KM isolado (`.km-anormal-dot`) e bloco `.audit-card`. | Quando quiser ajustar o pódio, os KPIs do topo, os filtros rápidos por faixa de nota ou o bloco de auditoria operacional. |
| **`raiox-print.css`** | Estilos exclusivos da **Aba 2, Parâmetros e Impressão PDF**: folha `.raiox-sheet`, cabeçalho com chips (`.rx-meta-chips`), card dinâmico da Nota Final (`.rx-score-box` e tiers), mostrador híbrido (`.rx-png-gauge-stage` e hodômetro calibrado `.rx-png-gauge-odo` em `8.8px` tela / `7.2px` impressão), gráfico de rosca (`.rx-donut-body`), grade `3x2` de indicadores (`.bars-grid`), eventos + semáforo (`.two-cols`, `.rx-sem-card`), assinaturas, cards e pílulas de perfil dual (`.param-resumo-perfis-grid`, `.param-perfil-switcher`, `.perfil-op-pill`), `.param-group` e folha `@page` / `@media print` calibrada em **2 páginas A4**. | Quando quiser ajustar o visual do Raio-X individual, dos cards/seletores de perfil na Aba 6 ou a diagramação de impressão PDF A4. |
| **`login.css`** | Identidade visual da tela de autenticação e bloqueio de sessão (`fundo_tela_login.jpeg` + card de login VOCTT). | Quando quiser ajustar o visual da tela de login. |
| **`login.js`** | Autenticação, validação de credenciais/perfis de acesso, preenchimento da sessão (`#usuarioLogadoNome`, `#usuarioLogadoCargo`) e encerramento (`#btnSairSistema`). | Quando quiser ajustar regras de login, perfis de usuário ou bloqueio de sessão. |
| **`core.js`** | URL do Worker (`API_BASE`), funções `apiGet`/`apiPost` com cache em `sessionStorage` (**TTL 15 min**), `limparCacheApi`, **Fonte Única da Verdade de Filiais (`MAPA_EQUIVALENCIA_FILIAIS_KMM`, `normalizarFilialCanonica`, `formatarFilialCurta`, `formatarMetaMotoristaKmm`)**, **Motor Central de Réguas por Perfil (`extrairRegrasPorPerfil`, `carregarRegrasPorPerfilGlobais`, `identificarPerfilOperacaoMotorista`, `recalcularAvaliacaoPorPerfil`)**, controle de governança de acesso às abas executivas, troca de abas e carga inicial de filiais, placas e motoristas unificados. | Quando precisar mudar regras de cache, normalização de filiais, motor de cálculo dual (`Distribuição` vs. `Transferência`), conexão com API, troca de abas ou carga inicial de filtros. |
| **`ranking.js`** | **Aba 1 (Ranking & Auditoria):** Cache em memória do período (`dadosBrutosRankingCache` + `reprocessarRankingEmMemoria`) cruzando motoristas e veículos sem login pelo mesmo universo canônico (`normalizarFilialCanonica`), alternando **Filial**, **Isentar Parado e Ligado**, **Faixas de Nota** e **Busca** com **zero chamadas ao Worker/D1**, KPIs da frota, Pódio Olímpico Top 3 com emblemas `VOLANTE GOLD/PRATA/BRONZE.png` + matrícula/filial/perfil, tabela unificada com pílula de perfil (`Distribuição` / `Transferência`) e Pills Analíticas VOCTT, modal dinâmico comparativo de Regras de Avaliação e bloco de **Auditoria Operacional & Sensores** (incluindo cobrança de KM sem login por filial do veículo) com exportação CSV. | Quando quiser ajustar regras de exibição do ranking, pódio, KPIs do topo, filtros em memória, modal de metodologia ou exportação de auditoria. |
| **`instrutor.js`** | **Base de Conhecimento & Motor Visual do Instrutor:** Regras práticas de Eco-Condução, gerador do **Mostrador Analógico Híbrido (`GAUGE.png` espelhado com ponteiro dinâmico calibrado por zona + hodômetro digital de KM válido)**, gerador do **Gráfico de Rosca SVG ampliado**, motor de **Cards de Semáforo (🟢/🟡/🔴)** e agrupador compacto de infrações (`agruparEventosParaResumoRaioX` compatível com eventos pré-agrupados pelo Worker). | Quando quiser refinar textos de orientação aos motoristas, regras de semáforo, calibração angular do ponteiro no gauge ou agrupamento de eventos. |
| **`raiox.js`** | **Aba 2 (Raio-X Individual & PDF):** Consulta unificada por `matricula_kmm` / `idMotorista` / `placa` com cache de 15 min, aplicação automática da régua do perfil do motorista (`Distribuição` vs. `Transferência`), cabeçalho com chips de metadados (incluindo `Operação: Distribuição / Transferência`), card dinâmico da Nota Final com selo de colocação (`#1º no Ranking`), card de veículos utilizados, barras dos 6 indicadores vs. meta do perfil, card de Eventos de Risco (somando `quantidade` pré-agrupada), renderização dos gráficos/semáforo de `instrutor.js`, tabela consolidada de ocorrências no período e impressão PDF. | Quando quiser ajustar a montagem da ficha individual, ordem dos blocos ou dados exibidos no Raio-X. |
| **`fechamento.js`** | **Aba 3 (Fechamento Mensal):** Consolidação congelada por competência (`YYYY-MM`) na tabela `fato_fechamento_mensal` do D1, listagem de meses fechados (`?acao=fechamentos`) e exibição do ranking histórico congelado com matrícula/filial KMM e atualização forçada sem cache obsoleto. | Quando quiser ajustar o fechamento mensal ou colunas da tabela de competências fechadas. |
| **`executiva.js`** | **Abas 4 e 5 (Central Executiva & Frota, Economia & Litros — Diretoria):** Comparativo executivo por filial KMM com **Wilson Score** para equilíbrio de amostras desiguais (`agruparDesempenhoPorFilial`), distribuição de performance da frota, seletor dinâmico de Ano Base (`sincronizarOpcoesAnoExecutivo`), evolução anual Jan–Dez baseada nos fechamentos congelados (`?acao=fechamentos`), e **Matriz de Rendimento por Marca & Modelo** consumindo os dados brutos de `?acao=analise_frota` no período filtrado (incluindo `tempo_marcha_lenta_seg`). | Quando quiser ajustar indicadores estratégicos da diretoria, fórmulas de Wilson Score, gráficos evolutivos ou análises de rendimento por frota/modelo. |
| **`parametros.js`** | **Aba 6 (Parâmetros & Régua — Diretoria):** Cards comparativos vigentes (`Distribuição` vs. `Transferência`), seletor de abas internas para parametrizar ambos os perfis simultaneamente, validação obrigatória de `100 pts` em cada perfil, criação de nova versão (`salvar_regra`), **edição direta (`editar_regra`)** e **exclusão (`excluir_regra`)** de réguas pertencentes a meses ainda não fechados, com bloqueio automático para competências já congeladas na Aba 3. | Quando quiser ajustar o formulário de parâmetros, regras de edição/exclusão de réguas ou a tabela de histórico. |
| **Assets Visuais** | `GAUGE.png` (mostrador analógico RPM), `VOLANTE GOLD.png`, `VOLANTE PRATA.png`, `VOLANTE BRONZE.png` (emblemas do pódio), `logo_cargo_verde- PNG.png` (Cargosoft), `logo_voctt_grandee.png`, `Logo VOCTT Telemetria.png` (favicon) e `fundo_tela_login.jpeg`. | Assets estáticos do repositório. |

---

## 4. Estrutura do Banco de Dados (Cloudflare D1)

O banco `db-telemetria-sascar` possui **10 tabelas** (9 ativas + 1 legada desativada) com índices compostos e chaves únicas (`INSERT OR IGNORE` / `INSERT OR REPLACE`) para evitar duplicidade e manter o consumo abaixo de **1% da cota diária gratuita (`5M rows_read/dia`)**:

1. **`dim_veiculos`**: Armazena exclusivamente os veículos próprios com telemetria ativa (`isTelemetria = true` — atualmente 146 veículos, 142 vinculados ao KMM, escalável para 180+ veículos), com cursor rotativo `ultima_coleta_telemetria` e metadados oficiais do KMM (`placa_kmm`, `marca_kmm`, `modelo_kmm`, `tipo_carroceria_kmm`, `porte_veiculo`, `filial_veiculo_kmm` já padronizada pelo De/Para).
2. **`dim_motoristas`**: Motoristas sincronizados da Sascar enriquecidos com o Master Data do KMM (`id_motorista`, `nome`, `cpf_documento`, `login_teclado`, `ativo`, `matricula_kmm`, `nome_kmm`, `cod_unidade_kmm`, `filial_kmm`, `cargo_kmm`, `situacao_kmm`, `atualizado_em`), indexado por `matricula_kmm`.
3. **`dim_tipos_evento`**: Dicionário oficial com os 33 códigos de evento da Sascar.
4. **`fato_telemetria_deltas`**: Armazenamento histórico bruto dos pacotes consolidados de condução (`obterDeltaTelemetriaIntegracaoInercia`), filtrando apenas `tipoDelta = 254` (eliminando a duplicata `255`), descartando trechos 100% zerados e gravando separado `tempo_faixa_amarela_com_acel_seg` e `tempo_faixa_amarela_sem_acel_seg`. Indexada por `(data_posicao, id_motorista)` e `(data_posicao, id_veiculo)`.
5. **`fato_telemetria_eventos`**: Armazenamento histórico bruto das infrações consolidadas (`obterEventoTelemetriaIntegracao`), já higienizadas contra pré-infrações e ruídos operacionais. Indexada por `(id_motorista, data_posicao)` e `(id_veiculo, data_posicao)` — consultada de forma leve (`GROUP BY id_evento`) exclusivamente na rota `?acao=raio_x` (`consultarResumoEventosRaioX`).
6. **`fato_resumo_diario` [Camada de Alta Performance — Implantada em 08/12/2026]:** Tabela de pré-agregação diária (`PRIMARY KEY (data_dia, id_motorista, id_veiculo)`), alimentada incrementalmente pelo Worker a cada ciclo de coleta do Cron Trigger (`atualizarResumoDiarioPorDiasVeiculos`). Consolida previamente KM válido auditado, KM anormal descartado, litros, tempos por faixa de RPM, marcha lenta e contagens diárias de eventos de risco. Todas as rotas principais (`ranking`, `analise_frota`, `raio_x` e `consolidar_mes`) leem exclusivamente desta tabela, reduzindo em **~98,4%** as leituras no D1 (latência P50 de `0,14 ms`).
7. **`fato_tempo_direcao`**: *(Tabela legada mantida apenas para compatibilidade histórica — coleta desativada em 02/12/2026).*
8. **`log_execucoes_etl`**: Auditoria de todas as execuções do Cron Trigger, sincronizações Sascar, atualizações de resumos diários e sincronizações KMM (RH e Frota).
9. **`dim_regras_pontuacao`**: Tabela de parametrização versionada dos **6 pilares** (SCD Tipo 2 com `vigencia_inicio` e `vigencia_fim`). Mantém compatibilidade 100% retroativa armazenando os parâmetros de **Distribuição** nas colunas nativas e encapsulando os parâmetros específicos de **Transferência** no sufixo estruturado `||TRANSF:{...}` do campo `nome_regra` (interpretado automaticamente por `extrairRegrasPorPerfil` no `core.js`). Versões de períodos em aberto podem ser editadas (`editar_regra`) ou excluídas (`excluir_regra`); versões atreladas a competências fechadas ficam bloqueadas contra alteração/exclusão.
10. **`fato_fechamento_mensal`**: Tabela de snapshot congelado no Cloudflare D1 por competência (`YYYY-MM`) gerado na aba de Fechamento Mensal (incluindo `matricula_kmm`, `filial_kmm`, `pct_faixa_amarela_com_acel` e `pct_faixa_amarela_sem_acel`). O recorte da competência (`YYYY-MM-01 00:00:00` a `YYYY-MM-31 23:59:59`) isola exatamente todos os registros daquele mês.

---

## 5. Descobertas Técnicas & Saneamento de Dados (Calibração Validada)

* **Unidade de Distância (`distanciaPercorrida`):** A Sascar retorna o campo em **hectômetros (múltiplos de 100 metros)**. No SQL do Worker, divide-se por **`10.0`** (e não `1000.0`) para obter quilômetros exatos.
* **Saneamento Cirúrgico de Pulso de Odômetro/CAN (`VELOCIDADE_MAX_FISICA_KMH = 110` e `KM_ANORMAL_MIN_ALERTA_KM = 5.0`):**
  * Rastreadores com pulso de rede CAN descalibrado (ex.: `BDY0H51`, `SDT0J10`) geram KM artificialmente alto em trechos isolados, enquanto os tempos por faixa de RPM (baseados no relógio interno do GPS) permanecem íntegros.
  * O Worker audita **linha a linha (trecho a trecho)** na `fato_telemetria_deltas` durante a consolidação diária (`fato_resumo_diario`) identificando duas assinaturas de falha:
    1. `SALTO_ODOMETRO_CAN`: `tempo_movimento_seg = 0` com distância `> 0.5 km`.
    2. `VELOCIDADE_IMPOSSIVEL`: `tempo_movimento_seg > 0` com velocidade média no trecho `> 110 km/h`.
  * **Isolamento no `km_rodado`:** O campo `km_rodado` soma **exclusivamente** os trechos íntegros, garantindo que falhas de sensor não inflem a elegibilidade nem as médias.
  * **Piso de Alerta (`5,0 km`):** Micro-oscilações de pulso inferiores a **5 km** no período são descartadas silenciosamente. Falhas estruturais **≥ 5 km** ativam `km_anormal: true`, exibem a tag discreta de KM isolado na tabela de gestão e listam a placa no bloco de auditoria técnica para manutenção — **mantendo o Raio-X do motorista 100% limpo**.
  * **Justiça Operacional:** O motorista **não sofre penalidade na nota, nos pontos nem bloqueio no pódio** por falhas de hardware do rastreador.
* **Separação da Faixa Amarela:**
  * `tempoDuracaoFaixaAmarelaComInercia` (`tempo_faixa_amarela_com_acel_seg`): Giro alto com pedal do acelerador acionado (desperdício de diesel).
  * `tempoDuracaoFaixaAmarerlaSemInercia` (`tempo_faixa_amarela_sem_acel_seg`): Desaceleração / uso de freio motor.
* **Faixa Extra Econômica (1º terço inferior da faixa verde):** Vem no campo **`tempoDuracaoFaixaVerdeEconomicaSemInercia`** (`tempo_faixa_verde_econ_sem_inercia_seg`).
* **Faixa Econômica Total:** Calculada como `MAX(tempo_faixa_verde_total_seg, tempo_faixa_verde_econ_sem_inercia_seg + tempo_faixa_verde_econ_inercia_seg)` dividido pelo `tempo_movimento_seg`.
* **Aproveitamento de Embalo:** Calculado por `tempo_faixa_verde_econ_inercia_seg / tempo_movimento_seg`.

---

## 6. Higienização de Eventos (`EVENTOS_RUIDO_IGNORADOS`)

Para evitar que alertas de 1 segundo (pré-infrações) e pacotes internos de sensor sujem o banco e distorçam o ranking, o Worker descarta na coleta os seguintes IDs:

* **Pré-infrações:** `219` (Rotograma seco), `220` (Rotograma chuva), `221` (Excesso velocidade seco), `222` (Excesso velocidade chuva).
* **Ruído de sensor / operação / horímetros:** `210` (Freio a ar), `214` (Força G fraca), `223` (Tempo parado — já medido em segundos nos deltas), `225` (Alternador), `233` (Ignição/motor), `239` (Percurso), `251` (Entradas/saídas), `252`, `253`, `254`, `255` (Horímetros internos).

### Eventos Consolidados Mantidos e Usados na Pontuação:
* **Excesso de Velocidade:** `217`, `218`, `228`, `229`, `230`, `231`
* **Freada Brusca:** `236`
* **Aceleração Brusca / Força G Forte:** `235`, `216`
* **Monitoramento Complementar (Raio-X):** `227` (Excesso de Rotação), `234` (Pé na Embreagem), `237` (Banguela), `215` (Força G Média), `211` (Cinto).

---

## 7. Régua Dual por Perfil Operacional & Campanha Anual (Janeiro/2027)

* **Régua Dual Justa em Ranking Unificado (0 a 100 pts):**
  * Todos os motoristas disputam o **mesmo Ranking Geral** e o mesmo pódio (até **1.000 pontos/mês**), porém cada condutor é avaliado contra as metas técnicas do seu equipamento:
    * **Perfil Distribuição (`TRUCK / TOCO` e `3/4`):** Metas calibradas para operação regional e urbana com maior troca de marchas e paradas.
    * **Perfil Transferência (`CARRETA` / Cavalo Mecânico):** Metas calibradas para operação rodoviária de longa distância com maior KM mínimo de elegibilidade e aproveitamento de embalo.
* **Diferença entre Nota e Pontos:**
  * **Nota (0 a 100):** Avalia exclusivamente o comportamento técnico ao volante nos 6 pilares do perfil menos descontos de eventos de risco.
  * **Pontos (0 a 1.000):** Saldo de campanha calculado por `(Nota ÷ 100) × Pontos Máx.` caso o motorista atinja **KM Mínimo do seu perfil** e **Nota Mínima**; caso contrário, os pontos zeram, mantendo a nota visível para coaching.
* **Composição Base da Nota (6 Pilares • Soma = 100 pts por Perfil):**
  * Faixa Econômica Total: Meta **&ge; 70%** | Peso **35 pts**
  * Aproveitamento de Embalo: Meta **&ge; 35%** | Peso **20 pts**
  * Faixa Extra Econômica (1º Terço): Meta **&ge; 40%** | Peso **20 pts**
  * Faixa Amarela c/ Aceleração (Giro Alto): Limite **&le; 1%** | Peso **10 pts**
  * Faixa Amarela s/ Aceleração (Freio Motor): Limite **&le; 3%** | Peso **5 pts**
  * Veículo Parado e Ligado: Limite **&le; 10%** | Peso **10 pts** *(isento por padrão na interface para frota refrigerada)*
* **Descontos Diretos de Prevenção de Acidente:**
  * Excesso de Velocidade > `10` ocorrências: **-10 pts**
  * Freada Brusca > `5` ocorrências: **-5 pts**
  * Aceleração Brusca / Força G > `5` ocorrências: **-5 pts**
* **Regra Anual — Motorista do Ano (Ciclo Jan–Dez, Apuração em Janeiro):**
  * Como o exercício fecha em dezembro e a apuração anual ocorre em janeiro do ano seguinte, o cálculo anual utiliza a regra dos **Melhores 11 de 12 meses** (descartando automaticamente o **1 pior mês** de cada condutor e somando os **11 melhores meses fechados**, teto de **11.000 pontos**).
  * Isso neutraliza o mês zerado de férias CLT de forma simétrica e auditável para toda a frota, sem exceções manuais. Critérios de desempate: **(1)** maior KM válido auditado nos 11 meses considerados; **(2)** menor soma de infrações de risco no mesmo período.

---

## 8. Rotina Autônoma & Economia de Cota (Cloudflare Free Tier)

* **Cron Trigger (`0 * * * *`):**
  * **Coleta de Telemetria (Horária):** Processa um lote rotativo de `24` veículos (`LOTE_VEICULOS_POR_CICLO = 24`) utilizando **janela dinâmica incremental por veículo** (`ultima_coleta_telemetria - 30 min`, com teto de `24h`), gravando os pacotes brutos e atualizando imediatamente a `fato_resumo_diario` apenas para os veículos e dias afetados no lote.
    * *Matemática do plano gratuito:* `24 veículos × 2 chamadas (deltas + eventos) = 48 sub-requisições` (abaixo do teto de 50 sub-requisições/execução), mantendo o consumo diário total de leitura do D1 abaixo de **1% da cota de 5 milhões/dia**.
    * *Cobertura de frota:* Varre 146 veículos em ~6 horas e 180 veículos em ~7,5 horas, sem reprocessar horas antigas já coletadas.
  * **Sincronização Cadastral & Motoristas KMM (Semanal — Segunda-feira às `06:00 UTC` / `03:00` Brasília):** Executa `sincronizarCadastrosBase` + `sincronizarMotoristasKmm` via conexão TCP direta (`node:net`) ao PostgreSQL do KMM de forma isolada (sem coleta Sascar nesse ciclo), gravando no D1 **apenas os registros que sofreram alteração**.
  * **Sincronização de Frota KMM (Mensal — Dia 1º de cada mês às `05:00 UTC` / `02:00` Brasília):** Executa exclusivamente `sincronizarVeiculosKmm` via TCP ao PostgreSQL do KMM (1 socket TCP, 0 chamadas Sascar nesse ciclo), atualizando `placa_kmm`, `marca_kmm`, `modelo_kmm`, `tipo_carroceria_kmm`, `porte_veiculo` e `filial_veiculo_kmm` (com De/Para oficial aplicado) no D1 **somente quando houver alteração**.
* **Rotas HTTP (`GET` / `POST`):**
  * `/?acao=status`, `/?acao=sync_kmm`, `/?acao=sync_frota_kmm`, `/?acao=filtros_base` (retorna `veiculos` enriquecidos, `portes`, `motoristas` unificados e `filiais`), `/?acao=ranking` (lê da `fato_resumo_diario`), `/?acao=analise_frota` (lê da `fato_resumo_diario`), `/?acao=raio_x` (lê da `fato_resumo_diario` + agrupamento leve `GROUP BY id_evento` da `fato_telemetria_eventos`), `/?acao=consolidar_mes` (lê da `fato_resumo_diario`), `/?acao=fechamentos`, `/?acao=regras`, `/?acao=salvar_regra` (`POST`), `/?acao=editar_regra` (`POST`), `/?acao=excluir_regra` (`POST`), `/?acao=sync_cadastros`, `/?acao=coletar`, `/?acao=recalcular_resumo`.

---

## 9. Roadmap de Evolução (Próximos Passos Planejados & Diretrizes Técnicas)

1. **Ajustes Imediatos de Calibração & Exibição [Concluído em 09/12/2026]:**
   * ~~**De/Para de Filiais KMM (RH vs. Frota) (`worker.js` + `core.js` + `ranking.js`):**~~ Implantado no SQL do Worker (`consultarVeiculosKmmDireto`) e centralizado como Fonte Única da Verdade no frontend (`MAPA_EQUIVALENCIA_FILIAIS_KMM` / `normalizarFilialCanonica` em `core.js`), unificando `FORTALEZA` $\rightarrow$ `EUSEBIO`, `GOIANIA` $\rightarrow$ `AP DE GOIÂNIA`, `MATRIZ` $\rightarrow$ `COLOMBO`, `RIO DE JANEIRO` $\rightarrow$ `DUQUE DE CAXIAS`, `SIMOES FILHO` $\rightarrow$ `SIMÕES FILHO`, `RIBEIRAO PRETO` $\rightarrow$ `RIBEIRÃO PRETO` e `JABOATAO` $\rightarrow$ `CONTAGEM`.
   * ~~**Tabela "Resumo Consolidado de Ocorrências no Período" no Raio-X (`worker.js` + `instrutor.js` + `raiox.js`):**~~ Implantado agrupamento SQL leve (`consultarResumoEventosRaioX` com `GROUP BY id_evento` sobre o índice composto `idx_eventos_motorista_data`) na rota `?acao=raio_x`.
   * ~~**Calibração da Fonte do Hodômetro no Gauge (`raiox-print.css`):**~~ Ajustado `.rx-png-gauge-odo` para `8.8px` na tela e `7.2px` na impressão PDF A4.
2. **Consolidação Dual no Fechamento Mensal (`worker.js` — `consolidar_mes`) [Próximo Passo]:**
   * Garantir que o snapshot gravado em `fato_fechamento_mensal` aplique também no backend a distinção `CARRETA` (`TRANSFERENCIA`) vs. demais portes (`DISTRIBUICAO`) ao congelar a competência oficial no D1, mantendo 100% de paridade entre a simulação ao vivo do frontend e o fechamento oficial.
3. **Dimensões Executivas de Ranking (Filiais & Motorista do Ano na Aba 4 — `executiva.js`):**
   * **Painel de Campeões por Filial:** Consolidado na Aba 4 (`4. Central Executiva`), registrando `posicao_geral` e `posicao_filial`, matriz mensal de notas e **Wilson Score** por filial (utilizando `normalizarFilialCanonica` do `core.js`).
   * **Card / Ranking Anual (Motorista do Ano — 11 de 12 meses):** Visão consolidada anual (Jan–Dez) somando os **11 melhores meses fechados** de cada condutor (teto de `11.000 pts`, descartando o pior mês para neutralizar férias CLT).
   * **Governança de Mobilidade Interna & Fuso Horário no Fechamento:** Preservar histórico de transferência de filial e garantir padronização estrita em `UTC-3`.
4. **Governança de Acesso por Perfil (Gestores de Filial & PWA para Motoristas):**
   * Restringir consultas por perfil autenticado no backend/Worker (cada gestor visualiza sua unidade; cada motorista visualiza exclusivamente seus próprios indicadores via PWA).
5. **Integração KMM Fase 2 (Abastecimentos Reais & Metas de km/l por Modelo):**
   * Cruzar abastecimentos auditados do KMM com metas parametrizadas por modelo/categoria de veículo, avaliando desvio relativo à meta real de consumo (litros economizados vs. desperdiçados).
