<p align="center">
  <img src="./assets/logo.jpeg" alt="Stante" width="280"/>
</p>

<h1 align="center">Stante</h1>

<p align="center">
  Gestão centralizada de demandas de Vigilância em Saúde do Trabalhador (VISAT/CEREST)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Em%20desenvolvimento-E0A526?style=for-the-badge" alt="status"/>
  <img src="https://img.shields.io/badge/Metodologia-Scrumban-16261C?style=for-the-badge" alt="metodologia"/>
  <img src="https://img.shields.io/badge/Sprint-Atual-1B2B22?style=for-the-badge" alt="sprint"/>
</p>

<p align="center">
  <a href="https://sharing.clickup.com/90171494885/b/h/5-901710774440-2/e2df639a3523910">
    <img src="https://img.shields.io/badge/📋_Ver_Board_Completo-Abrir_no_ClickUp-E0A526?style=for-the-badge" alt="board"/>
  </a>
  <a href="https://drive.google.com/file/d/1KuRrKUckxbRy6CZpkiCz4VHuf7SGNOoQ/view?usp=drivesdk">
    <img src="https://img.shields.io/badge/🎥_Abrir_Screencast_Stante-E0A526?style=for-the-badge" alt="screencast"/>
  </a>
</p>

<img width="1518" height="874" alt="tela_principal" src="https://github.com/user-attachments/assets/a422eff5-fb39-40c9-88bb-a3470e3bc849" />

---

## 📝 Índice

- [Sobre o projeto](#sobre)
- [Como começar](#comecando)
- [Backlog priorizado](#backlog)
- [Metodologia](#metodologia)
- [Construído com](#construido-com)
- [Evidências](#evidencias)
- [Critérios atendidos](#criterios)
- [Histórias Implementadas](#historias-implementadas)
- [Pair Programming](#pair-programming)
- [Bug Tracker](#bug-tracker)
- [Como contribuir](#contribuir)
- [Hall of Fame — Equipe](#hall-of-fame)
- [Agradecimentos](#agradecimentos)
- [Licença](#licenca)
- [Sprint 1](#sprint-1)
- [Sprint 2](#sprint-2)
- [Sprint 3](#sprint-3)

<br/>

<a name="sobre"></a>
## 🧐 Sobre o projeto

O **Stante** é um sistema de gestão de demandas desenvolvido para a **VISAT/CEREST Recife** (Vigilância em Saúde do Trabalhador). Hoje, o fluxo de trabalho da equipe depende de planilhas e processos manuais para receber, distribuir, executar e responder formalmente a solicitações de órgãos como **MPT**, **TRT**, **Conselhos de Saúde** e **Sindicatos**.

Essa fragmentação gera:

- 🔴 Perda ou atraso no cumprimento de prazos legais
- 🔴 Falta de visibilidade sobre a carga de trabalho dos inspetores em campo
- 🔴 Dificuldade de rastrear o histórico de cada demanda
- 🔴 Ausência de retorno formal e padronizado aos órgãos demandantes

O Stante centraliza esse ciclo — do recebimento da demanda até o fechamento — dando **rastreabilidade, prazos visíveis e indicadores em tempo real** para quem gerencia, quem executa em campo e quem cobra uma resposta institucional.

> Projeto construído a partir de pesquisa documental, definição de proto-personas, matriz CSD, roteiro de entrevista semiestruturada e mapeamento de stakeholders.

<br/>

<a name="comecando"></a>
## 🏁 Como começar

Estas instruções vão te orientar a acompanhar ou contribuir com o projeto.

### Pré-requisitos

```
Node.js 20 ou superior (o projeto usa o 24, indicado no .nvmrc)
PostgreSQL 16 ou 17
Git
Acesso ao Space "RUMO 7" no ClickUp (solicite a um PM da equipe)
```

### Rodando localmente

```bash
git clone https://github.com/Rumo-7/stante.git
cd stante
npm install

createdb stante_dev                       # ou crie o banco pela sua ferramenta de PostgreSQL
cp apps/api/.env.example apps/api/.env    # ajuste DATABASE_URL e defina SEED_ADMIN_SENHA
cd apps/api
npx prisma migrate dev                    # cria as tabelas
npm run db:seed                           # órgãos, fiscais de exemplo e o primeiro gestor
npm run db:seed:demo                      # (opcional) demandas e contas de demonstração
npm run db:seed:apresentacao -- --confirmar  # (opcional) APAGA as demandas e recria o cenário de apresentação
cd ../..

npm run dev:api                           # API em http://127.0.0.1:4000
npm run dev:web                           # abra http://localhost:5173
```

Entre com o e-mail e a senha do gestor definidos em `SEED_ADMIN_*`. Outras contas se cadastram pela tela de login e são aprovadas pelo gestor na tela **Usuários**.

**Testes e verificação:** `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm test` (todos na raiz). Os testes de integração usam um banco separado e **apagam os dados dele**: crie o `stante_test`, copie `apps/api/.env.test.example` para `apps/api/.env.test` e rode `npm run db:test:prepare` uma vez.

**Estrutura:** `apps/api` (Node, Express, Prisma), `apps/web` (React, Vite), `packages/shared` (regras de prazo e schemas Zod usados pelos dois lados).

**Já implementado:**

- Login e cadastro com aprovação do gestor, troca de senha e senha provisória redefinida pelo gestor
- Perfis com permissões próprias: gestor, inspetor de campo e representante institucional
- Dashboard de indicadores com filtros
- Demandas: filtros, paginação, ações em lote, anexos, cálculo automático do prazo limite e o fluxo de demandas abertas em campo, que o gestor valida
- Histórico de cada demanda: quem fez o quê e quando (UH3)
- Reabertura de demanda concluída pelo gestor, com motivo registrado no histórico (UH15)
- Prazos em lista e calendário, com alertas automáticos de prazo crítico e vencido no sino de notificações (UH9)
- Sugestão de fiscal na atribuição da demanda (UH14)
- Recebimento de demandas do SEI (UH6): o gestor envia o print, o PDF ou o texto do documento e o formulário da nova demanda é preenchido (órgão, assunto, processo SEI, data de recebimento e prazo) para conferência. Processo e datas são lidos por regras fixas; órgão e assunto, com apoio de IA. Sem acesso direto ao SEI, a leitura parte do que a gestora já tem em mãos
- Fiscais, demandantes (com estatísticas por órgão) e gestão de usuários
- **Sentinela:** radar de prazos com selos de risco e parecer técnico de efetividade redigido com apoio de IA

**Ainda não implementado:** login com Google e gov.br (os botões já aparecem na tela de login), recuperação de senha por e-mail (a tela existe, mas falta o envio de e-mails no backend) e integração direta com a API do SEI (depende de acesso liberado pela TI do órgão; hoje a UH6 é atendida pela leitura de print, PDF ou texto).

### Demo online

**[🚀 Acessar a demo »](https://stante-2tm9.onrender.com/login)**

> A demo roda em planos gratuitos: após 15 minutos sem acesso o serviço "dorme", e o primeiro acesso seguinte leva de 30 a 60 segundos. Cadastre-se na tela de login; o gestor aprova a conta na tela **Usuários**.

**Como funciona:** o código da branch `main` fica no **GitHub**. O **Render** puxa esse código, compila e publica um único serviço web (a API Node/Express também entrega o front React compilado). A cada push na `main` ele republica sozinho e aplica as migrações pendentes do banco.

| Parte | Plataforma | Função |
|---|---|---|
| Código | GitHub (`Rumo-7/stante`) | Origem do deploy contínuo (`autoDeploy` na `main`) |
| Aplicação (API + front) | Render | Serviço web gratuito, configurado em [`render.yaml`](render.yaml) |
| Banco de dados | Neon | PostgreSQL gerenciado, acessado pelo Prisma |
| Anexos (PDF, DOC, DOCX, PNG, JPG) | Backblaze B2 | Bucket S3-compatível privado; o disco do Render é descartável |

### Publicando para testes

O projeto roda de graça no **Render** (aplicação), **Neon** (PostgreSQL) e um bucket S3-compatível, como o **Cloudflare R2** ou o **Backblaze B2** (anexos). O passo a passo, com o que esperar do plano gratuito, está em [`docs/deploy.md`](docs/deploy.md), e a configuração do serviço em [`render.yaml`](render.yaml).

### Acompanhando o projeto

Acesse o board completo com todas as tarefas e status:

**[📋 Abrir Board no ClickUp »](https://sharing.clickup.com/90171494885/b/h/5-901710774440-2/e2df639a3523910)**

### ScreenCast do Projeto

https://github.com/user-attachments/assets/9f1b4924-af34-40b4-bac9-eb5f91aa92e1

<br/>

<a name="backlog"></a>
## 🗂️ Backlog priorizado

15 histórias de usuário, no padrão **3Cs** (Card, Conversation, Confirmation), organizadas no board por status (Backlog → Pendente → Em progresso → Review → Closed).

| # | História de Usuário | Acessar | Diagrama |
|---|---|---|---|
| UH1 | ID único de rastreamento por demanda | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwpnq/TEVGXRVSX1Z0UCL) | [📊 Ver](./assets/diagramas/uh1_diagrama.png) |
| UH2 | Painel com contagem de demandas por status | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwt9e/LW6H9ZL78Z8HUDE) | [📊 Ver](./assets/diagramas/uh2_diagrama.png) |
| UH3 | Log de alterações (rastreabilidade) | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwu2k/HX8FUBPD5TZ7J3W) | [📊 Ver](./assets/diagramas/uh3_diagrama.png) |
| UH4 | Dashboard de indicadores com filtros | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwuf2/H4Z1MQ59PC71DPX) | [📊 Ver](./assets/diagramas/uh4_diagrama.png) |
| UH5 | Inspetor visualiza suas demandas e prazos | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwuya/DDAG9LLHH8HQRUG) | |
| UH6 | Recebimento de demandas via SEI | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwve0/M7GI6XM06WIWCF6) | [📊 Ver](./assets/diagramas/uh6_diagrama.png) |
| UH7 | Registro manual de demanda pelo gestor | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zww9r/8WNZ0CDT2BIU2KH) | [📊 Ver](./assets/diagramas/uh7_diagrama.png) |
| UH8 | Cálculo automático de prazo limite na entrada | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zwx7k/07O24YECIB2IB9K) | |
| UH9 | Alertas automáticos de proximidade do vencimento | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx0bv/EFTB3O3R5X3YIZF) | [📊 Ver](./assets/diagramas/uh9_diagrama.png) |
| UH10 | Indicador de carga de trabalho para distribuição | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx12y/4F06LLYQ9E9COGR) | [📊 Ver](./assets/diagramas/uh10_diagrama.png) |
| UH11 | Central de documentos e anexos por demanda | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx261/16EJYW5UEKI3FWY) | [📊 Ver](./assets/diagramas/uh11_diagrama.png) |
| UH12 | Controle de acesso e permissões por perfil | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx2kv/PEPXM70PQM7NO3H) | [📊 Ver](./assets/diagramas/uh12_diagrama.png) |
| UH13 | Fluxo reversível de etapas da demanda | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx3j6/894KFFYP30Z29AP) | [📊 Ver](./assets/diagramas/uh13_diagrama.png) |
| UH14 | Sugestão automática de inspetor para atribuição | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx4d4/G7GNZB7HDHPAMRH) | [📊 Ver](./assets/diagramas/uh14_diagrama.png) |
| UH15 | Reabertura de demanda vinculada ao histórico | [![ClickUp](https://img.shields.io/badge/Abrir_tarefa-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://sharing.clickup.com/90171494885/t/h/86e2zx50v/0RICF5ILXO4O8TX) | [📊 Ver](./assets/diagramas/uh15_diagrama.png) |
<br/>

<a name="metodologia"></a>
## 🔬 Metodologia

O processo de descoberta seguiu o fluxo: **Pesquisa documental → Persona preliminar → Entrevista → Validação → Persona final**, apoiado em:

- **Proto-personas** — Gestora VISAT, Inspetor de campo e Representante institucional
- **Matriz CSD** — Certezas, Suposições e Dúvidas sobre o problema
- **Mapeamento de stakeholders** — centrais, internos e externos
- **Roteiro de entrevista semiestruturada** — validação de hipóteses de dor com a equipe real
- **Jornada do usuário** — storyboard das três personas, ponta a ponta
- **Análise de dados públicos (SmartLab/Previdência Social)** — fundamentação do problema de subnotificação
- **Scrumban** — gestão do backlog e das sprints da equipe no ClickUp

<br/>

<a name="construido-com"></a>
## ⛏️ Construído com

Backend em Node.js (Express 5, TypeScript, Prisma, PostgreSQL), frontend em React (Vite, TanStack Query) e regras compartilhadas em um pacote próprio. Ferramentas de gestão e documentação:

- [ClickUp](https://clickup.com) — board, backlog e sprints
- [Markdown](https://www.markdownguide.org) — documentação
- [Shields.io](https://shields.io) — badges
- GitHub — avatares reais da equipe no Hall of Fame

<br/>

<a name="evidencias"></a>
## 📸 Evidências

**Board — visão geral**
<img src="./assets/board-view-1.png" alt="Board do projeto no ClickUp" width="100%"/>

**Backlog priorizado**
<img src="./assets/backlog-view.png" alt="Backlog priorizado no ClickUp" width="100%"/>

<br/>

<a name="criterios"></a>
## ✅ Critérios atendidos — Entrega 01

| Critério | Status |
|---|---|
| Mínimo de 15 histórias de usuário, padrão 3Cs | ✅ 15 histórias (UH1–UH15) |
| Backlog priorizado no board | ✅ ClickUp — colunas Backlog / Pendente / Em progresso / Review / Closed |
| Repositório público com README organizado | ✅ este documento |
| Papéis de cada integrante registrados | ✅ seção Hall of Fame |
| Print atualizado do board no README | ✅ seção Evidências |
| Print atualizado do backlog no README | ✅ seção Evidências |

<br/>

<a name="historias-implementadas"></a>
## 🎬 Histórias Implementadas

As histórias abaixo foram implementadas e validadas por meio de screencasts, disponíveis para consulta:

| # | História de Usuário | Screencast |
|---|---|---|
| UH1 | ID único de rastreamento por demanda | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/afa17fb6-07ad-40a4-88e4-b1b6f6d5c40e/Screen%20Recording%202026-10-21%20at%2015.35.53.mov?view=open) |
| UH2 | Painel com contagem de demandas por status | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/18c8f4bf-ec29-45db-bcd0-66c8f4748219/Screen%20Recording%202026-10-21%20at%2015.37.43.mov?view=open) |
| UH3 | Log de alterações (rastreabilidade) | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=googledrive&logoColor=E0A526)](https://drive.google.com/file/d/18vLXzIU3my8A7k-Ne9Im1EHm8xbc_VLl/view?usp=drive_link) |
| UH4 | Dashboard de indicadores com filtros | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/21faaaf5-5b36-42f4-843e-6060c594b854/Screen%20Recording%202026-10-21%20at%2015.39.15.mov?view=open) |
| UH5 | Inspetor visualiza suas demandas e prazos | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/803280fc-fcb0-44af-800a-49a05fae343b/Screen%20Recording%202026-11-04%20at%2017.03.41.mov?view=open) |
| UH6 | Recebimento de demandas via SEI (planilha CSV e leitura de print, PDF ou texto) | [![Screencast](https://img.shields.io/badge/Assistir_SEI-1B2B22?style=for-the-badge&logo=googledrive&logoColor=E0A526)](https://drive.google.com/file/d/1h6Jgt25ItGDnNKuiQNfrkVyj21g7VoQd/view?usp=drive_link) [![Screencast](https://img.shields.io/badge/Assistir_CSV-1B2B22?style=for-the-badge&logo=googledrive&logoColor=E0A526)](https://drive.google.com/file/d/1llKmf35s7DAtNmii9va78DWPiIXAT8YX/view?usp=drive_link) |
| UH7 | Registro manual de demanda pelo gestor | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/61102377-4a94-4fca-a876-2c551e000a3f/Screen%20Recording%202026-10-21%20at%2015.39.52.mov?view=open) |
| UH8 | Cálculo automático de prazo limite na entrada | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/3fae4b7f-9ba0-4f79-9f9f-065bed278107/Screen%20Recording%202026-11-04%20at%2017.00.09.mov?view=open) |
| UH9 | Alertas automáticos de proximidade do vencimento | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/eba05906-4106-4f67-863a-85d59fc43847/Screen%20Recording%202026-10-21%20at%2015.42.40.mov?view=open) |
| UH10 | Indicador de carga de trabalho para distribuição | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/6f9a8c62-1304-4e56-b093-f162050c7e82/Screen%20Recording%202026-11-04%20at%2016.51.31.mov?view=open) |
| UH11 | Central de documentos e anexos por demanda | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/d94379c4-60d2-47f3-8756-7aac7c0806be/Screen%20Recording%202026-11-04%20at%2016.37.02.mov?view=open) |
| UH12 | Controle de acesso e permissões por perfil | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/2b0a6175-f96d-4ffa-ac07-db7d851f552c/Screen%20Recording%202026-11-04%20at%2016.19.06.mov?view=open) |
| UH13 | Fluxo reversível de etapas da demanda | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=googledrive&logoColor=E0A526)](https://drive.google.com/file/d/1xvR7VK0DR-bDvVlqynDoOcNs5ldVHu0N/view?usp=drive_link) |
| UH14 | Sugestão automática de inspetor para atribuição | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=clickup&logoColor=E0A526)](https://t90171494885.p.clickup-attachments.com/t90171494885/0c9f5daa-075f-4cae-bbad-aa76abdd882e/Screen%20Recording%202026-11-04%20at%2016.06.42.mov?view=open) |
| UH15 | Reabertura de demanda vinculada ao histórico | [![Screencast](https://img.shields.io/badge/Assistir-1B2B22?style=for-the-badge&logo=googledrive&logoColor=E0A526)](https://drive.google.com/file/d/1lyJrt-iQWRP23tkgBKfX8zwEC2cgt43N/view?usp=drive_link) |

<br/>

<a name="sprint-1"></a>
## 🏃 Sprint 1

**Histórias da Sprint 1 — board**
<img src="./assets/sprint-1-view.png" alt="Board da Sprint 1 no ClickUp" width="100%"/>

**Backlog restante**
<img src="./assets/backlog-restante-view.png" alt="Backlog restante no ClickUp" width="100%"/>

<br/>

<a name="sprint-2"></a>
## 🏃 Sprint 2

**Histórias da Sprint 2 — board**
<img width="1024" height="765" alt="image" src="https://github.com/user-attachments/assets/66487cf7-6b0d-4c6b-9956-bef0c3af1116" />


**Backlog restante (Sprints 4 a 6)**
<img width="1191" height="359" alt="image" src="https://github.com/user-attachments/assets/9e4d533b-0960-4d63-8a37-5ca457a6a926" />


<br/>

<a name="sprint-3"></a>
## 🏃 Sprint 3

**Histórias da Sprint 3 — board**
<img src="./assets/sprint-3-view.png" alt="Board da Sprint 3 no ClickUp" width="100%"/>

**Backlog restante**
<img src="./assets/backlog-restante-sprint-3-view.png" alt="Backlog restante no ClickUp" width="100%"/>

<br/>

<a name="pair-programming"></a>
## 🤝 Pair Programming

João Souza e Miguel Cabral realizaram alterações e correções no frontend, entre elas a reorganização das pastas dos arquivos, melhorias no código e atualizações no README. Nenhuma etapa foi executada de forma individual: todo o trabalho foi feito em pair programming, por meio de chamada no Google Meet com compartilhamento de tela, de modo que ambos pudessem se apoiar mutuamente durante o desenvolvimento.

Yasmin Lopes e Lucas Calixto trabalharam na implementação da UH2

Yasmin Lopes e Marcos Felipe trabalharam na implementação da UH4

Yasmin Lopes e Jullya Medeiros trabalharam na implementação da UH7

Yasmin Lopes e Leandro Carvalho trabalharam na implementação da UH9

Yasmin Lopes e Miguel Cabral trabalharam na implementação da UH8

Yasmin Lopes e João Vitor trabalharam na implementação da UH10

Yasmin Lopes e Marcos Felipe trabalharam na implementação da UH11

Yasmin Lopes e Leandro Carvalho trabalharam na implementação da UH12

Yasmin Lopes e Lucas Calixto trabalharam na implementação da UH14

### Sprint 3 — autoria e integração por Pull Request

Na Sprint 3, cada mudança foi feita em uma branch própria e integrada por Pull Request. A tabela registra quem escreveu e quem integrou cada PR, de modo que o trabalho possa ser conferido no histórico do repositório.

| PR | O que entrega | Autoria | Integrado por |
|---|---|---|---|
| [#4](https://github.com/Rumo-7/stante/pull/4) | UH15 — Novo ciclo da demanda reaberta | Leandro Carvalho | Leandro Carvalho |
| [#5](https://github.com/Rumo-7/stante/pull/5) | UH3 — Histórico visual (etiquetas e cores por tipo) | Jullya Medeiros | Leandro Carvalho |
| [#6](https://github.com/Rumo-7/stante/pull/6) | UH6 — Importação de demandas pela planilha do SEI (CSV) | Yasmin Lopes | Leandro Carvalho |
| [#7](https://github.com/Rumo-7/stante/pull/7) | UH3 — Prazo editável e registrado no histórico | Lucas Calixto | Yasmin Lopes |
| [#8](https://github.com/Rumo-7/stante/pull/8) | UH13 — Fluxo reversível de etapas com justificativa | Marcos Felipe | Leandro Carvalho |
| [#9](https://github.com/Rumo-7/stante/pull/9) | Correção: constantes e validações centralizadas | Lucas Calixto | Leandro Carvalho |
| [#12](https://github.com/Rumo-7/stante/pull/12) | CI com cobertura e verificação do deploy | Leandro Carvalho | João Souza |
| [#13](https://github.com/Rumo-7/stante/pull/13) | CI dos testes do pacote compartilhado | João Souza | Lucas Calixto |
| [#14](https://github.com/Rumo-7/stante/pull/14) | Guia de contribuição (CONTRIBUTING.md) | João Souza | Lucas Calixto |
| [#16](https://github.com/Rumo-7/stante/pull/16) | Lint, Dependabot e auditoria de dependências | Leandro Carvalho | Yasmin Lopes |
| [#17](https://github.com/Rumo-7/stante/pull/17) | UH6 — Nova demanda preenchida a partir de print, PDF ou texto do SEI | Lucas Calixto | Yasmin Lopes |

Daqui em diante, trabalhos feitos em dupla registram a outra pessoa no commit com `Co-authored-by`, como descrito no [CONTRIBUTING.md](CONTRIBUTING.md).

<br/>

<a name="bug-tracker"></a>
## 🐛 Bug Tracker

Bugs e melhorias técnicas identificados no código são registrados como issues no próprio repositório.

**Issues abertas**
<img width="1600" height="375" alt="image" src="https://github.com/user-attachments/assets/51157973-21c0-4e8b-aeff-fe36fb2cf5ee" />

**[🔗 Ver todas as issues »](https://github.com/Rumo-7/stante/issues)**

<br/>

<a name="contribuir"></a>
## 🎈 Como contribuir

1. Crie uma branch a partir de `main` referenciando a tarefa do ClickUp:
   ```bash
   git checkout -b feature/UHx-nome-da-tarefa
   ```
2. Faça commits seguindo o padrão [Conventional Commits](https://www.conventionalcommits.org):
   ```
   feat: adiciona cálculo automático de prazo
   fix: corrige exibição de status no painel
   docs: atualiza README
   ```
3. Abra um Pull Request vinculando a tarefa correspondente no ClickUp.
4. Peça revisão de pelo menos 1 dev do time antes do merge em `main`.

<br/>

<a name="hall-of-fame"></a>
## ✨ Hall of Fame — Equipe RUMO 7

<table>
<tr>
<td align="center">
<a href="https://github.com/lopesyas"><img src="https://github.com/lopesyas.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/lopesyas">Yasmin Lopes</a></b><br/><sub>Product Manager</sub>
</td>
<td align="center">
<a href="https://github.com/lucas-calixto-lemos"><img src="https://github.com/lucas-calixto-lemos.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/lucas-calixto-lemos">Lucas Calixto</a></b><br/><sub>Product Manager</sub>
</td>
<td align="center">
<a href="https://github.com/juuvmed"><img src="https://github.com/juuvmed.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/juuvmed">Jullya Medeiros</a></b><br/><sub>Data Analyst</sub>
</td>
<td align="center">
<a href="https://github.com/marcos-felipe17"><img src="https://github.com/marcos-felipe17.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/marcos-felipe17">Marcos Felipe</a></b><br/><sub>Data Engineer</sub>
</td>
</tr>
<tr>
<td align="center">
<a href="https://github.com/O-bono"><img src="https://github.com/O-bono.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/O-bono">Miguel Cabral</a></b><br/><sub>Front-end Developer</sub>
</td>
<td align="center">
<a href="https://github.com/itsjvsouza"><img src="https://github.com/itsjvsouza.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/itsjvsouza">João Souza</a></b><br/><sub>Back-end Developer</sub>
</td>
<td align="center">
<a href="https://github.com/leandrodev-sudo"><img src="https://github.com/leandrodev-sudo.png" width="80" style="border-radius:50%"/></a><br/>
<b><a href="https://github.com/leandrodev-sudo">Leandro Carvalho</a></b><br/><sub>Back-end Developer</sub>
</td>
<td></td>
</tr>
</table>
<a name="licenca"></a>
## 📄 Licença

Projeto acadêmico desenvolvido para a CESAR School. Uso restrito à equipe RUMO 7 — sem licença open-source definida até o momento.

<br/>

<div align="center">

time **RUMO 7** — CESAR School

</div>
