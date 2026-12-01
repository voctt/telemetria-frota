# Arquitetura do Sistema — Coletor & Painel de Telemetria Sascar (Cargosoft)

**Última atualização:** 01/12/2026  
**Meta de Implantação Oficial:** 01/01/2027  
**Repositório Frontend (GitHub Pages):** `https://github.com/voctt/telemetria-frota`  
**URL Pública do Painel:** `https://voctt.github.io/telemetria-frota/`  
**API / Worker Backend (Cloudflare):** `https://api-telemetria-sascar.klapowsko.workers.dev`  
**Banco de Dados Permanente:** Cloudflare D1 (`db-telemetria-sascar` | `database_id: ab0eb115-1eed-4840-b850-5bfce386eeba`)

---

## 1. Visão Geral e Premissas de Negócio

O sistema coleta, higieniza e consolida dados de telemetria e jornada da **Sascar (`SasIntegraWSService`)** para mensurar exclusivamente o **comportamento de condução e direção defensiva dos motoristas** (faixa verde, faixa extra econômica, embalo/inércia, faixa amarela c/ aceleração, faixa amarela s/ aceleração - freio motor, ligado parado e eventos consolidados de risco), além de auditar a rastreabilidade operacional (viagens sem motorista identificado e falhas de pulso de odômetro/CAN).

### Separação de Responsabilidades (Sascar vs. KMM)
* **Sascar (Sistema Atual):** Fonte oficial para **tempos de condução por faixa de RPM**, **aproveitamento de embalo**, **marcha lenta / ligado parado**, **jornada (Lei do Motorista)** e **eventos consolidados de risco**.
* **KMM ERP (Próxima Fase de Integração):** Fonte oficial futura para **média real de combustível (km/l)** e **metas parametrizadas por veículo/modelo**, cruzando os lançamentos de abastecimento em bomba e odômetros auditados. *Motivo: dados de odômetro/distância da rede CAN na Sascar sofrem distorções pontuais em alguns rastreadores e, como o motorista troca entre veículos de portes diferentes (toco, truck, 3/4) no mês, médias genéricas da Sascar não devem ser exibidas no ranking.*
* **Operação Refrigerada (Farmácia 3/4):** Veículos refrigerados precisam permanecer com motor ligado durante paradas de descarga para manter o baú gelado. Por isso, o painel mantém a opção **"Isentar Parado e Ligado"** (`ignorar_parado=1`) ativada por padrão nas telas de Ranking e Raio-X.

---

## 2. Mapa de Arquivos do Frontend (Arquitetura Modular)

O frontend foi dividido em arquivos pequenos e independentes por responsabilidade. **Ao iniciar um novo chat para solicitar ajustes, consulte este mapa para enviar apenas o arquivo específico da tela desejada:**

| Arquivo | Responsabilidade / Escopo | Quando enviar para ajuste |
| :--- | :--- | :--- |
| **`index.html`** | Casca principal da aplicação, cabeçalho com logos (`logo_cargo_verde- PNG.png` e `logo_voctt_grandee.png`), barra de abas, modal de metodologia e contêineres HTML das 4 abas. | Quando precisar adicionar/remover colunas de tabela, campos de filtro, botões ou preparar a camada de login (`#telaBloqueioLogin`). |
| **`styles.css`** | Identidade visual clara corporativa (`#F4F6F9`), estilos de cards, pódio olímpico em degraus (Prata/Ouro/Bronze), tabelas, selo de KM isolado, modal de metodologia, bloco de auditoria e regras de impressão A4 (`@media print`). | Quando quiser ajustar cores, tamanhos, espaçamentos, alinhamentos ou layout de impressão PDF. |
| **`core.js`** | URL do Worker (`API_BASE`), funções `apiGet`/`apiPost` com cache em `sessionStorage` (TTL 5 min), formatação de números/datas, troca de abas e carga inicial de placas/motoristas. | Quando precisar mudar regras de cache, conexão com API, troca de abas ou carga inicial de filtros. |
| **`ranking.js`** | **Aba 1 (Ranking & Auditoria):** KPIs da frota, Pódio Olímpico Top 3 (Prata à esquerda, Ouro maior ao centro, Bronze à direita), modal dinâmico de Regras de Avaliação, tabela limpa de motoristas identificados com auditoria de KM e bloco separado de **Auditoria de Rastreabilidade & Sensores**. | Quando quiser ajustar regras de exibição do ranking, pódio, KPIs do topo, modal de metodologia ou o bloco de auditoria. |
| **`raiox.js`** | **Aba 2 (Raio-X Individual & PDF):** Consulta por motorista ou placa, banner de auditoria de sensor (`SALTO_ODOMETRO_CAN` / `VELOCIDADE_IMPOSSIVEL`), barras dos 6 indicadores vs. meta, resumo de eventos, diagnóstico automático do instrutor, roteiro de jornada e impressão PDF. | Quando quiser ajustar o relatório individual, frases do diagnóstico do instrutor, tabelas de infrações/jornada ou layout do dossiê. |
| **`fechamento.js`** | **Aba 3 (Fechamento Mensal):** Consolidação congelada por competência (`YYYY-MM`), listagem de meses fechados e exibição do ranking histórico congelado. | Quando quiser ajustar o fechamento mensal ou colunas da tabela de competências fechadas. |
| **`parametros.js`** | **Aba 4 (Parâmetros & Régua):** Formulário de edição de metas/pesos dos 6 pilares + descontos, soma dinâmica dos 100 pontos, gravação de nova versão da régua e histórico de vigências. | Quando quiser ajustar o formulário de parâmetros ou a tabela de histórico de réguas. |
| **`logo_cargo_verde- PNG.png`** | Logo oficial da Cargosoft (exibida no cabeçalho e no cabeçalho do Raio-X PDF). | Asset visual. |
| **`logo_voctt_grandee.png`** | Logo oficial da VOCTT Inteligência Logística (exibida no canto direito do cabeçalho). | Asset visual. |

---

## 3. Estrutura do Banco de Dados (Cloudflare D1)

O banco `db-telemetria-sascar` possui **9 tabelas** com índices únicos (`INSERT OR IGNORE`) para evitar duplicidade:

1. **`dim_veiculos`**: Armazena exclusivamente os veículos próprios com telemetria ativa (`isTelemetria = true` — atualmente 145 veículos, escalável para 180+ veículos), com cursor rotativo `ultima_coleta_telemetria`.
2. **`dim_motoristas`**: Motoristas sincronizados (`id_motorista`, `nome`, `cpf_documento`, `login_teclado`, `ativo`).
3. **`dim_tipos_evento`**: Dicionário oficial com os 33 códigos de evento da Sascar.
4. **`fato_telemetria_deltas`**: Pacotes consolidados de condução (`obterDeltaTelemetriaIntegracaoInercia`), filtrando apenas `tipoDelta = 254` (eliminando a duplicata `255`), descartando trechos 100% zerados e gravando separado `tempo_faixa_amarela_com_acel_seg` e `tempo_faixa_amarela_sem_acel_seg`.
5. **`fato_telemetria_eventos`**: Infrações consolidadas (`obterEventoTelemetriaIntegracao`), já higienizadas contra pré-infrações e ruídos operacionais.
6. **`fato_tempo_direcao`**: Transições de jornada (`obterEventosTempoDirecao` — Dirigindo, Jornada, Parada, Refeição, Espera), filtradas apenas para os veículos monitorados.
7. **`log_execucoes_etl`**: Auditoria de todas as execuções do Cron Trigger e sincronizações.
8. **`dim_regras_pontuacao`**: Tabela de parametrização versionada dos **6 pilares** (SCD Tipo 2 com `vigencia_inicio` e `vigencia_fim`). Alterações futuras na régua criam uma nova versão sem alterar retroativamente períodos passados.
9. **`fato_fechamento_mensal`**: Tabela de snapshot congelado por competência (`YYYY-MM`) gerado na aba de Fechamento Mensal (incluindo `pct_faixa_amarela_com_acel` e `pct_faixa_amarela_sem_acel`).

---

## 4. Descobertas Técnicas & Saneamento de Dados (Calibração Validada)

* **Unidade de Distância (`distanciaPercorrida`):** A Sascar retorna o campo em **hectômetros (múltiplos de 100 metros)**. No SQL do Worker, divide-se por **`10.0`** (e não `1000.0`) para obter quilômetros exatos.
* **Saneamento Cirúrgico de Pulso de Odômetro/CAN (`VELOCIDADE_MAX_FISICA_KMH = 110` e `KM_ANORMAL_MIN_ALERTA_KM = 5.0`):**
  * Rastreadores com pulso de rede CAN descalibrado (ex.: `SDT0J10`) geram KM artificialmente alto em trechos isolados, enquanto os tempos por faixa de RPM (baseados no relógio interno do GPS) permanecem íntegros.
  * O Worker audita **linha a linha (trecho a trecho)** na `fato_telemetria_deltas` identificando duas assinaturas de falha:
    1. `SALTO_ODOMETRO_CAN`: `tempo_movimento_seg = 0` com distância `> 0.5 km`.
    2. `VELOCIDADE_IMPOSSIVEL`: `tempo_movimento_seg > 0` com velocidade média no trecho `> 110 km/h`.
  * **Isolamento no `km_rodado`:** O campo `km_rodado` soma **exclusivamente** os trechos íntegros, garantindo que falhas de sensor não inflem a elegibilidade nem as médias.
  * **Piso de Alerta (`5,0 km`):** Micro-oscilações de pulso inferiores a **5 km** no período são descartadas silenciosamente sem gerar alerta técnico falso. Falhas estruturais **≥ 5 km** ativam `km_anormal: true`, exibem a tag discreta de KM isolado e listam a placa no bloco de auditoria técnica para manutenção.
  * **Justiça Operacional:** O motorista **não sofre penalidade na nota, nos pontos nem bloqueio no pódio** por falhas de hardware do rastreador.
* **Separação da Faixa Amarela:**
  * `tempoDuracaoFaixaAmarelaComInercia` (`tempo_faixa_amarela_com_acel_seg`): Giro alto com pedal do acelerador acionado (desperdício de diesel).
  * `tempoDuracaoFaixaAmarerlaSemInercia` (`tempo_faixa_amarela_sem_acel_seg`): Desaceleração / uso de freio motor.
  * Para pacotes históricos gravados antes da migração das colunas, o Worker aplica fallback proporcional (25% c/ aceleração e 75% s/ aceleração) até os novos dias acumularem.
* **Faixa Extra Econômica (1º terço inferior da faixa verde):** O campo `tempoDuracaoFaixaAzul` vem zerado nos rastreadores da frota. A métrica real do 1º terço econômico da faixa verde vem no campo **`tempoDuracaoFaixaVerdeEconomicaSemInercia`** (`tempo_faixa_verde_econ_sem_inercia_seg`).
* **Faixa Econômica Total:** Calculada como `MAX(tempo_faixa_verde_total_seg, tempo_faixa_verde_econ_sem_inercia_seg + tempo_faixa_verde_econ_inercia_seg)` dividido pelo `tempo_movimento_seg`.
* **Aproveitamento de Embalo:** Calculado por `tempo_faixa_verde_econ_inercia_seg / tempo_movimento_seg`.

---

## 5. Higienização de Eventos (`EVENTOS_RUIDO_IGNORADOS`)

Para evitar que alertas de 1 segundo (pré-infrações) e pacotes internos de sensor sujem o banco e distorçam o ranking, o Worker descarta na coleta os seguintes IDs:

* **Pré-infrações:** `219` (Rotograma seco), `220` (Rotograma chuva), `221` (Excesso velocidade seco — representava 70% do volume bruto), `222` (Excesso velocidade chuva).
* **Ruído de sensor / operação / horímetros:** `210` (Freio a ar), `214` (Força G fraca), `223` (Tempo parado — já medido em segundos nos deltas), `225` (Alternador), `233` (Ignição/motor), `239` (Percurso), `251` (Entradas/saídas), `252`, `253`, `254`, `255` (Horímetros internos).

### Eventos Consolidados Mantidos e Usados na Pontuação:
* **Excesso de Velocidade:** `217`, `218`, `228`, `229`, `230`, `231`
* **Freada Brusca:** `236`
* **Aceleração Brusca / Força G Forte:** `235`, `216`
* **Monitoramento Complementar (Raio-X):** `227` (Excesso de Rotação), `234` (Pé na Embreagem), `237` (Banguela), `215` (Força G Média), `211` (Cinto).

---

## 6. Régua de Pontuação Base — 6 Pilares (Campanha Janeiro/2027)

* **Diferença entre Nota e Pontos:**
  * **Nota (0 a 100):** Avalia exclusivamente o comportamento técnico ao volante nos 6 pilares menos descontos de eventos de risco.
  * **Pontos (0 a 1.000):** Saldo de campanha calculado por `(Nota ÷ 100) × Pontos Máx.` caso o motorista atinja **KM Mínimo** (filtro natural para excluir operação urbana de praça) e **Nota Mínima**; caso contrário, os pontos zeram, mantendo a nota visível para coaching.
* **Composição da Nota Base (100 pontos):**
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

---

## 7. Rotina Autônoma & Limites do Worker (Cloudflare Free Tier)

* **Cron Trigger (`0 * * * *`):** A cada hora, processa um lote rotativo de `24` veículos (`LOTE_VEICULOS_POR_CICLO = 24`) olhando janela de `24h` (`JANELA_COLETA_HORAS = 24`).
  * *Matemática do plano gratuito:* `24 veículos × 2 chamadas (deltas + eventos) + 1 chamada jornada = 49 sub-requisições` (respeitando o teto de 50 sub-requisições/execução do Cloudflare Free Tier).
  * *Cobertura de frota:* Varre 145 veículos em ~6 horas e 180 veículos em ~7,5 horas, com janela de 24h protegida contra duplicidade via `INSERT OR IGNORE`.
  * *Sincronização diária:* Às `06:00 UTC` (`03:00` Brasília), executa `sincronizarCadastrosBase`.
* **Rotas HTTP (`GET` / `POST`):**
  * `/?acao=status`, `/?acao=filtros_base`, `/?acao=ranking`, `/?acao=raio_x`, `/?acao=consolidar_mes`, `/?acao=fechamentos`, `/?acao=regras`, `/?acao=salvar_regra`, `/?acao=sync_cadastros`, `/?acao=coletar`.

---

## 8. Roadmap de Evolução (Próximos Passos)

1. **Camada de Autenticação (`login.css` + `login.js`):** Implementar tela de bloqueio de acesso (`#telaBloqueioLogin`) seguindo o padrão visual VOCTT.
2. **Integração KMM (Abastecimentos Reais & Metas por Modelo):** Conectar os abastecimentos auditados do KMM e parametrizar metas de consumo por modelo/categoria de veículo (ex.: Iveco Daily 3/4 refrigerado vs. toco/truck/carreta), avaliando desvio relativo à meta de cada veículo.
3. **Expansão da Auditoria Geral da Frota:** Adicionar visões macro de ociosidade e eventos críticos consolidados por período na Aba 1 (`ranking.js`).
