# Arquitetura do Sistema — Coletor & Painel de Telemetria Sascar (Cargosoft)

**Última atualização:** 01/12/2026  
**Meta de Implantação Oficial:** 01/01/2027  
**Repositório Frontend (GitHub Pages):** `https://github.com/voctt/telemetria-frota`  
**URL Pública do Painel:** `https://voctt.github.io/telemetria-frota/`  
**API / Worker Backend (Cloudflare):** `https://api-telemetria-sascar.klapowsko.workers.dev`  
**Banco de Dados Permanente:** Cloudflare D1 (`db-telemetria-sascar` | `database_id: ab0eb115-1eed-4840-b850-5bfce386eeba`)

---

## 1. Visão Geral e Premissas de Negócio

O sistema coleta, higieniza e consolida dados de telemetria e jornada da **Sascar (`SasIntegraWSService`)** para mensurar exclusivamente o **comportamento de condução e direção defensiva dos motoristas** (faixa verde, faixa extra econômica, embalo/inércia, faixa amarela, ligado parado e eventos consolidados de risco).

### Separação de Responsabilidades (Sascar vs. KMM)
* **Sascar (Sistema Atual):** Fonte oficial para **tempos de condução por faixa de RPM**, **aproveitamento de embalo**, **marcha lenta / ligado parado**, **jornada (Lei do Motorista)** e **eventos consolidados de risco**.
* **KMM ERP (Próxima Fase de Integração):** Fonte oficial futura para **média real de combustível (km/l)** e **metas parametrizadas por veículo/modelo**, cruzando os lançamentos de abastecimento em bomba e odômetros auditados. *Motivo: dados de odômetro/distância da rede CAN na Sascar sofrem distorções pontuais em alguns rastreadores e não devem servir de parâmetro oficial de consumo.*
* **Operação Refrigerada (Farmácia 3/4):** Veículos refrigerados precisam permanecer com motor ligado durante paradas de descarga para manter o baú gelado. Por isso, o painel e a API possuem o parâmetro `ignorar_parado=1` para isentar o desconto de "Veículo Parado e Ligado" quando aplicável.

---

## 2. Estrutura do Banco de Dados (Cloudflare D1)

O banco `db-telemetria-sascar` possui **9 tabelas** com índices únicos (`INSERT OR IGNORE`) para evitar duplicidade:

1. **`dim_veiculos`**: Armazena exclusivamente os **145 veículos próprios com telemetria ativa** (`isTelemetria = true` de um total de 262 na Sascar), com cursor rotativo `ultima_coleta_telemetria`.
2. **`dim_motoristas`**: 561 motoristas sincronizados (`id_motorista`, `nome`, `cpf_documento`, `login_teclado`, `ativo`).
3. **`dim_tipos_evento`**: Dicionário oficial com os 33 códigos de evento da Sascar.
4. **`fato_telemetria_deltas`**: Pacotes consolidados de condução (`obterDeltaTelemetriaIntegracaoInercia`), filtrando apenas `tipoDelta = 254` (eliminando a duplicata `255`) e descartando trechos 100% zerados.
5. **`fato_telemetria_eventos`**: Infrações consolidadas (`obterEventoTelemetriaIntegracao`), já higienizadas contra pré-infrações e ruídos operacionais.
6. **`fato_tempo_direcao`**: Transições de jornada (`obterEventosTempoDirecao` — Dirigindo, Jornada, Parada, Refeição, Espera), filtradas apenas para os 145 veículos monitorados.
7. **`log_execucoes_etl`**: Auditoria de todas as execuções do Cron Trigger e sincronizações.
8. **`dim_regras_pontuacao`**: Tabela de parametrização versionada (SCD Tipo 2 com `vigencia_inicio` e `vigencia_fim`). Alterações futuras na régua criam uma nova versão sem alterar retroativamente períodos passados.
9. **`fato_fechamento_mensal`**: Tabela de snapshot congelado por competência (`YYYY-MM`) gerado na aba de Fechamento Mensal.

---

## 3. Descobertas Técnicas da API Sascar (Calibração Validada)

* **Unidade de Distância (`distanciaPercorrida`):** A Sascar retorna o campo em **hectômetros (múltiplos de 100 metros)**. No SQL do Worker, divide-se por **`10.0`** (e não `1000.0`) para obter quilômetros exatos.
* **Faixa Extra Econômica (1º terço inferior da faixa verde):** O campo `tempoDuracaoFaixaAzul` vem zerado nos rastreadores da frota. A métrica real do 1º terço econômico da faixa verde vem no campo **`tempoDuracaoFaixaVerdeEconomicaSemInercia`** (`tempo_faixa_verde_econ_sem_inercia_seg`).
* **Faixa Econômica Total:** Calculada como `MAX(tempo_faixa_verde_total_seg, tempo_faixa_verde_econ_sem_inercia_seg + tempo_faixa_verde_econ_inercia_seg)` dividido pelo `tempo_movimento_seg`.
* **Aproveitamento de Embalo:** Calculado por `tempo_faixa_verde_econ_inercia_seg / tempo_movimento_seg`.

---

## 4. Higienização de Eventos (`EVENTOS_RUIDO_IGNORADOS`)

Para evitar que alertas de 1 segundo (pré-infrações) e pacotes internos de sensor sujem o banco e distorçam o ranking, o Worker descarta na coleta os seguintes IDs:

* **Pré-infrações:** `219` (Rotograma seco), `220` (Rotograma chuva), `221` (Excesso velocidade seco — representava 70% do volume bruto), `222` (Excesso velocidade chuva).
* **Ruído de sensor / operação / horímetros:** `210` (Freio a ar), `214` (Força G fraca), `223` (Tempo parado — já medido em segundos nos deltas), `225` (Alternador), `233` (Ignição/motor), `239` (Percurso), `251` (Entradas/saídas), `252`, `253`, `254`, `255` (Horímetros internos).

### Eventos Consolidados Mantidos e Usados na Pontuação:
* **Excesso de Velocidade:** `217`, `218`, `228`, `229`, `230`, `231`
* **Freada Brusca:** `236`
* **Aceleração Brusca / Força G Forte:** `235`, `216`
* **Monitoramento Complementar (Raio-X):** `227` (Excesso de Rotação), `234` (Pé na Embreagem), `237` (Banguela), `215` (Força G Média), `211` (Cinto).

---

## 5. Régua de Pontuação Inicial (`id_regra = 1`, vigência `2026-01-01`)

* **Regras Gerais:** Distância mínima `500 km` | Nota mínima de corte `50` | Premiação máxima `1.000 pts`.
* **Composição da Nota Base (100 pontos):**
  * Faixa Econômica Total: Meta **&ge; 70%** | Peso **35 pts**
  * Aproveitamento de Embalo: Meta **&ge; 35%** | Peso **20 pts**
  * Faixa Extra Econômica: Meta **&ge; 40%** | Peso **20 pts**
  * Faixa Amarela Máxima: Limite **&le; 4%** | Peso **15 pts**
  * Veículo Parado e Ligado: Limite **&le; 10%** | Peso **10 pts**
* **Descontos Diretos de Prevenção de Acidente:**
  * Excesso de Velocidade > `10` ocorrências: **-10 pts**
  * Freada Brusca > `5` ocorrências: **-5 pts**
  * Aceleração Brusca / Força G > `5` ocorrências: **-5 pts**

---

## 6. Rotina Autônoma & Endpoints do Worker

* **Cron Trigger (`0 * * * *`):** A cada hora, processa um lote rotativo de `20` veículos (`LOTE_VEICULOS_POR_CICLO = 20`) olhando janela de `12h` (`JANELA_COLETA_HORAS = 12`), varrendo 100% da frota a cada ~7,5 horas. Às `06:00 UTC` (`03:00` Brasília), executa `sincronizarCadastrosBase`.
* **Rotas HTTP (`GET` / `POST`):**
  * `/?acao=status` — Diagnóstico do banco, regra ativa e últimos logs ETL.
  * `/?acao=filtros_base` — Listas de veículos ativos e motoristas cadastrados.
  * `/?acao=ranking&inicio=YYYY-MM-DD&fim=YYYY-MM-DD&placa=&ignorar_parado=0&simular_atual=0` — Ranking consolidado e KPIs da frota.
  * `/?acao=raio_x&idMotorista=X&placa=&inicio=YYYY-MM-DD&fim=YYYY-MM-DD&ignorar_parado=0` — Dossiê individual, diagnóstico do instrutor, infrações e roteiro de jornada.
  * `/?acao=consolidar_mes&competencia=YYYY-MM&ignorar_parado=0` — Grava fechamento congelado na `fato_fechamento_mensal`.
  * `/?acao=fechamentos&competencia=YYYY-MM` — Lista competências fechadas ou detalhes congelados.
  * `/?acao=regras` (`GET`) e `/?acao=salvar_regra` (`POST`) — Leitura e versionamento da régua de pontuação.
  * `/?acao=sync_cadastros` e `/?acao=coletar&horas=12` — Execução manual sob demanda.

---

## 7. Estrutura dos Arquivos no GitHub Pages

* `index.html`: Interface principal com 4 abas (Ranking & Competição, Raio-X Individual & PDF, Fechamento Mensal, Parâmetros & Régua).
* `styles.css`: Tema claro corporativo (`#F4F6F9`), responsivo, com stylesheet `@media print` dedicado para emissão do PDF de feedback em A4 com campos de assinatura.
* `app.js`: Lógica de consumo da API, renderização de pódio, tabelas filtráveis, barras de progresso e envio de parâmetros via `POST`.
* `ARQUITETURA.md`: Este documento de referência técnica.

---

## 8. Roadmap de Evolução (Próximos Passos)

1. **Integração KMM (Abastecimentos Reais & Metas por Modelo):** Criar ponte/endpoint para buscar os abastecimentos lançados no KMM e parametrizar metas de consumo por modelo/categoria de veículo (ex.: Iveco Daily 3/4 refrigerado vs. cavalo mecânico), substituindo a estimativa CAN pela média real de bomba.
2. **Controle de Motoristas Não Identificados (`id_motorista = 0`):** Criar alerta ou relatório de viagens sem login de teclado/iButton para ação operacional junto à frota.
3. **Portal / App Mobile do Motorista:** Tela de consulta individual autenticada por CPF/login para cada motorista acompanhar sua própria nota, posição e pontos de melhoria pelo celular.
