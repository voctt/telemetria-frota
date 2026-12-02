# Arquitetura do Sistema — Coletor & Painel de Telemetria Sascar x KMM (Cargosoft)

**Última atualização:** 02/12/2026  
**Meta de Implantação Oficial:** 01/01/2027  
**Repositório Frontend (GitHub Pages):** `https://github.com/voctt/telemetria-frota`  
**URL Pública do Painel:** `https://voctt.github.io/telemetria-frota/`  
**API / Worker Backend (Cloudflare):** `https://api-telemetria-sascar.klapowsko.workers.dev`  
**Banco de Dados Permanente:** Cloudflare D1 (`db-telemetria-sascar` | `database_id: ab0eb115-1eed-4840-b850-5bfce386eeba`)  
**Data Lake Corporativo (Master Data RH/Frota):** PostgreSQL KMM (`folha.funcionario_dados` e cadastro de frota via conexão TCP direta `node:net`)

---

## 1. Visão Geral e Premissas de Negócio

O sistema coleta, higieniza e consolida dados de telemetria da **Sascar (`SasIntegraWSService`)**, cruzando-os com a base oficial de recursos humanos do **KMM (`folha.funcionario_dados`)** para mensurar exclusivamente o **comportamento de condução e direção defensiva dos motoristas próprios CLT** (faixa verde, faixa extra econômica, embalo/inércia, faixa amarela c/ aceleração, faixa amarela s/ aceleração - freio motor, ligado parado e eventos consolidados de risco), além de auditar a rastreabilidade operacional (viagens sem motorista identificado e falhas de pulso de odômetro/CAN).

### Separação de Responsabilidades (Sascar vs. KMM vs. Frontend)
* **Sascar (Sistema Atual):** Fonte oficial para **tempos de condução por faixa de RPM**, **aproveitamento de embalo**, **marcha lenta / ligado parado** e **eventos consolidados de risco**. *(A coleta de eventos de jornada/Lei do Motorista foi desativada para economizar sub-requisições e manter foco 100% em condução).*
* **KMM Data Lake PostgreSQL — Fase 1 (Em Produção):** Fonte Única da Verdade (Master Data) para **identificação oficial de colaboradores CLT** (`MATRICULA`, `NOME`, `CPF`, `UNIDADE_NEGOCIO`/Filial, `CARGO` e `SITUACAO`), eliminando cadastros duplicados da Sascar, terceiros/agregados e pessoal interno de manutenção/apoio.
* **KMM Data Lake PostgreSQL — Fase 2 (Próxima Etapa):** Integração com o **cadastro de veículos do KMM** para sincronizar **Marca, Modelo e Porte/Categoria (`Carreta`, `Truck / Toco`, `3/4`)** em `dim_veiculos`, permitindo rankings separados por porte de veículo e análise técnica por modelo, além do cruzamento futuro com **abastecimentos reais em bomba (km/l)** e metas parametrizadas por modelo.
* **Frontend Inteligente (`instrutor.js` + `raiox.js` + `executiva.js`):** Toda a base pedagógica de Eco-Condução, geração de painéis gráficos (Mostrador Híbrido de RPM com `GAUGE.png` + ponteiro dinâmico e Gráfico de Rosca ampliado), cards de Semáforo de Orientação e consolidados executivos por filial/frota rodam diretamente no navegador, permitindo ajustes instantâneos de didática sem alterar o backend.
* **Governança de Acesso por Perfil (Operacional vs. Diretoria):** A barra de navegação separa visualmente as **3 Abas Operacionais** (fundo claro, acesso livre) das **3 Abas Executivas / Diretoria** (bloco escuro `#0F172A` com bloqueio visual em cinza/cadeado no modo operacional e desbloqueio via senha executiva no botão de perfil do topo).
* **Operação Refrigerada (Farmácia 3/4):** Veículos refrigerados precisam permanecer com motor ligado durante paradas de descarga para manter o baú gelado. Por isso, o painel mantém a opção **"Isentar Parado e Ligado"** (`ignorar_parado=1`) ativada por padrão nas telas de Ranking e Raio-X.

---

## 2. Integração KMM (`folha.funcionario_dados`), Saneamento de Cadastro & Whitelist

Como o cadastro da Sascar contém históricos antigos, múltiplos IDs para o mesmo condutor, zeros à esquerda suprimidos no CPF e logins de teclado fora do padrão, o Worker executa uma pipeline de saneamento e unificação:

### A. Matching em 4 Níveis de Confiança (`sincronizarMotoristasKmm`)
Ao sincronizar com `folha.funcionario_dados` (priorizando registros ativos `DATA_DEMISSAO IS NULL` e `FUNCIONARIO_ID DESC`), cada `id_motorista` da Sascar passa pela seguinte escada:
1. **Nível 1 — Matrícula Exata:** `login_teclado` (ou prefixo numérico do nome, ex.: `1515 - NOME`) comparado com `MATRICULA`, `COD_OPERACIONAL` ou `MATRICULA_PONTO` do KMM.
2. **Nível 2 — CPF Normalizado (11 dígitos):** Limpeza de pontuação + `padStart(11, '0')` para recuperar CPFs cujo zero à esquerda foi cortado pela Sascar, descartando sequências inválidas (`00000000000` ou `< 8` dígitos).
3. **Nível 3 — Nome Completo Normalizado:** Remoção de acentos, prefixos numéricos e preposições (`DE`, `DA`, `DO`, `DOS`, `DAS`, `E`), exigindo unicidade de CPF no KMM para evitar colisão de homônimos.
4. **Nível 4 — Similaridade Levenshtein (`>= 90%`):** Absorve pequenos erros de digitação no cadastro da Sascar quando não há ambiguidade com outro colaborador do KMM.

Uma vez vinculado, o registro do D1 assume integralmente `matricula_kmm`, `nome_kmm`, `cod_unidade_kmm`, `filial_kmm`, `cargo_kmm` e `situacao_kmm` vindos do KMM.

### B. Consolidação Canônica Dual-Key (`matricula_kmm` + `id_motorista`)
* **Zero Duplicidade no Backend e Frontend:** Nas consultas de `filtros_base`, `ranking`, `raio_x` e `consolidar_mes`, todos os `id_motorista` da Sascar vinculados à mesma `matricula_kmm` são agrupados sob uma única chave canônica (`KMM_<matricula>`). No frontend (`ranking.js` e `raiox.js`), a seleção de motorista e o cálculo da posição no ranking cruzam prioritariamente pela **`matricula_kmm`** (`dataset.matricula`), resolvendo motoristas com múltiplos IDs Sascar.
* **Retrocompatibilidade (Dual-Key):** A API retorna tanto `matricula_kmm` quanto `id_motorista` (principal) e `ids_sascar_vinculados` (array completo). A rota `?acao=raio_x` resolve automaticamente tanto `?matricula=...` quanto `?idMotorista=...` para todos os IDs vinculados àquela matrícula.

### C. Regra Estrita de Elegibilidade (Whitelist CLT)
* **`ehMotoristaProprioElegivel`:** Apenas colaboradores vinculados à folha CLT do KMM (`matricula_kmm` e `filial_kmm` válidos) e cujo `cargo_kmm` contenha **`MOTORISTA`** (ex.: `MOTORISTA`, `MOTORISTA TRUCK`, `MOTORISTA CARRETEIRO`) participam do ranking competitivo, dos dropdowns de filtro e do fechamento mensal.
* **Expurgo Automático:** Terceiros/agregados sem ficha CLT na folha e colaboradores internos de apoio/manutenção/compras são automaticamente barrados da classificação.
* **Auditoria Sem Motorista (`id_motorista = 0`):** O registro `id_motorista = 0` permanece preservado no retorno do `ranking` para alimentar o card de *KM Sem Motorista Logado* e o painel de *Auditoria Operacional* na Aba 1.

---

## 3. Mapa de Arquivos do Frontend (Arquitetura Modular)

O frontend foi dividido em arquivos pequenos e independentes por responsabilidade. **Ao iniciar um novo chat para solicitar ajustes, consulte este mapa para enviar apenas o arquivo específico da tela desejada:**

| Arquivo | Responsabilidade / Escopo | Quando enviar para ajuste |
| :--- | :--- | :--- |
| **`index.html`** | Casca principal da aplicação, cabeçalho com logos (`logo_cargo_verde- PNG.png` e `logo_voctt_grandee.png`), botão de alternância de perfil (`#btnAlternarPerfilDiretoria`), barra de abas dividida entre **Operacional (Abas 1 a 3)** e **Executiva/Diretoria (Abas 4 a 6 em bloco escuro)**, filtros rápidos por faixa de nota (`#tierFilterBar`), modais de Metodologia e Desbloqueio Diretoria, e contêineres das 6 abas. | Quando precisar adicionar/remover colunas de tabela, campos de filtro, botões, novas abas ou preparar a camada de login (`#telaBloqueioLogin`). |
| **`styles.css`** | Identidade visual clara corporativa (`#F4F6F9`), layout widescreen (`max-width: 1680px`), abas executivas escuras (`.tabs-group-exec`, `.tab-exec.locked`), filtros rápidos (`.tier-pill`), Pills Analíticas centralizadas com sub-barra integrada (`.kpi-pill-meter`), card dinâmico da Nota Final (`.score-tier-ouro/prata/bronze/alta/media/baixa`), mostrador híbrido (`.rx-png-gauge-stage`) e folha de impressão `@media print` calibrada em **2 páginas A4** sem cabeçalhos/rodapés nativos do navegador (`@page { margin: 0 }`). | Quando quiser ajustar cores, tamanhos, alinhamentos, largura de tela ou layout de impressão PDF. |
| **`core.js`** | URL do Worker (`API_BASE`), funções `apiGet`/`apiPost` com cache em `sessionStorage` (TTL 5 min), controle de governança e sessão da Diretoria (`isAcessoDiretoriaLiberado`, `definirAcessoDiretoria`, `confirmarDesbloqueioDiretoria`), helpers de formatação KMM (`formatarFilialCurta`, `formatarMetaMotoristaKmm`), troca de abas e carga inicial de filiais, placas e motoristas unificados. | Quando precisar mudar regras de cache, senha/perfil de acesso, conexão com API, troca de abas ou carga inicial de filtros. |
| **`ranking.js`** | **Aba 1 (Ranking & Auditoria):** KPIs da frota, filtro por Filial, Pódio Olímpico Top 3 com matrícula/filial, filtros rápidos por faixa de nota (`Excelente ≥ 80`, `Regular 65–79`, `Atenção 50–64`, `Crítico < 50`), tabela centralizada com Pills Analíticas VOCTT (`renderizarCelulaBarraMeta`), modal dinâmico de Regras de Avaliação, busca por nome/matrícula/filial e bloco separado de **Auditoria Operacional & Sensores**. | Quando quiser ajustar regras de exibição do ranking, pódio, KPIs do topo, filtros de faixa, modal de metodologia ou o bloco de auditoria. |
| **`instrutor.js`** | **Base de Conhecimento & Motor Visual do Instrutor:** Regras práticas de Eco-Condução, gerador do **Mostrador Analógico Híbrido (`GAUGE.png` espelhado com ponteiro dinâmico calibrado por zona + hodômetro digital de KM válido)**, gerador do **Gráfico de Rosca SVG ampliado**, motor de **Cards de Semáforo (🟢/🟡/🔴)** com badge âmbar/laranja de atenção e agrupador compacto de infrações (`agruparEventosParaResumoRaioX`). | Quando quiser refinar textos de orientação aos motoristas, regras de semáforo, calibração angular do ponteiro no gauge ou agrupamento de eventos. |
| **`raiox.js`** | **Aba 2 (Raio-X Individual & PDF):** Consulta unificada por `matricula_kmm` / `idMotorista` / `placa`, cabeçalho com chips de metadados limpos (`.rx-meta-chips`), card dinâmico da Nota Final com selo de colocação (`#1º no Ranking`), card escalável de veículos utilizados (suportando acumulado anual), barras dos 6 indicadores vs. meta, card de Eventos de Risco com resumo de segurança/conformidade, renderização dos gráficos/semáforo de `instrutor.js` e impressão PDF. | Quando quiser ajustar a montagem da ficha individual, ordem dos blocos ou layout de impressão do Raio-X. |
| **`fechamento.js`** | **Aba 3 (Fechamento Mensal):** Consolidação congelada por competência (`YYYY-MM`), listagem de meses fechados e exibição do ranking histórico congelado com matrícula/filial KMM e atualização forçada sem cache obsoleto. | Quando quiser ajustar o fechamento mensal ou colunas da tabela de competências fechadas. |
| **`executiva.js`** | **Abas 4 e 5 (Central Executiva & Frota, Economia & Litros — Restrito Diretoria):** Comparativo executivo por filial KMM (`agruparDesempenhoPorFilial`), distribuição de performance da frota, evolução anual Jan–Dez baseada nos fechamentos congelados, Top 5 Produtividade vs. Foco de Treinamento e base de consumo de referência (`km/l`) preparada para receber Marca/Modelo/Porte do KMM. | Quando quiser ajustar indicadores estratégicos da diretoria, gráficos evolutivos ou análises de economia de diesel por frota/modelo. |
| **`parametros.js`** | **Aba 6 (Parâmetros & Régua — Restrito Diretoria):** Formulário de edição de metas/pesos dos 6 pilares + descontos, soma dinâmica dos 100 pontos, gravação de nova versão da régua e histórico de vigências. | Quando quiser ajustar o formulário de parâmetros ou a tabela de histórico de réguas. |
| **`GAUGE.png`** | Mostrador analógico base usado no Painel de Eficiência de RPM do Raio-X (espelhado via CSS para iniciar no Verde à esquerda e terminar no Vermelho à direita). | Asset visual. |
| **`logo_cargo_verde- PNG.png`** | Logo oficial da Cargosoft (exibida no cabeçalho e no cabeçalho do Raio-X PDF). | Asset visual. |
| **`logo_voctt_grandee.png`** | Logo oficial da VOCTT Inteligência Logística (exibida no canto direito do cabeçalho). | Asset visual. |

---

## 4. Estrutura do Banco de Dados (Cloudflare D1)

O banco `db-telemetria-sascar` possui **9 tabelas** (8 ativas + 1 legada desativada) com índices únicos (`INSERT OR IGNORE`) para evitar duplicidade:

1. **`dim_veiculos`**: Armazena exclusivamente os veículos próprios com telemetria ativa (`isTelemetria = true` — atualmente 145 veículos, escalável para 180+ veículos), com cursor rotativo `ultima_coleta_telemetria` *(preparada para receber `marca_kmm`, `modelo_kmm`, `porte_veiculo` e `filial_veiculo_kmm` na Fase 2)*.
2. **`dim_motoristas`**: Motoristas sincronizados da Sascar enriquecidos com o Master Data do KMM (`id_motorista`, `nome`, `cpf_documento`, `login_teclado`, `ativo`, `matricula_kmm`, `nome_kmm`, `cod_unidade_kmm`, `filial_kmm`, `cargo_kmm`, `situacao_kmm`, `atualizado_em`).
3. **`dim_tipos_evento`**: Dicionário oficial com os 33 códigos de evento da Sascar.
4. **`fato_telemetria_deltas`**: Pacotes consolidados de condução (`obterDeltaTelemetriaIntegracaoInercia`), filtrando apenas `tipoDelta = 254` (eliminando a duplicata `255`), descartando trechos 100% zerados e gravando separado `tempo_faixa_amarela_com_acel_seg` e `tempo_faixa_amarela_sem_acel_seg`.
5. **`fato_telemetria_eventos`**: Infrações consolidadas (`obterEventoTelemetriaIntegracao`), já higienizadas contra pré-infrações e ruídos operacionais.
6. **`fato_tempo_direcao`**: *(Tabela legada mantida apenas para compatibilidade histórica — coleta desativada em 02/12/2026).*
7. **`log_execucoes_etl`**: Auditoria de todas as execuções do Cron Trigger, sincronizações Sascar e sincronizações KMM.
8. **`dim_regras_pontuacao`**: Tabela de parametrização versionada dos **6 pilares** (SCD Tipo 2 com `vigencia_inicio` e `vigencia_fim`). Alterações futuras na régua criam uma nova versão sem alterar retroativamente períodos passados.
9. **`fato_fechamento_mensal`**: Tabela de snapshot congelado por competência (`YYYY-MM`) gerado na aba de Fechamento Mensal (incluindo `matricula_kmm`, `filial_kmm`, `pct_faixa_amarela_com_acel` e `pct_faixa_amarela_sem_acel`).

---

## 5. Descobertas Técnicas & Saneamento de Dados (Calibração Validada)

* **Unidade de Distância (`distanciaPercorrida`):** A Sascar retorna o campo em **hectômetros (múltiplos de 100 metros)**. No SQL do Worker, divide-se por **`10.0`** (e não `1000.0`) para obter quilômetros exatos.
* **Saneamento Cirúrgico de Pulso de Odômetro/CAN (`VELOCIDADE_MAX_FISICA_KMH = 110` e `KM_ANORMAL_MIN_ALERTA_KM = 5.0`):**
  * Rastreadores com pulso de rede CAN descalibrado (ex.: `BDY0H51`, `SDT0J10`) geram KM artificialmente alto em trechos isolados, enquanto os tempos por faixa de RPM (baseados no relógio interno do GPS) permanecem íntegros.
  * O Worker audita **linha a linha (trecho a trecho)** na `fato_telemetria_deltas` identificando duas assinaturas de falha:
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

## 7. Régua de Pontuação Base — 6 Pilares (Campanha Janeiro/2027)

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

## 8. Rotina Autônoma & Economia de Cota (Cloudflare Free Tier)

* **Cron Trigger (`0 * * * *`):**
  * **Coleta de Telemetria (Horária):** Processa um lote rotativo de `24` veículos (`LOTE_VEICULOS_POR_CICLO = 24`) utilizando **janela dinâmica incremental por veículo** (`ultima_coleta_telemetria - 30 min`, com teto de `24h`).
    * *Matemática do plano gratuito:* `24 veículos × 2 chamadas (deltas + eventos) = 48 sub-requisições` (abaixo do teto de 50 sub-requisições/execução, com 44% menos leitura/escrita D1 após a remoção da jornada).
    * *Cobertura de frota:* Varre 145 veículos em ~6 horas e 180 veículos em ~7,5 horas, sem reprocessar horas antigas já coletadas.
  * **Sincronização Cadastral & KMM (Semanal — Segunda-feira às `06:00 UTC` / `03:00` Brasília):** Executa `sincronizarCadastrosBase` + `sincronizarMotoristasKmm` via conexão TCP direta (`node:net`) ao PostgreSQL do KMM, gravando no D1 **apenas os registros que sofreram alteração**.
* **Rotas HTTP (`GET` / `POST`):**
  * `/?acao=status`, `/?acao=sync_kmm`, `/?acao=filtros_base` (retorna `veiculos`, `motoristas` unificados e `filiais`), `/?acao=ranking` (aceita `inicio`, `fim`, `placa`, `filial`, `ignorar_parado`, `simular_atual`), `/?acao=raio_x` (aceita `matricula` ou `idMotorista` ou `placa`), `/?acao=consolidar_mes`, `/?acao=fechamentos`, `/?acao=regras`, `/?acao=salvar_regra`, `/?acao=sync_cadastros`, `/?acao=coletar`.

---

## 9. Roadmap de Evolução (Próximos Passos Planejados)

1. **Integração de Frota KMM (Marca, Modelo & Porte de Veículo):**
   * Consultar a tabela de veículos no Data Lake PostgreSQL do KMM (via conector TCP já existente no Worker) para sincronizar **Marca, Modelo, Porte (`Carreta`, `Truck / Toco`, `3/4`) e Filial** na `dim_veiculos` do D1.
   * Segmentar rankings e pódios por **Categoria/Porte de Veículo**, evitando comparar física de carreta rodoviária com 3/4 urbano.
2. **Dimensões Executivas de Ranking (Filiais & Motorista do Ano):**
   * **Painel de Campeões por Filial:** Consolidado na Aba 4 (`4. Central Executiva`), registrando `posicao_geral` e `posicao_filial` e matriz mensal de notas por motorista.
   * **Ranking Anual (Motorista do Ano):** Visão consolidada anual (Jan–Dez) somando os pontos congelados dos 12 Fechamentos Mensais (teto de `12.000 pts`, premiando constância mês a mês).
3. **Aba de Análise Técnica por Marca & Modelo de Veículo:**
   * Evoluir a Aba 5 (`5. Frota, Economia & Litros`) com comparativo de eficiência operacional, faixa verde, embalo e consumo por marca/modelo em cada filial (independente de motorista) para apoiar decisões de compra e manutenção de frota.
4. **Integração KMM Fase 2 (Abastecimentos Reais & Metas de km/l por Modelo):**
   * Cruzar abastecimentos auditados do KMM com metas parametrizadas por modelo/categoria de veículo, avaliando desvio relativo à meta real de consumo (litros economizados vs. desperdiçados).
5. **Camada Completa de Autenticação (`login.css` + `login.js`):**
   * Substituir o desbloqueio por senha executiva da Diretoria pela tela completa de bloqueio de acesso (`#telaBloqueioLogin`) seguindo o padrão visual VOCTT.
