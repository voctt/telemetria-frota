# Contexto & Continuidade — Coletor e Painel de Telemetria Sascar x KMM (Cargosoft)

**Data de referência:** 02/12/2026 | **Meta de Implantação Oficial:** 01/01/2027  
**Repositório Frontend (GitHub Pages):** `https://github.com/voctt/telemetria-frota`  
**URL Pública do Painel:** `https://voctt.github.io/telemetria-frota/`  
**API / Worker Backend (Cloudflare):** `https://api-telemetria-sascar.klapowsko.workers.dev`  
**Banco de Dados Permanente:** Cloudflare D1 (`db-telemetria-sascar` | `database_id: ab0eb115-1eed-4840-b850-5bfce386eeba`)  
**Data Lake Corporativo (Master Data RH/Frota):** PostgreSQL KMM (via conexão TCP direta `node:net` no Worker e disponível aqui via `Kmm Bridge`)

---

## 1. Regras e Preferências de Trabalho (Obrigatórias)
* **Arquivos completos e sequenciais:** Ao editar ou criar código, entregar **1 arquivo completo por vez** para commit direto (nunca trechos parciais ou múltiplos arquivos juntos).
* **Sem dados inventados ou valores fixos sem base:** Não assumir nem exibir faixas numéricas fixas de RPM por modelo de veículo enquanto a parametrização por modelo não existir; trabalhar exclusivamente com dados reais da base.
* **Estilo de escrita:** Não usar travessão longo (`—`) nos textos gerados para relatórios e diagnósticos ao motorista.
* **Identidade visual:** Tema claro minimalista (`#F4F6F9`), layout widescreen (`1680px`), governança de abas por perfil e impressão limpa em PDF A4 de 2 páginas.

---

## 2. O Que Já Está Concluído e Validado em Produção

### A. Backend (`api-telemetria-sascar` Worker + Cloudflare D1)
1. **Integração Direta com Data Lake PostgreSQL KMM (`sincronizarMotoristasKmm`):**
   * Conexão TCP direta (`node:net`) com `folha.funcionario_dados`, enriquecendo `dim_motoristas` com `matricula_kmm`, `nome_kmm`, `cod_unidade_kmm`, `filial_kmm`, `cargo_kmm` e `situacao_kmm`.
   * Consolidação canônica dual-key (`KMM_<matricula>`) e whitelist CLT (apenas motoristas ativos disputam o ranking; `id_motorista = 0` fica isolado na Auditoria Operacional).
2. **Otimização de Cota Cloudflare Free Tier & Saneamento Cirúrgico:**
   * Coleta horária incremental (`ultima_coleta_telemetria - 30 min`, teto 24h) para lote rotativo de `24` veículos (`48` sub-requisições por ciclo) e sincronização cadastral semanal (segunda-feira 03:00 Brasília).
   * Isolamento automático de saltos de hodômetro/CAN e velocidades impossíveis (`> 110 km/h`, piso de alerta `>= 5 km`), separação da Faixa Amarela (`c/ aceleração` vs. `s/ aceleração - freio motor`), Faixa Extra Econômica (1º terço do verde) e isenção de `Parado e Ligado` para frota 3/4 refrigerada de farmácia.

### B. Frontend Modular no GitHub (`index.html`, `styles.css`, `core.js`, `ranking.js`, `instrutor.js`, `raiox.js`, `fechamento.js`, `executiva.js`, `parametros.js`, `ARQUITETURA.md`)
1. **Governança de Abas & Layout Widescreen (`1680px`):**
   * **Abas Operacionais (fundo claro):** `1. Ranking & Auditoria`, `2. Raio-X Individual & PDF`, `3. Fechamento Mensal`.
   * **Abas Executivas / Diretoria (bloco escuro `#0F172A` com bloqueio/desbloqueio via botão de perfil):** `4. Central Executiva`, `5. Frota, Economia & Litros`, `6. Parâmetros & Régua`.
2. **Aba 1 (`ranking.js`):**
   * Filtro por Filial (KMM), KPIs de condução, Pódio Olímpico Top 3, filtros rápidos por faixa de nota (`Excelente ≥ 80`, `Regular 65–79`, `Atenção 50–64`, `Crítico < 50`), tabela centralizada com **Pills Analíticas VOCTT (`kpi-pill-meter`)** e bloco de *Auditoria Operacional & Sensores*.
3. **Aba 2 (`instrutor.js` + `raiox.js` + `styles.css`):**
   * Cabeçalho com chips de metadados limpos, card dinâmico da Nota Final (Ouro/Prata/Bronze/Semáforo) e card escalável de veículos utilizados (suportando acumulado anual).
   * **Mostrador Analógico Híbrido `GAUGE.png`:** Espelhado (Verde à esquerda -> Amarelo no topo -> Vermelho à direita) com ponteiro dinâmico calibrado por zona e hodômetro digital exibindo o KM válido auditado, ao lado do gráfico de rosca ampliado.
   * **Impressão PDF A4:** Calibrada em **2 páginas exatas** sem cabeçalhos/rodapés nativos do navegador (`@page { margin: 0 }`).
4. **Abas 4 e 5 (`executiva.js`):**
   * Comparativo executivo por filial KMM, distribuição de performance da frota, evolução anual (Jan–Dez) dos fechamentos congelados, Top 5 Produtividade vs. Foco de Treinamento e base de consumo de referência (`km/l`).

---

## 3. Próximos Passos Planejados (Backlog / Roadmap)

1. **Integração de Frota KMM (Marca, Modelo & Porte de Veículo):**
   * Consultar o catálogo de tabelas de frota/veículos no Data Lake PostgreSQL do KMM (via `Kmm Bridge`) e atualizar o Worker (`sincronizarVeiculosKmm`) para gravar **Marca, Modelo, Porte/Categoria (`Carreta`, `Truck / Toco`, `3/4`) e Filial** na `dim_veiculos` do D1.
   * Segmentar rankings, pódios e a Aba 5 (*Frota, Economia & Litros*) por **Categoria/Porte e Marca/Modelo**.
2. **Dimensões Executivas Anuais (Motorista do Ano & Matriz Mensal):**
   * Consolidar a pontuação anual (Jan–Dez, teto `12.000 pts`) e exibir a matriz mensal de notas por motorista na Aba 4 (*Central Executiva*).
3. **Integração KMM Fase 2 (Abastecimentos Reais & Metas de km/l por Modelo):**
   * Cruzar abastecimentos auditados do KMM com metas parametrizadas por modelo/categoria de veículo para calcular litros reais economizados vs. desperdiçados.
4. **Camada Completa de Autenticação (`login.css` + `login.js`):**
   * Substituir o desbloqueio por senha executiva pela tela de autenticação completa por usuário/perfil (`#telaBloqueioLogin`).

---

### Como Iniciar o Próximo Chat:
Cole este documento e peça para **inspecionarmos o catálogo de tabelas de frota/veículos no Data Lake PostgreSQL do KMM** para iniciarmos o **Item 1 do Roadmap (Marca, Modelo & Porte de Veículo)**.
