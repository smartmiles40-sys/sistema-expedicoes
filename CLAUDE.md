# Sistema Operacional de Expedições — CLAUDE.md

Este arquivo é a memória persistente do projeto. **Leia antes de modificar qualquer código.**

## 🎯 Negócio

Web app interno para uma agência de turismo focada em **expedições** (viagens em grupo). Substitui uma planilha Excel atual usada pelo time de operações, comercial e financeiro.

- Agência: **Se Tu For, Eu Vou**
- 10+ expedições simultâneas (grupos de 15-30 pax pra Peru, Patagônia, Japão, Egito etc.)
- Cada expedição tem: dados gerais, lista de passageiros, custos com fornecedores em várias moedas, pagamentos, checklist operacional, controle de documentos/vistos, rooming list
- Origem dos passageiros: **Bitrix24 CRM** (deals = inscrições). Sincronização via **n8n**.
- Time vem de planilha. UX **precisa parecer "planilha turbinada"**, não SaaS genérico.

## 📖 Glossário (memorize)

| Termo | Definição |
|---|---|
| Expedição | Viagem em grupo organizada pela agência (ex: "Peru – Ago 2026") |
| Pax | Passageiro (jargão de turismo) |
| DMC | Destination Management Company (fornecedor local no destino) |
| Day-by-day | Roteiro detalhado dia a dia |
| Rooming list | Distribuição de quartos por hotel |
| Net | Preço de custo (do fornecedor) |
| Markup | Margem aplicada sobre o net |
| Líder | Pessoa da agência que viaja com o grupo (não-pagante) |
| Cortesia | Pax não-pagante (líder, brinde, parceria) |

## 🛠️ Stack

- **Next.js 16** (App Router, TypeScript, Server Components por padrão).
  - ⚠️ `params` e `searchParams` são `Promise` — sempre `await`.
  - ⚠️ `cookies()` e `headers()` são async.
- **Tailwind CSS v4** — paleta semântica em `app/globals.css` via `@theme`. **Não há `tailwind.config.ts`** (Tailwind v4 não usa).
- **TanStack Table v8** para tabelas densas com edição inline.
- **Supabase** (Postgres + Auth + Realtime) via `@supabase/ssr`.
  - **Status atual: não conectado.** Código pronto, mas `NEXT_PUBLIC_DEV_AUTH_BYPASS=true` faz o app rodar com **mock data** (`lib/mock-data.ts`).
- **Zod** validação cliente + servidor.
- **React Hook Form** para forms.
- **date-fns** com locale `pt-BR`.
- **lucide-react** para ícones.
- **cmdk** command palette (P6).
- **sonner** toasts (P6).
- **recharts** para gráficos (P5).
- **@dnd-kit** para drag-and-drop (rooming).
- **shadcn-style** UI primitives (escritos manualmente em `components/ui/` — não tem CLI shadcn rodando porque a paleta é custom).

## 🎨 Princípios de UX (críticos)

- Tabela densa é a tela principal, **não** formulário.
- Edição inline (célula → digitar → Tab/Enter salva).
- Atalhos: `Tab` navega, `Enter` confirma, `Esc` cancela, `/` busca, `n` nova linha.
- Mínimo de modais — preferir **drawer lateral** (`components/ui/Drawer.tsx`).
- **Cores semânticas** (não decorativas):
  - 🔵 `editavel` (azul) — campo editável
  - ⚪ `auto` (cinza) — campo automático/calculado
  - 🟢 `vinculado` (verde) — vindo de outra fonte (ex: Bitrix)
  - 🟠 `atencao` (laranja) — prazo próximo
  - 🔴 `critico` (vermelho) — vencido / falta documento
  - 🟣 `lista` (roxo) — select / status
- Densidade alta: linhas 32px, fonte 13px, padding 6/12.
- Mobile-first **NÃO se aplica aqui** — esse é um app interno operacional, sempre desktop.

## 📁 Estrutura de pastas

```
/app
  /(auth)
    /login           — magic link
  /(app)             — rotas autenticadas (entrada padrão: /dashboard)
    /expedicoes      — lista
      /[id]          — detalhe (7 tabs)
        /passageiros
        /custos
        /pagamentos
        /checklist
        /documentos
        /rooming
    /fornecedores    — CRUD
    /cambios         — taxas BRL
    /configuracoes   — usuários, constantes
    layout.tsx       — shell autenticado
  /api
    /bitrix
      /passageiro-sync
      /expedicao-sync
    /health

/components
  /ui                — primitives (Button, Input, Drawer, Badge, Tabs...)
  /tables            — DataTable, EditableCell
  /forms             — campos reutilizáveis
  /layout            — Sidebar, Header, UserMenu, AppShell

/lib
  /supabase          — client.ts, server.ts, admin.ts, auth.ts
  /bitrix            — types, mapping, validators, stage-mapping
  /data              — funções de fetch (delegam pra Supabase ou mock)
  utils.ts           — cn(), formatters
  constants.ts       — MARGEM_MINIMA etc
  dev-mode.ts        — bypass de auth
  mock-data.ts       — fixtures pra rodar sem Supabase

/db
  /migrations
    0001_initial_schema.sql
    0002_seed.sql

/types
  database.ts        — tipos do schema (escritos à mão; gerar com supabase gen types depois)

/docs
  N8N_INTEGRATION.md
```

## 🗄️ Schema do Banco

Diagrama ASCII das relações (alto nível):

```
auth.users  ──1:1──  usuarios (papel)
                       │
                       ├── responsavel_op ─┐
                       └── responsavel_com ┤
                                           ▼
fornecedores ──── dmc_principal ──→  expedicoes
   │                                     │
   │                                     ├──< passageiros ──< documentos
   │                                     │        │
   │                                     │        ├──→ quartos (rooming)
   │                                     │        └──< passageiro_requisitos ──→ arquivos (evidência)
   │                                     │
   │                                     ├──< custos ──< pagamentos
   │                                     │
   │                                     └──< checklist_itens (self-FK: dependencia)
   │
   └────────── (FK em custos, pagamentos)

requisitos_destino (destino) — catálogo do que cada destino exige
cambios (moeda PK) — tabela de taxas BRL
audit_log — INSERT/UPDATE/DELETE em tabelas críticas
vw_prontidao_passageiro — VIEW: semáforo Apto/Atenção/Bloqueado por pax
```

Detalhes em `db/migrations/0001_initial_schema.sql`. Triggers: `set_updated_at`, `audit_*`.

RLS habilitado em todas as tabelas com políticas iniciais permissivas (autenticado → tudo). Refinar antes de prod.

## 🛒 Base de clientes & compras (histórico Bitrix)

Base de TODOS que já compraram (negócios GANHOS no Bitrix), com total gasto e
histórico de viagens. Puxado do Bitrix pelo **n8n** → `POST /api/bitrix/importar-compras`
(valida `x-webhook-secret`; aceita lote `{ compras: [...] }`; upsert idempotente por
`bitrix_deal_id`). Tabela **`compras_bitrix`** (migration `0048`): deal_id, contato,
cpf, nome, titulo, data_compra, valor, moeda, funil, etapa. RLS: leitura autenticado,
escrita só service role.

- **Agregação:** `lib/data/compras.ts` (`listClientesCompras` agrupa por identidade
  CPF→contato→nome, soma total gasto, ordena por quem mais gastou; `comprasDaPessoa`
  casa por CPF/contato pra usar no perfil global). Sem tipo no `types/database.ts`
  (usa service-role client loose). Degrada sem a tabela (retorna []).
- **UI:** página **`/clientes`** ("Clientes & compras", item na Sidebar) — tabela
  ordenada por total gasto, busca, drawer com o histórico de viagens. Financeiro
  assume BRL (marca `*` se houver outra moeda).
- **Escopo definido:** só negócios GANHOS, com valores/totais, e mantido sincronizado
  (carga inicial + webhook de novos ganhos). A LÓGICA de puxar fica num node do n8n
  (fora do repo), igual ao resto da integração.

## 🔌 Integração Bitrix (P7)

Eventos: `ONCRMDEALADD`, `ONCRMDEALUPDATE`, `ONCRMCONTACTUPDATE`.

Fluxo: Bitrix → n8n (transforma payload) → POST `/api/bitrix/passageiro-sync` (com header `x-webhook-secret`).

Mapeamento de estágios: `lib/bitrix/stage-mapping.ts`. Campos custom (UF_CRM_CPF, UF_CRM_PASSAPORTE) em `lib/bitrix/mapping.ts`.

Detalhes: `docs/N8N_INTEGRATION.md`.

**Sync de passageiros do Bitrix (webhook único do n8n):** o n8n tem **UM só workflow**
(HTTP Request, sem Code node) que recebe `{ expedicao_codigo, stage_id, category_id }`,
filtra os deals daquela coluna, pega cada contato e manda o **contato cru** pro endpoint
**`/api/bitrix/sync-contato`**, que TRADUZ os campos (CPF 2, passaporte, datas,
telefone/e-mail) e faz o upsert. A tabela de passageiros (realtime) atualiza sozinha.
- **Etapa do Bitrix por expedição (migration 0063):** `expedicoes.bitrix_stage_id` guarda
  o **STAGE_ID completo** (ex. `C29:UC_F6M93I`) da coluna daquela expedição no Bitrix —
  é o que removeu o de-para hardcoded de dentro do n8n (antes o workflow tinha um objeto
  gigante `codigo→stage`). Agora o sistema manda a etapa pronta; a `category_id` sai do
  prefixo `C<cat>:` (`categoriaDoStage`). Campo editável no `EditarExpedicaoDrawer`
  ("Etapa do Bitrix (STAGE_ID)"); preencher UMA vez por expedição (vale pra 2027/2028+).
- **Helper `lib/bitrix/sync-expedicao.ts`:** `dispararSyncExpedicaoN8n({codigo, stageId})`
  (POST no `N8N_SYNC_URL` + header `x-sync-secret` = `N8N_SYNC_SECRET`) e o fan-out
  `sincronizarTodasExpedicoesBitrix(sb)` (todas as ativas com etapa preenchida).
- **Botão "Atualizar do Bitrix" (aba Passageiros, por expedição):** server action
  `sincronizarExpedicaoBitrix(expedicaoId)` (`.../passageiros/bitrix-sync-actions.ts`) —
  lê `codigo`+`bitrix_stage_id` e chama o helper; **exige a etapa preenchida** (senão
  retorna erro). Reaproveita o placeholder antigo no `PassageirosTabela.tsx`.
- **Sync AUTOMÁTICA (fan-out diário 09:00 BRT via n8n Schedule):** quem dispara o fan-out
  diário é um **Schedule no n8n** (nó Schedule `0 9 * * *` timezone America/Sao_Paulo → nó
  HTTP GET `https://sistema-expedicoes.vercel.app/api/bitrix/sync-todas` com header
  `Authorization: Bearer <CRON_SECRET>`). A rota roda `sincronizarTodasExpedicoesBitrix`
  (todas as ativas com etapa). Preferiu-se o n8n ao cron do Vercel porque o **Hobby tem
  horário aproximado** e, principalmente, **exige `CRON_SECRET` setado na Vercel** (sem ele a
  rota de cron dá 401 e não roda). `GET /api/bitrix/sync-todas` também serve pra disparo
  manual. ⚠️ `CRON_SECRET` precisa existir na Vercel **e** no header do n8n (mesmo valor).
  `/api/bitrix` já está liberado no `middleware.ts`.
  - **Cron do Vercel (`vercel.json`, `"0 3 * * *"`):** `/api/expedicoes/atualizar-status`
    faz **só** a atualização de status por data (Em andamento/Concluída) — **não** dispara
    mais o fan-out (isso saiu daqui pra não rodar 2x junto com o n8n). Também exige o
    `CRON_SECRET` (o Vercel injeta o `Authorization: Bearer` automaticamente quando a env existe).
- **Rotas DESATIVADAS no app (`lib/feature-flags.ts`):** por decisão do operacional, as
  automações abaixo foram **bloqueadas direto no sistema** (respondem 403, independente do
  n8n) — pra reativar, flip da flag + deploy. Desativadas: `/api/expedamigo/onboarding-diario`
  (onboarding WhatsApp), `/api/bitrix/passageiro-sync` e `/api/bitrix/expedicao-sync` (sync
  por **evento** do Bitrix), `/api/bitrix/importar-compras` (base Clientes & compras). ⚠️
  **NÃO** desativadas (seguem ativas): `/api/bitrix/sync-contato` e `/api/bitrix/sync-todas`
  (o fan-out das 09:00 usa) + `/api/health`. O acesso ao ExpedAmigo agora é por link mágico
  gerado no app (aba Novas vendas / painel do passageiro), não mais pelo onboarding do n8n.
- **`lib/bitrix/upsert-passageiro.ts`** (`upsertPassageiroBitrix`): grava/atualiza o
  passageiro; compartilhado por `/api/bitrix/passageiro-sync` (payload pronto) e
  `/api/bitrix/sync-contato` (traduz o contato cru + endereço). **Casamento REFORÇADO**
  (anti-duplicata): 1) `bitrix_deal_id` (global); senão, DENTRO da expedição, 2) CPF
  (dígitos), 3) `bitrix_contact_id`, 4) nome + data de nascimento (`acharNaExpedicao`). Só
  cria linha nova se nenhum casar (antes casava só por deal OU CPF, o que duplicava
  contato sem CPF/deal).
  **Anexar avulso (fix):** se o casamento por `bitrix_deal_id` cai numa linha **AVULSA**
  (`expedicao_id = null`) e **não-pendente** (`pendente_aprovacao ≠ true`), a sync
  **ANEXA** essa linha nesta expedição (`expedicao_id = exp.id` + `nova_venda = true` +
  gera requisitos) em vez de só atualizar no lugar — senão quem entrou avulso e cujo deal
  está na coluna da expedição ficava "solto" (fora da expedição). Avulso pendente de
  aprovação NÃO é anexado (respeita a fila de inscrição).
  **Política "SÓ PREENCHE VAZIO":** passageiro novo é criado completo; num que JÁ existe,
  só grava os campos que estão **vazios** no sistema — NUNCA sobrescreve dado já preenchido
  (protege edição manual do operacional). Correção feita no Bitrix num campo já preenchido
  NÃO flui sozinha (de propósito). `status_reserva` só é setado na criação.
- **Fila "Novas vendas" (migration 0064):** coluna `passageiros.nova_venda bool` — a sync
  marca `true` só ao **CRIAR** uma linha nova (deal que não existia = venda nova); update
  não mexe. Página **`/novas-vendas`** (item na Sidebar, badge verde, `contarNovasVendas`)
  lista os `nova_venda=true` (exceto expedição cancelada) pra triagem; "Marcar vista" /
  "Marcar todas vistas" zeram o flag (`marcarVendaVista`/`marcarTodasVendasVistas`,
  `podeDecidirInscricao`). Espelha a feature "Receitas". Actions em
  `app/(app)/novas-vendas/actions.ts`. Degrada sem a coluna (lista vazia).
  - **Botão "WhatsApp" (1 clique):** `prepararWhatsappVenda(passageiroId)` gera o **link
    mágico** de acesso (`criarLinkAcesso`), **libera o ExpedAmigo** (`liberado_expedamigo`)
    e monta a **mensagem de boas-vindas** (`montarMensagemOnboarding`, já com o nome da
    expedição) + o link `wa.me/55<fone>?text=…`. A UI abre o WhatsApp do passageiro com
    tudo pronto; depois mostra "Abrir WhatsApp" (âncora, fallback de popup) e "Copiar
    mensagem" (copia o texto completo com o link). Sem telefone → copia a mensagem.

## 🚦 Estado atual

| Prompt | O que entrega | Estado |
|---|---|---|
| P0 | Setup, deps, paleta, CLAUDE.md | ✅ |
| P1 | Schema SQL + tipos + helpers Supabase | ✅ (sem rodar; Supabase pendente) |
| P2 | Login + shell + dashboard placeholder | ✅ (auth bypass em dev) |
| P3 | Lista de Expedições | ✅ |
| P4 | Detalhe Expedição (7 tabs) | ✅ |
| P5 | Dashboard exec + Fornecedores + Câmbios + Config | ✅ |
| P6 | Command palette + atalhos + dark mode + realtime | ✅ |
| P7 | Webhooks Bitrix | ✅ |
| P8 | Motor de Processos (checklist = SOP real do ClickUp) | ✅ |
| P9 | Motor de Prontidão para Embarque (requisitos + semáforo + painel) | ✅ (mock; Supabase pendente) |

## ✅ Checklist = Motor de Processos (P8)

O checklist espelha o **SOP real da agência** (ClickUp "Processos - Expedição"):
**23 processos operacionais em 5 fases por ANTECEDÊNCIA ao embarque** (+ "Pós-viagem"
opcional). Não é mais uma lista genérica por categoria.

- **Fases** (`ETAPA_CHECKLIST` em `lib/constants.ts`, na ordem da timeline):
  `Após o fechamento` → `12 a 6 meses` → `6 a 2 meses` → `2 meses a 15 dias` →
  `Na semana` → `Pós-viagem`. Metadados (janela de dias, prazo de referência) em
  `FASES_CHECKLIST`; `faseAtualChecklist(diasAteEmbarque)` calcula a fase corrente.
- **Catálogo:** `lib/processos/template.ts` (`PROCESSOS_EXPEDICAO`, 23 itens operacionais verbatim
  do ClickUp + subtarefas) e o builder puro `construirChecklistPadrao()` que instancia
  os itens calculando `prazo = data_embarque − offset`.
- **Seeding:** server action `gerarChecklistPadrao(expedicaoId)` (em
  `app/(app)/expedicoes/actions.ts`). Disparada pelo empty-state da aba checklist e
  pelo toggle "Gerar checklist padrão" do `NovaExpedicaoDrawer`. No Supabase insere
  pais e depois filhos (FK `parent_id`).
- **Subtarefas:** coluna `parent_id` (self-FK) + `ordem` — migration
  `0009_checklist_processos.sql`. UI com linhas expansíveis e progresso por pai.
- **UI:** `ChecklistTabela.tsx` agrupa por fase, mostra timeline, barra de progresso por
  fase, destaque da fase atual, checkbox de conclusão e status editável inline.
- **Dashboard:** card "Processos das expedições" + KPI de atrasados/próximos
  (`getResumoProcessos()` em `lib/data/expedicoes.ts`).

⚠️ Ao mexer no checklist: as 4 etapas antigas (`Pós-venda/Pré-viagem/Operação/Pós-viagem`)
**não existem mais** — use os valores de `ETAPA_CHECKLIST`.

## 🚦 Prontidão para Embarque (P9)

Responde "este passageiro pode embarcar?" de forma **calculada**, espelhando o motor
de processos do P8 (catálogo + instâncias + status):

- **Catálogo:** `requisitos_destino` define o QUE cada destino exige (passaporte,
  visto, vacina, seguro, financeiro…). Fonte em `lib/prontidao/requisitos-destino.ts`.
- **Instâncias:** `passageiro_requisitos` = status de cada exigência por pax
  (status, validade, nº, evidência via `arquivo_id`, responsável). Unique `(passageiro_id, tipo)`.
- **Financeiro:** `passageiros` ganhou `valor_contratado_brl`, `valor_pago_brl`,
  `saldo_brl` (gerado) e `status_financeiro` — espelhados do Bitrix via n8n.
  Mais campos de embarque: contato de emergência, restrições, contrato, check-in.
- **Passaporte (híbrido):** o item "Passaporte" exige **validade** (`validade_passaporte`
  ≥ 6 meses após o retorno) **E** um **anexo foto/PDF** — só fica Apto com os dois
  (ramo próprio em `avaliarProntidao`, `piorSemaforo`). O **anexo é 1 por PESSOA**:
  `passageiros.passaporte_arquivo_id` (CAMPO_PESSOAL → propaga entre todas as expedições
  da pessoa; migration `0026`). O drawer (modo `soAnexo`) grava via `atualizarAnexoPassaporte`
  (não na instância). O **item "Documento Pessoal" foi REMOVIDO** (migration `0026` apaga
  instâncias + arquivos "Documento Pessoal — prontidão"; enum mantém o valor, inofensivo).
- **Vacina UNIVERSAL da pessoa (`lib/prontidao/vacina-sync.ts`):** o Certificado de Febre
  Amarela vale pra vida toda, mas o requisito "Vacina" é instância **por expedição** (um
  destino pode DISPENSAR). O estado da vacina (arquivo + status + validade) **espelha entre
  TODAS as linhas da pessoa** (casadas por CPF, dígitos ou formatado): editar
  arquivo_id/status/validade de "Vacina" no `atualizarRequisitoCampo` chama
  `propagarVacinaPessoa(..., {sobrescrever:true})` → mexeu numa, vale em todas. **Exceção:**
  slot **"Dispensado"** (destino não exige) NUNCA é tocado nem propagado — é decisão
  por-destino. `espalharCertificadoVacina` é o modo **herança** (`sobrescrever:false`, só
  preenche slot vazio) usado ao semear requisitos de nova expedição / incluir pax / inscrição.
  A Área do Líder resolve o anexo da checagem pelo **`arquivo_id` da própria instância** (não
  só pelos arquivos fichados na linha), e `linkAssinadoLider` libera o download de passaporte/
  evidência fichados em OUTRA expedição que o CPF lidere.
- **Ingressos Machu Picchu (só Peru):** requisitos "Ingresso Machu Picchu" (**até 2 anexos**
  — `maxAnexos`) e "Ingresso Trem Machu Picchu" (**vários** — ida/volta), ambos no fluxo
  `soAnexoMultiplo` do `ProntidaoPaxDrawer`; só entram no template de Peru; OPCIONAIS e
  só-anexo (conjunto `ANEXO_OPCIONAL` em `regras.ts`; clicáveis mesmo com semáforo "na").
  Categoria de arquivo "Bilhetes"; os dois se separam pela **descrição** (`"<tipo> —
  prontidão"`), já que dividem a categoria. Migration `0025` só faz `ALTER TYPE
  tipo_requisito ADD VALUE` (sem backfill).
- **Anexos OPCIONAIS:** o **Contrato** é opcional (assinado = ok; senão "na", não
  bloqueia — `checarContrato`). Os **Ingressos Machu Picchu** também (conjunto
  `ANEXO_OPCIONAL`). Ficam em `REQUISITOS_COM_ANEXO_OBRIGATORIO` só p/ o drawer mostrar
  o anexador.
- **Semáforo:** `vw_prontidao_passageiro` (SQL) e `lib/prontidao/regras.ts` (TS, usado
  no mock) implementam a MESMA lógica → `Apto` / `Atenção` / `Bloqueado`.
  Regras: passaporte válido ≥ 6m após retorno (`MESES_VALIDADE_PASSAPORTE_PADRAO`),
  requisito obrigatório-bloqueante resolvido, saldo zerado (vira bloqueio a ≤ 15 dias
  do embarque — `DIAS_BLOQUEIO_FINANCEIRO`).
- **Seeding:** `gerarRequisitosPadrao(expedicaoId)` instancia os requisitos do
  destino (idempotente por pax). Disparado **automaticamente ao incluir um
  passageiro** (`criarPassageiro`), no import CSV e no `passageiro-sync` do Bitrix.
- **UI:** **fundida na aba Passageiros** (não há mais aba "Prontidão" separada).
  A tabela de passageiros ganhou uma coluna **Prontidão** (badge Apto/Atenção/Bloqueado);
  clicar abre o `ProntidaoPaxDrawer` (`app/(app)/expedicoes/[id]/passageiros/`) com o
  semáforo por exigência + drawer de edição do requisito (status/validade/responsável)
  e o botão "Gerar requisitos de {destino}". `passageiros/page.tsx` carrega
  `getProntidaoExpedicao()` + `listUsuarios()`. Card no dashboard
  (`getResumoProntidao()`) e avisos linkam pra `/expedicoes/[id]/passageiros`.
- **Aéreo Nacional (migration 0067):** requisito `"Aéreo Nacional"` = a conexão
  brasileira até o embarque internacional (ex.: Fortaleza→GRU). Está na
  `BASE_INTERNACIONAL` (`requisitos-destino.ts`), então é **Obrigatório/bloqueante em
  TODA expedição**, mas tem **ramo próprio** em `avaliarProntidao` (`regras.ts`) que só
  bloqueia **quem precisa**: `precisaAereoNacional` = passageiro cuja `endereco_cidade`
  normalizada **não é "são paulo"** (capital). Quem é de São Paulo embarca direto → semáforo
  **"na"** ("Não requer"). Sem cidade cadastrada = assume que precisa (operacional resolve:
  emite o bilhete ou marca **"Dispensado"**, que libera qualquer um — ex.: quem vai de
  carro). **Fluxo igual ao "Aéreo Internacional"** (não status-based): está em
  `REQUISITOS_COM_ANEXO_OBRIGATORIO` + `ehAereo` no `ProntidaoPaxDrawer` → mostra "Aéreo
  comprado com a gente?" + anexar voucher/bilhete + localizador (sem pílulas de status); quem
  precisa só fica Apto com o **voucher anexado** (`checarDocumentoAnexo`) ou "Dispensado".
  `ANEXO_CONFIG["Aéreo Nacional"]` (categoria "Aéreos"). NÃO precisa de backfill:
  `avaliarProntidao` avalia o template mesmo sem instância (não-SP sem bilhete → bloqueio).
  ⚠️ A migration 0067 só faz `ALTER TYPE tipo_requisito ADD VALUE` (a view SQL
  `vw_prontidao_passageiro` NÃO foi atualizada — o app usa só o `regras.ts`).
- **Enums:** `TIPO_REQUISITO`, `OBRIGATORIEDADE`, `STATUS_REQUISITO`, `PRONTIDAO`,
  `COR_PRONTIDAO` em `lib/constants.ts`.

## 👤 Perfil global do passageiro + retroalimentação

Não existe tabela `pessoas`: uma "pessoa" é a **agregação** de várias linhas
`passageiros` (uma por expedição), agrupadas por identidade em
`chaveIdentidade()` (CPF → Bitrix → e-mail → nome) — `lib/data/pessoas.ts`,
`PessoaAgregada`. A aba global `/passageiros` lista essas pessoas.

- **Passageiro avulso (sem expedição):** `passageiros.expedicao_id` é **anulável**
  (migration `0014`). Uma pessoa pode existir na base operacional sem estar em
  nenhuma expedição — criada pelo botão "Novo passageiro" da `/passageiros`
  (action `criarPassageiroAvulso`, `expedicao_id = null`). A agregação a inclui
  (aparece com 0 expedições) e ela pode ser alocada depois via
  `adicionarPassageiroExistente` (cria uma nova linha vinculada). Avulsos não
  entram em listas de expedição nem em prontidão (sem `expedicao_id`).
- **Dados PESSOAIS** (`CAMPOS_PESSOAIS` em `actions.ts`: nome, cpf, passaporte,
  validade, nascimento, e-mail, telefone, contato de emergência, restrições,
  condições médicas) pertencem à PESSOA. **Dados da RESERVA** (tipo, status,
  quarto, voo, financeiro, observações) ficam na linha da expedição.
- **Retroalimentação:** editar um campo pessoal — seja no perfil global
  (`atualizarDadosPessoais`) ou no drawer dentro da expedição
  (`atualizarPassageiroLote`) — propaga para TODAS as linhas da mesma identidade
  via `propagarDadosPessoais()`, e revalida `/passageiros` + cada expedição
  afetada. Editar dado de reserva NÃO propaga.
- **Documentos:** o perfil global mostra os arquivos de todas as linhas da pessoa
  (`listArquivosDePassageiros` + filtro por `idsPassageiros`); novos uploads
  ancoram na expedição mais recente (`expedicaoIdAncora`/`passageiroIdAncora`).
- **Arquivos no modo mock:** as rotas `/api/arquivos/{upload,[id],[id]/download}`
  têm branch `DEV_USE_MOCK_DATA` que persiste em disco sob `.dev-uploads/`
  (`lib/data/arquivos-mock.ts`: `index.json` + um `.blob` por id). As funções de
  leitura (`lib/data/arquivos.ts`) também leem desse store. Assim upload/preview/
  delete de documentos funcionam localmente sem Supabase; com Supabase conectado,
  o branch real assume e o store fica inerte. `.dev-uploads/` é gitignorado.

## 🎖️ Fidelidade (marco de expedições)

Mostra em que viagem (cronológica) da PESSOA a expedição atual entra — destaca os
marcos 3ª/5ª/10ª. Lógica pura em `lib/fidelidade.ts` (`construirPosicoesFidelidade`
usa `PessoaAgregada.expedicoes` ordenadas por `data_embarque`, ignora canceladas;
`ehMarco` = {3,5,10}). Calculada **no servidor** em `passageiros/page.tsx` e passada
como `posicoesFidelidade: Record<passageiroId, posição>`. UI: `FidelidadeBadge`
(1ª viagem não exibe; ≥2ª mostra "Nª" discreto; marco vira selo "★ Nª expedição"),
usado na tabela de passageiros e no header do `EditarPassageiroDrawer`. Testes em
`lib/fidelidade.test.ts`.

## 🛏️ Conexão "viajam juntas" (mesmo quarto)

Marca pessoas que viajam juntas (casal/família) **por expedição** para o rooming.
Modelo: coluna `passageiros.conexao_viagem_id uuid` (token de agrupamento, sem
tabela própria; mesmo token na mesma expedição = mesma conexão; `null` = sem
conexão) — migration **`0019_conexao_viagem.sql`**. Actions em `expedicoes/actions.ts`:
`conectarPassageiros` (≥2, faz merge de conexões pré-existentes), `removerDaConexao`
(dissolve se sobrar <2), `desfazerConexao`, `alocarConexaoNoQuarto` (aloca todos no
mesmo quarto; valida `CAPACIDADE_QUARTO` de `lib/constants.ts`). UI no `RoomingBoard`:
painel "Viajam juntas" (criar/editar via `ConexaoViagemDrawer`/desfazer), dot colorido
por conexão nos cards, e por hotel um status "juntos/separados" com botão **"Juntar no
Quarto X"**. Enforcement é **rígido** (não pode ficar separado): o drag aloca/remove a
conexão como **bloco** (`alocar`/`desalocarConexao` usam `membrosConexaoByPax`; rejeita
se não couberem juntos no quarto), e o **export fica bloqueado** (faixa vermelha) se
`conexoesSeparadas` (membros em quartos diferentes no mesmo hotel) > 0. A separação só
surge ao criar conexão sobre gente já em quartos distintos → resolve no botão "Juntar".

## 🎉 Momentos especiais (Visão Geral da expedição)

Card na Visão Geral (`app/(app)/expedicoes/[id]/page.tsx`, largura total) com os
"acontecimentos" do grupo, calculados no servidor:
- **Marcos de fidelidade** (3ª/5ª/10ª): `construirPosicoesFidelidade(pessoas, id)` +
  `ehMarco` (`lib/fidelidade.ts`); rótulo via `ordinalFem`.
- **Aniversariantes na viagem**: `aniversarioNaViagem(nascimento, embarque, retorno)` (`lib/utils.ts`).
- **Estreantes** (1ª viagem): posição de fidelidade === 1.
Tudo derivado (sem tabela nova). Cada item = avatar + nome + detalhe.

## 🧭 Portal do ExpedAmigo (passageiro)

Portal público do viajante, **separado do sistema operacional** (sem sidebar/abas
internas, identidade de marca "Se Tu For, Eu Vou", cara de produto do viajante).
Espelha tecnicamente a Área do Líder: rota pública, server actions com **service
role**, **só leitura**.

- **Acesso (`/amigo`):** login por **CPF + senha**. O **1º acesso é por LINK MÁGICO**
  (`/a/<codigo>` ou `/amigo/acesso?t=…`): o viajante abre o link e **cria a própria senha**
  (vira hash em `acesso_senhas`) sem precisar de senha anterior — o token já autentica.
  **A senha provisória aleatória foi APOSENTADA** nos botões de admin (a coluna
  `senha_provisoria` continua no schema e no login por legado, mas não é mais gerada).
  **A data de nascimento como senha foi REMOVIDA** (migration 0040). Sem hash/provisória →
  a pessoa só entra pelo link.
- **Liberação por expedição (migration 0040):** `passageiros.liberado_expedamigo` — a
  expedição só aparece no portal quando o operacional libera. Botão **"Liberar ExpedAmigo"**
  no card admin da **página do passageiro** (`ExpedamigoPainel` + `expedamigo-actions.ts`):
  marca a linha e **gera um LINK MÁGICO** de acesso (só admin: `getCurrentUser().papel`),
  com botões "Copiar link" e "Copiar mensagem" (a mensagem de onboarding pronta). O helper
  compartilhado é **`lib/expedamigo/link-acesso.ts`** (`criarLinkAcesso` grava em
  `acesso_links` → link curto `/a/<codigo>`, fallback token; `baseUrlPortal` =
  `NEXT_PUBLIC_SITE_URL` ou headers), reaproveitado pelo onboarding do n8n. Actions:
  `liberarExpedamigo`/`gerarLinkAcessoExpedamigo` (link sem invalidar),
  `resetarAcessoExpedamigo`/`resetarAcessoCpf` (**reset invalida a senha atual na hora** —
  zera hash+provisória — e gera novo link), `liberarExpedamigoTodos` (link mágico por
  pessoa, no editor do portal), e as versões por CPF no perfil global (`SenhaExpedamigoPessoa`).
  A 1ª liberação é o **onboarding** da pessoa; depois disso, novas expedições dela entram
  **auto-liberadas** (`jaOnboarded` em `materializarInscricao`). O portal filtra por
  `liberado_expedamigo` (mostra as liberadas, inclusive antigas; não-canceladas).
- **Líder/Master também vê os PRÓPRIOS ingressos/vouchers:** quando o viajante é
  passageiro de uma expedição, o portal usa a **linha dele** (`minhaRowPorExp`), então
  ingressos (Machu Picchu/trem), vouchers, rooming e localizador aparecem — inclusive
  pra quem é Líder ou Master. Antes o caminho de admin/master forçava `row: null` e
  esses dados sumiam. O master continua vendo TODAS as futuras (com a linha dele quando
  é passageiro) + as próprias viagens **liberadas** (passado/futuro).
- **Card recolhível:** cada viagem abre **recolhida** (igual à Área do Líder);
  clica no hero pra expandir. Dentro: **Roteiro dia a dia (previsto)** — cada dia
  também é recolhível, com fotos; **Vouchers** (item único que agrupa Voos de grupo +
  "seu localizador" + Passeios/ingressos + Hospedagem/rooming; cada voo e passeio pode
  ter 1 voucher anexado → botão "Baixar voucher"); **Informações do destino**;
  **Avisos e boas práticas** (com tipo/cor); **Links úteis**.
  Seções sem conteúdo ficam ocultas. NÃO expõe documentos do próprio passageiro,
  EXCETO os que fazem sentido pra viagem: ingressos Machu Picchu/trem (Peru) e o
  **Seguro viagem** (categoria "Seguros", `seguroArqs` — pra TODAS as expedições;
  seção "Seguro viagem" no bloco Vouchers, filtrada por `passageiro_id === row.id`) e
  o **Cartão de embarque** (categoria "Cartão de embarque", `cartaoArqs` → campo
  `cartoes_embarque` — o operacional faz o check-in e anexa no Drive do passageiro;
  aparece no bloco Voos do portal e no PDF; migration **0051** amplia o enum
  `categoria_arquivo`). Passeios não têm mais "incluso/opcional" (tudo que se cadastra é incluído).
  E os **Vouchers do próprio passageiro** (categoria "Vouchers" com `passageiro_id`,
  `vvoucherArqs` → campo `vouchers_voo`, bloco Voos do portal + PDF): **TUDO que o
  operacional joga na pasta Vouchers do passageiro aparece pra ele**. O **nome exibido é
  EDITÁVEL** — vem do campo `arquivos.descricao` (vazio → cai no nome do arquivo). Edição
  no painel de documentos (`components/arquivos/Drive.tsx`, botão lápis só nos Vouchers,
  mostra "No portal: …") via **`PATCH /api/arquivos/[id]`** (`{descricao}`), que é
  **restrito à categoria "Vouchers"** — `descricao` nas outras categorias é marcador
  funcional (prontidão "<tipo> — prontidão", `MARCADOR_DOC_LIDER`) e não pode ser
  sobrescrito ali.
- **Baixar PDF da viagem:** botão por viagem (`app/amigo/ViagemPDF.tsx`, **`@react-pdf/renderer`**)
  gerado **no cliente** sob demanda (import() dinâmico → fora do bundle principal). Reaproveita
  os dados já carregados (sem rota/re-login). Capa + roteiro (com fotos embutidas, JPG/PNG via
  data URL; falhas são puladas) + vouchers + info + avisos. Voucher (arquivo) vira nota
  "disponível no portal" (não dá pra embutir PDF em PDF).
- **Conteúdo é autorado no operacional:** aba **"ExpedAmigo"** no detalhe da
  expedição (`/expedicoes/[id]/portal`, `PortalEditor.tsx`). Editor genérico
  (allowlist de tabelas) com CRUD por seção; ordem por campo numérico.
  Actions em `app/(app)/expedicoes/[id]/portal/actions.ts`
  (`criar/atualizar/excluirItemPortal` + `adicionar/excluirFotoRoteiro`).
- **Tabelas (migrations 0021 + 0022):**
  - `roteiro_dias` (day-by-day), `expedicao_voos` (voos de grupo),
    `expedicao_passeios` (passeios/ingressos), `expedicao_info` (blocos de info do destino),
    `expedicao_avisos` (avisos/boas práticas/dicas — coluna `tipo`).
  - `roteiro_dia_fotos`: fotos por dia. O **blob reaproveita a tabela `arquivos`**
    (upload via `/api/arquivos/upload`, categoria "Outros"); a linha guarda
    `arquivo_id` + `legenda` + `ordem`. No portal público as imagens usam
    **signed URLs** (1h) geradas por service role; no operacional/mock usam
    `/api/arquivos/[id]/download?inline=1`.
  - **Voucher por item (migration 0024):** `expedicao_voos.arquivo_id` e
    `expedicao_passeios.arquivo_id` (1 arquivo, categoria "Vouchers"). Anexo/remoção no
    editor via `atualizarItemPortal({arquivo_id})` + upload/DELETE de `/api/arquivos`.
    No portal vira "Baixar voucher" (signed URL). ⚠️ **Voucher de voo de GRUPO NÃO aparece
    no portal/PDF** (o documento tem valores juntos do grupo): em `app/amigo/actions.ts`,
    `voos_grupo[].voucher_url` só é exposto pra voo **individual** (`passageiro_id`
    preenchido); voo de grupo (`passageiro_id = null`) vai como `null`. O voucher continua
    anexável no editor (uso interno) — só não é exibido ao viajante. A **hospedagem** tem um voucher
    ÚNICO por expedição (`expedicoes.hospedagem_voucher_arquivo_id`, migration 0030 —
    todos no mesmo hotel), anexado no painel "Voucher da hospedagem" do editor do
    ExpedAmigo (`definirVoucherHospedagem`) e exibido na seção Hospedagem do portal.
- Fetchers em `lib/data/expedicoes.ts`: `listRoteiro`, `listVoosExpedicao`,
  `listPasseios`, `listInfoDestino`, `listAvisos`, `listRoteiroFotos`,
  `listPasseiosOpcionais`.
- **Passeios opcionais nos dias livres (migration 0044):** cada dia do roteiro pode
  oferecer até **3 passeios adicionais** (foto + descritivo + link do WhatsApp). Duas
  tabelas: `passeios_opcionais` (`roteiro_dia_id`, `titulo`, `descricao`,
  `foto_arquivo_id`, `whatsapp_url`, `ordem`) e `passeio_opcional_compras`
  (`passageiro_id`, `passeio_opcional_id` — **presença = comprou**, unique). A **compra
  é MANUAL**: o operacional marca no perfil do passageiro (drawer), seção "Passeios
  opcionais" (`PasseiosOpcionaisCompra.tsx`, auto-carrega via
  `listPasseiosOpcionaisDoPax`; toggle = `marcarCompraPasseioOpcional`, ambos em
  `passeios-opcionais-actions.ts`). **Autoria:** no editor do ExpedAmigo, dentro de cada
  dia do roteiro (`PortalEditor.tsx` → `PasseiosOpcionaisDia`/`PasseioOpcionalCard`),
  reaproveitando o CRUD genérico (`passeios_opcionais` entrou na allowlist `TABELAS`;
  excluir usa `excluirPasseioOpcional`, que limpa a foto). **Quando o passageiro contrata,
  o DIA INTEIRO vira o passeio** — tanto no portal (`app/amigo/page.tsx` → `DiaRoteiro`)
  quanto no **PDF** (`ViagemPDF.tsx`, roteiro resumido + dia a dia): foto, título e
  descrição do passeio substituem os do dia; some o programa original + refeições/
  hospedagem/fotos do dia; selo "Você adquiriu". **Quem NÃO contratou:** no portal vê a
  oferta com botão "Contratar agora" (`whatsapp_url`); no **PDF não aparece nada** (fica
  idêntico ao de hoje — nenhuma oferta é impressa). Campo `passeios_opcionais` (com
  `comprou` por pax) em cada `AmigoRoteiroDia`; fetcher `listPasseiosOpcionais`.
  - **Dois tipos (coluna `passeios_opcionais.tipo`, migration 0049; default `'opcional'`):**
    a ÚNICA diferença é substituir ou não o dia. `'opcional'` = ao adquirir, **substitui
    o dia inteiro**. `'adicional'` = **NÃO substitui o dia** — aparece como nota "Você
    adquiriu: {título}" (portal e PDF). **Os dois** são oferecidos a quem não comprou
    **com WhatsApp** ("Contratar agora"). No portal (`DiaRoteiro`) e no PDF (`ViagemPDF`),
    `principal` (o que assume o dia) = 1º contratado com `tipo !== 'adicional'`; `adicional`
    contratado entra na lista de "adquiridos" (sem assumir o dia); `ofertas` = todos os
    não-comprados (ambos os tipos). Seletor de tipo no `PasseioOpcionalCard` do editor
    (WhatsApp sempre visível). ⚠️ Rodar a migration 0049 no Supabase.
- **Extensões da expedição (migration 0052):** subgrupo de passageiros que fica dias a
  mais (destino/hotel/voos próprios). Uma expedição pode ter **VÁRIAS** extensões
  independentes. Mesmo padrão dos passeios opcionais (catálogo + junção presença=contratou):
  - **Tabelas:** `extensoes` (`nome`, `descricao`, `ordem` por expedição) + junção
    `passageiro_extensao` (`passageiro_id` × `extensao_id`, unique — presença = contratou).
    E duas colunas nuláveis de vínculo: **`roteiro_dias.extensao_id`** e
    **`expedicao_voos.extensao_id`** (`on delete set null`) — `null` = grupo principal
    (todos veem); preenchido = só quem contratou aquela extensão vê. A **hospedagem** da
    extensão sai do campo `hospedagem`/fotos dos dias marcados. Fetcher `listExtensoes`.
  - **3º estado — "só quem NÃO fez extensão" (migration 0053):** colunas
    `roteiro_dias.apenas_sem_extensao` / `expedicao_voos.apenas_sem_extensao` (bool). Quem
    estende tem um FINAL diferente, então o **último dia / voo de volta do grupo base**
    é marcado assim e **some pra quem contratou qualquer extensão**. No portal:
    `veSegmento(extId, apenasSemExt)` = extId≠null→só quem contratou; senão apenasSemExt→só
    quem tem `minhasExtensoes.size===0`; senão todos. No editor o seletor "Faz parte de"
    ganha a opção (sentinela `"__base__"` no select, traduzida pra `apenas_sem_extensao`).
  - **Autoria (aba ExpedAmigo):** seção **"Extensões da viagem"** (CRUD genérico —
    `extensoes` entrou na allowlist `TABELAS` + `MOCKS`). Cada **dia** do roteiro e cada
    **voo** ganham um seletor **"Faz parte de: Grupo principal ▸ / Extensão X"** (só
    aparece se houver extensões; `Campo.opcoesPares` valor→rótulo, `"" → null`). Badge
    roxo (`Route`) no dia/voo amarrado.
  - **Quem contratou:** marcado no **perfil do passageiro** (drawer), seção
    `ExtensoesCompra.tsx` (auto-carrega via `listExtensoesDoPax`; toggle =
    `marcarExtensao`, ambos em `passageiros/extensoes-actions.ts`) — espelha
    `PasseiosOpcionaisCompra`.
  - **Portal + PDF:** `entrarExpedAmigo` calcula `minhasExtensoes` (set do `row`) e
    filtra roteiro/voos por `veSegmento(extensao_id)` (nulo passa sempre). Campo
    `extensoes_contratadas` (`AmigoExtensao[]`) vira **selo no topo** da viagem
    (`app/amigo/page.tsx`) e uma seção "Sua extensão" na capa do PDF (`ViagemPDF.tsx`).
    Admin (row null) não contrata nada → só vê o grupo principal.
  - **Voucher de hospedagem por extensão + rooming por extensão (migration 0054):**
    coluna `extensoes.hospedagem_voucher_arquivo_id` (voucher PRÓPRIO da extensão — o da
    expedição é 1 só, do hotel base) — anexado na seção "Extensões" do editor (`extra` da
    `Secao` reusa `VoucherAnexo` com `campo="hospedagem_voucher_arquivo_id"`), e no portal
    quem contratou vê "Hospedagem — {extensão}" **além** do voucher base (campo
    `hospedagem_voucher_url` em `AmigoExtensao`). E coluna **`quartos.extensao_id`**: um
    hotel/trecho do rooming pode ser "de uma extensão" — aí **só quem contratou entra na
    alocação** (`paxRelevantesDoTrecho`/`semQuartoNoTrecho` no `RoomingBoard` filtram o
    pool e o contador; `trechoKey` inclui `extensao_id` no board E em `actions.ts`
    alocação/numeração). Seletor "Faz parte de" nos drawers Novo quarto / Quartos
    automáticos (prefill carrega a extensão do hotel); badge roxo (`Route`) no header e no
    título do export. `listContratacoesExtensao` alimenta o board via `rooming/page.tsx`.
- **Voo por subgrupo G1/G2 (migration 0055):** coluna `expedicao_voos.grupo_id`
  (FK `grupos_expedicao`, on delete set null) — `null` = voo compartilhado (todos veem);
  preenchido = só quem é daquele grupo vê no portal. Caso Tailândia 2026: uma expedição
  junta 2 grupos que voam em voos diferentes. No editor (aba ExpedAmigo → Voos de grupo)
  um seletor **"Voo de qual grupo?"** (Todos / G1 / G2), só aparece se a expedição tem
  ≥2 `grupos_expedicao`; badge azul (`Users`) no voo. No portal `veGrupo(grupo_id)` filtra
  (`entrarExpedAmigo`): `null` ou `row.grupo_id === grupo_id` (admin/row null vê todos).
  `PortalEditor` recebe `grupos` da `portal/page.tsx` (`listGruposExpedicao`).
- **Voo INDIVIDUAL por passageiro (migration 0057):** coluna `expedicao_voos.passageiro_id`
  (FK `passageiros`, on delete cascade) — pra quem **emenda com outra viagem** ou voa
  diferente do grupo quando NÃO dá pra usar o subgrupo G1/G2 (que é divisão real, mexer
  no `grupo_id` quebraria rooming/roteiro). Regra no portal (`entrarExpedAmigo`, `veVoo`):
  se o passageiro tem **algum** voo próprio nesta expedição, o portal mostra **SÓ os dele**
  e esconde os de grupo; quem não tem voo próprio vê os de grupo normal. Preenchido via
  script hoje (sem seletor no editor ainda). Ex.: Consuelo (Japão G1 emenda Tailândia via
  Bangkok) e as saídas individuais de Japão G1/G2 poderiam migrar pra cá no futuro.
- **Aéreo próprio — esconde voo de grupo (migration 0066):** coluna
  `passageiros.aereo_proprio bool` (default false) — pra quem **comprou a passagem por conta
  própria** (não com a agência). No portal (`entrarExpedAmigo`, `veVoo`), o ramo do voo de
  GRUPO (`passageiro_id = null`) só passa se `comprouAereoConosco = !row || !row.aereo_proprio`
  — ou seja, passageiro com `aereo_proprio = true` **não vê nenhum voo de grupo** (nem no
  PDF, que reusa o mesmo filtro); admin (`row` null) vê tudo. Voo **individual** atribuído a
  ele (`passageiro_id` preenchido) continua aparecendo. Toggle no operacional:
  `EditarPassageiroDrawer` (aba Passageiro, checkbox "Aéreo próprio"), salvo via
  `atualizarPassageiroLote` (campo de RESERVA — não propaga entre expedições).
- **Onboarding automático (link de 1º acesso via n8n):** cron diário do n8n chama
  **`POST /api/expedamigo/onboarding-diario`** (auth `x-webhook-secret` = `WEBHOOK_SECRET`;
  body opcional `{ dryRun?, expedicao_codigo? }`). Seleciona quem **comprou** (`status_reserva
  = "Confirmado"`) e ainda **não foi onboarded** (`liberado_expedamigo ≠ true`) nas
  expedições ativas (futuras, não canceladas), gera um **link de 1º acesso** por pessoa,
  marca `liberado_expedamigo = true` (idempotência — não reenvia; pulável com `dryRun`) e
  devolve `{ enviar:[{nome, telefone, cpf, expedicao_codigo, expedicao_nome, link,
  mensagem}], pendencias:[...sem telefone] }` pro n8n mandar por WhatsApp. **Link** =
  `lib/expedamigo/first-access-token.ts` (HMAC, TTL 30 dias, encoda `passageiro_id`) →
  página **`/amigo/acesso?t=…`** (`AcessoForm`): valida o token, cria a senha SEM pedir a
  atual (o token já autentica) e **pede o CPF se faltar** (grava na linha) — resolve quem
  comprou sem CPF. Actions: `carregarAcessoPorToken` / `definirSenhaPorTokenAcesso` em
  `app/amigo/actions.ts`. Template da msg em `lib/expedamigo/onboarding.ts`
  (`{nome}`/`{expedição}`/`{link}`). `middleware.ts` libera `/amigo` e `/api/expedamigo`.
  **Link CURTO (migration 0058):** o onboarding gera um código e grava em `acesso_links`
  (`codigo` único, `passageiro_id`, `expira_em` 30d) e manda `/a/<codigo>` (bem menor que a
  URL com token). A rota **`app/a/[codigo]/route.ts`** resolve o código → gera o token →
  redireciona pro `/amigo/acesso?t=…` (`middleware` libera `/a/`). No `dryRun` NÃO grava
  (cai no link longo por token); `criarLinkCurto` faz fallback pro link longo se o insert falhar.
  ⚠️ 1ª execução pega TODO o backlog de Confirmados-não-liberados — baseline antes de ligar.
- **Expedições PRIVADAS no ExpedAmigo:** o conjunto `EXPEDICOES_PRIVADAS_AMIGO`
  (por `codigo`, em `app/amigo/actions.ts`) lista expedições que **NÃO entram no broadcast
  de admin** (masters/admins não as veem em "todas as futuras"). Continuam visíveis só
  para quem é **passageiro liberado** (`liberado_expedamigo`). Uso: ações de marketing/
  fechadas. Ex.: `JAPCOR-2026-09` (influencers Japão & Coreia).
- **Acesso Master da Área do Líder está ATIVO** para Luis Antonio de Negreiros
  Caetano e Beatriz Rodrigues Galvão (CPFs no mapa `MASTERS` em
  `app/lider/actions.ts`) — eles enxergam TODAS as expedições e todos os documentos.
- **Log de acesso ao portal (migration 0043):** tabela `expedamigo_acessos` registra
  6 eventos — `login` (login explícito; auto-restore de sessão NÃO loga), `viagem_aberta`
  (abriu um card de viagem), `download_pdf` (baixou o PDF, gerado no cliente),
  `download_voucher` (baixou QUALQUER voucher/ingresso/seguro — `onDownload={logVoucher}`
  nos `VoucherLink`/`IngressoLink`; migration **0050** amplia o CHECK do `evento`),
  `primeiro_acesso` (criou a senha pelo LINK MÁGICO de 1º acesso —
  `definirSenhaPorTokenAcesso` loga server-side; migration **0059** amplia o CHECK) e
  `formulario_preenchido` (preencheu o formulário de inscrição **aberto pelo portal** —
  `enviarInscricao` loga quando o form veio com `via_portal=1`, setado pelo `InscricaoForm`
  quando há `token`; origem da pendência vira "Portal do Viajante"; migration **0068**
  amplia o CHECK). Um server action `registrarAcessoExpedamigo` é chamado no clique. Só CPF
  + evento + expedição + data/hora (SEM IP/dispositivo, por LGPD). O login é logado
  server-side no `entrarExpedAmigo`; os outros via `registrarAcessoExpedamigo` (best-effort,
  nunca quebra o portal). Visualização no operacional: **`/acessos-expedamigo`**
  ("Acessos ao Portal do Viajante" — título/Sidebar renomeados; `AcessosTabela`, busca +
  filtro por evento; resolve o nome pela linha de passageiro do CPF). Item na Sidebar.

## 🎞️ Retrospectiva do ano no ExpedAmigo (personalizada)

Retrospectiva em formato "stories" dentro do portal (`/amigo`), **100% personalizada**: cada
pessoa vê só as viagens que ELA fez no ano. Sem tabela nova — calculada no login a partir de
`passageiros` + `expedicoes` (que o `entrarExpedAmigo` já carrega).

- **Cálculo:** `lib/retrospectiva/calcular.ts` (`calcularRetrospectiva`, função pura + testes em
  `calcular.test.ts`). Entra viagem da pessoa (por CPF) com reserva ativa (não cancelada, não
  pendente), expedição não cancelada, **embarque no ano e retorno < hoje**. Devolve viagens
  (dias, tamanho da turma), países (`paisesDoDestino`), pessoas diferentes que viajaram com ela,
  cidades das turmas (top 5, só número), **top %** (com ≥ 10 viajantes no ano, sempre aparece, nesta ordem: por nº de
  viagens se ≤ 30% e ≥ 2 viagens; senão por dias viajados se ≤ 50%; senão "entre os X% que viveram
  {destino}" — o destino mais raro dela na base; `top_criterio`/`top_destino`), total histórico de viagens e as próximas expedições abertas (sem pacotes nem
  `EXPEDICOES_PRIVADAS_AMIGO`). `null` se a pessoa não viajou no ano → nada aparece.
- **Dados:** campo `retrospectiva` em `AmigoDados` (`app/amigo/actions.ts`), best-effort (erro
  no cálculo nunca quebra o login). Admin sem linha de passageiro → `null`.
- **UI:** `app/amigo/Retrospectiva.tsx` — `RetrospectivaCard` (topo da home), `RetrospectivaConvite`
  (pop-up só na 1ª visita, marcado no `localStorage` por ano+CPF) e `RetrospectivaPlayer` (tela
  cheia; toque/setas/hold pra pausar; botão "Compartilhar" em toda tela). Telas: avião → passaporte
  (um carimbo por viagem) → uma cena ilustrada por viagem → números/top % (a tela da turma / quantas
  pessoas viajaram junto foi REMOVIDA a pedido da agência — não mostrar contagem de pessoas) → próximo ano (lista "Quero" no `localStorage` +
  botão "Continuar"; telas interativas têm botão próprio p/ avançar no celular) → stories →
  indicação (WhatsApp). Trilha `public/assets/retro/trilha.mp3` (Mixkit) começa no toque que abre;
  botão de som; para ao fechar. Barra de topo respeita `safe-area-inset-top` (iPhone). Ordem e corte de telas
  aprovados pela agência na prévia de design.
- **Cenas ilustradas:** ilustrações em aquarela geradas por IA (Canva) em
  `public/assets/retro/cena-<cena>.jpg` (900×1200), escolhidas por `cenaDoDestino`: `china`,
  `japao`, `tailandia`, `peru`, `egito` (estilo baixo-relevo), `islandia`; demais destinos usam
  `cena-generica.jpg`. Animação só em CSS (`TelaDestino`): a mesma imagem entra primeiro em
  preto e branco como esboço (`.rt-esboco`, revelado da esquerda p/ direita) e depois a cor
  floresce do centro (`.rt-cor`). Destino novo = gerar a imagem e acrescentar a chave em
  `cenaDoDestino`. Textos de cada ponto alto em `textoDaViagem`.
- **Vídeo + Instagram (`app/amigo/retro-video.ts`):** ao abrir o player, o navegador GRAVA um
  vídeo 9:16 da retrospectiva (canvas 720×1280 + `MediaRecorder` + trilha via AudioContext;
  ~15 s: mundo/avião → uma cena por viagem → porcentagem → assinatura). Na barra de topo de
  TODAS as telas: **"Salvar vídeo"** (mostra "Vídeo X%" enquanto grava; no celular abre o menu
  do sistema com "Salvar vídeo", no computador baixa) e **"Compartilhar"** (leva ao Instagram:
  menu do celular já com o vídeo — o Instagram aparece como destino; sem esse menu, baixa e abre
  `instagram://story-camera`). Marca d'água **@setuforeuvouviagens** (`marcaDagua`/`INSTAGRAM_AGENCIA`) no estilo "@ de criador" (só texto branco meio transparente com sombra, sem pílula) em todo quadro do vídeo e no story PNG (rodapé, abaixo dos textos) e sobreposta em todas as telas do player (logo abaixo da barra de topo; nenhuma tela tem texto ali). Site nenhum consegue jogar o arquivo direto dentro do Instagram
  sem o menu do sistema. Sem `MediaRecorder` → cai na imagem do story.
- **"Quero" vira card no Bitrix (migration 0069):** na tela "Monte seu próximo ano", marcar um destino chama
  `registrarInteresseExpedicao(cpf, senha, expedicaoId)` (`app/amigo/actions.ts`; reverifica a senha do portal),
  grava em `interesses_expedicao` (unique cpf+expedição → 1 card por pessoa+expedição; `enviado_bitrix`) e manda
  `{evento:"interesse_expedicao", nome_completo, cpf, email, telefone, bitrix_contact_id, destino, expedicao_codigo,
  expedicao_nome, data_embarque, titulo}` (`enviarInteresseParaBitrix` em `lib/bitrix/outbound.ts`). **Caminho principal:
  Bitrix DIRETO** (`lib/bitrix/direto.ts`, env **`BITRIX_WEBHOOK_URL`** = o MESMO webhook REST das LPs de tráfego):
  acha o funil cujo nome tem "Relacionamento" (`crm.category.list`) e a etapa "Aguardando Resposta"
  (`crm.status.list`; overrides `BITRIX_CATEGORIA_INTERESSE`/`BITRIX_ETAPA_INTERESSE`), reaproveita o contato
  (`bitrix_contact_id` → telefone → e-mail; senão cria). **UM card por pessoa** (`ORIGIN_ID =
  portal-interesse:<cpf>`, card aberto no funil): o 1º "Quero" faz `crm.deal.add`; os seguintes fazem `crm.deal.update`
  com título "Interesse {destinos} · {nome}" e comentários com TODOS os interesses (lidos de `interesses_expedicao`).
  Uma automação do Bitrix renomeia o card ao nascer ("ID #…"): o sistema espera e reaplica o título. No portal os
  envios vão em fila (`filaQuero`) pra toques seguidos não abrirem 2 cards. Alternativo: webhook n8n `N8N_BITRIX_INTERESSE_URL`.
  Sem nenhuma env, só grava (e tenta de novo no próximo toque). Desmarcar não apaga o card.
- **Story:** imagem 1080×1920 gerada no navegador (canvas) **ao abrir o player** e enviada pelo menu
  de compartilhar do celular (`navigator.share` com arquivo, chamado direto no toque — esperar a
  geração antes faz o celular bloquear o menu); sem suporte, baixa o PNG e explica como postar.

## 🤖 Extrair dados p/ Claude (double check do Relacionamento)

Botão **"Extrair p/ Claude"** no header da expedição/pacote (`ExpedicaoHeader`), no drawer do
passageiro (`EditarPassageiroDrawer`) e na página do passageiro (`[paxId]/page.tsx`).
Componente `components/extrair/ExtrairDadosClaude.tsx` → server action
`app/(app)/expedicoes/[id]/extrair-actions.ts` (só leitura, qualquer perfil logado) →
`lib/extrair/dossie.ts` (`montarDossieClaude(expId, paxId?)`). Gera um **dossiê Markdown**
com instruções do double check pra Claude + alertas automáticos (dia sem data/fora do período,
buraco no roteiro, noite sem hotel, voo/passeio/hospedagem sem voucher, passaporte sem anexo ou
< 6 meses, pax sem quarto, prontidão ≠ Apto) + roteiro, voos, passeios, hospedagem/rooming,
extensões, info, roteiro do líder, e por passageiro (quartos, opcionais, prontidão, documentos).
Modo passageiro filtra roteiro/voos com a MESMA regra do portal (`veSegmento`/`veVoo`).
Saídas: copiar texto, baixar `.md`, ou **ZIP montado no navegador** (`fflate`; baixa cada
arquivo via `/api/arquivos/[id]/download` — não passa pela função da Vercel, teto 4,5 MB) com
`00-LEIA-PRIMEIRO-dossie.md` + arquivos em pastas; checkbox exclui documentos pessoais.

## 🧭 Roteiro do Líder (resumo diário operacional)

Resumo dia a dia **para os líderes** (separado do roteiro do passageiro). Nasceu do
caso Japão & China, que roda **dois grupos irmãos (G1/G2)** — duas linhas de
`expedicoes` — com 6 líderes que **trocam de grupo** em dias específicos.

- **Tabela `roteiro_lider_dias`** (migration `0029_roteiro_lider.sql`): por dia →
  `dia`, `data`, `fase` (região), `local`, `programacao`, `lideres_ativos` (nomes
  separados por " · "), `pax` (texto — aceita "18 → 25"), `observacoes` e alerta
  (`alerta_nivel` = Crítico/Atenção/Verificar, `alerta_texto`, `alerta_acao`,
  `alerta_responsavel`), `ordem`. Mesmo padrão de RLS/trigger das tabelas do portal.
- **Vouchers por dia (migration `0065`):** coluna `roteiro_lider_dias.arquivo_ids text[]`
  aponta pra arquivos já existentes (os **docs da Área do Líder** do MARCADOR_DOC_LIDER).
  `buscarDadosLider` resolve cada id → `LiderArquivo` e devolve `roteiro[].vouchers`; a
  Área do Líder (`DiaBrief`) mostra clicável dentro do dia na seção **"Você pode
  precisar"**. No editor (`RoteiroLiderEditor`), checkboxes dos docs do líder anexam/
  desanexam por dia; indicador 📎 na lista. Offline reaproveita os mesmos arquivos (já
  baixados como docs da expedição). Os horários (voos/ferries/pick-ups) ficam no próprio
  texto de `programacao` (linha com 🕐).
- **Vínculo de grupos irmãos:** `expedicoes.viagem_grupo` (rótulo compartilhado entre
  irmãs) + `expedicoes.grupo_rotulo` ("G1"/"G2"), ambos nuláveis (migration 0029).
  Não confundir com `grupos_expedicao` (subgrupos DENTRO de uma expedição).
- **Divisão por grupos é OPT-IN por expedição:** a coluna **"Grupo"** (e a separação
  G1/G2 na lista) só aparece quando a expedição **usa grupos** = tem `grupos_expedicao`
  **G1 E G2** (`usaGrupos` em `PassageirosTabela`). Onde não usa, um botão admin
  **"Adicionar divisão por grupos"** (`ativarDivisaoGrupos`) cria os dois grupos e ativa;
  **"Remover divisão"** (`removerDivisaoGrupos`) apaga os grupos + zera `grupo_id` de todos.
  Ex.: Egito Outubro só tem G1 → não usa grupos → sem coluna. **Rooming e Área do Líder
  seguem a MESMA regra:** `grupoDoPax` retorna `null` quando a expedição não tem G1+G2
  (no board via `usaGrupos`; na `lider/actions` via `expUsaGrupos`), então nada de grupo
  no board/export/roster do líder onde a divisão não está ativada.
- **Botão rápido G1/G2 (subgrupos numa expedição, admin):** coluna **"Grupo"** na aba
  Passageiros com um seletor (G1 / G2 / —) **só pra admin** (`isAdmin` na `page.tsx`).
  `definirGrupoRapido` (`passageiros/grupo-actions.ts`, service role + checa `papel==="admin"`)
  acha-ou-cria o `grupos_expedicao` de nome "G1"/"G2" e seta `passageiros.grupo_id`.
  O badge (`grupoLabel` em `PassageirosTabela`) prefere o `grupo_id` real; se não houver e
  for Egito, cai no legado `lib/dev-grupos-egito.ts`. Generaliza o G1/G2 (antes só hardcoded
  no Egito) pra qualquer expedição. **Sem migration** (tabela/coluna já existiam). O
  **RoomingBoard** também usa `grupo_id` (mesma lógica: `grupoDoPax` lê o nome "G1"/"G2" do
  grupo, fallback Egito) — recebe `grupos` da `page.tsx`; monta os quartos por grupo.
- **Egito migrado** (via script pontual): os 47 pax do Egito ganharam `grupo_id` real (G1/G2)
  a partir do mapa legado, então já não dependem mais do hardcode (1 sem match ficou sem grupo).
- **Editor no operacional:** aba **"Roteiro do Líder"** na expedição
  (`app/(app)/expedicoes/[id]/roteiro-lider/`, `RoteiroLiderEditor.tsx` + `actions.ts`
  com CRUD via service role, sem mock). Fetcher `listRoteiroLider` em
  `lib/data/expedicoes.ts`.
- **Área do Líder (`/lider`):** `buscarDadosLider` traz `roteiro` (dias desta
  expedição) + `grupos` (todos os irmãos via `viagem_grupo`). A UI (`RoteiroLider`/
  `DiaBrief` em `app/lider/page.tsx`) mostra um resumo **pessoal**: acha o primeiro
  nome de quem logou nos `lideres_ativos` de cada grupo e diz "Você fica com o G2",
  com quem, e onde estão os outros — destacando o dia de HOJE / A SEGUIR.
- **Importação inicial:** a partir de `Roteiro_Japao_China_G1_G2.xlsx` (34 dias
  G1+G2 + 7 alertas críticos), por script pontual não versionado.
- **Documentos da EXPEDIÇÃO na Área do Líder** (ex.: "Manual dos líderes"): arquivos
  em `arquivos` com `expedicao_id` preenchido, `passageiro_id = null`, categoria "Outros"
  e **`descricao === MARCADOR_DOC_LIDER`** (`"Documento do líder"`, em `lib/constants.ts`).
  O marcador é o que distingue esses docs das fotos/vouchers de nível-expedição (que
  também têm `passageiro_id = null`) — sem precisar de novo valor no enum
  `categoria_arquivo`. `buscarDadosLider` filtra por esse marcador em `arqsPorExp` e
  devolve em `LiderExpedicao.documentos`; a UI mostra a seção **"Documentos da expedição"**
  (`DocsExpedicao` em `app/lider/page.tsx`) no card aberto, e o offline os inclui
  (`coletarArquivosExpedicao`). Autorização reusa `linkAssinadoLider` (Líder da expedição
  dona do arquivo, ou Master). **Autoria (operacional):** painel **"Documentos da Área do
  Líder"** (`DocsLiderPanel`) na aba **Roteiro do Líder** (`.../roteiro-lider/`) — upload
  via `/api/arquivos/upload` (categoria "Outros" + `descricao` = marcador, sem
  `passageiro_id`) e remoção via `DELETE /api/arquivos/[id]`.

## 🔐 Papéis e permissões (perfil do usuário)

`usuarios.papel` (enum `papel_usuario`) define o que o usuário faz. Perfis em uso
(seletor "Mudar papel" em `/configuracoes`, `PAPEIS_ATRIBUIVEIS`): **admin**, **operação**
(`operacional`), **relacionamento**. Os antigos `comercial`/`financeiro`/`leitura`
continuam válidos no enum (compat), mas não são oferecidos no seletor.

- **Editores** (podem escrever): admin, operacional, comercial, financeiro.
- **Somente leitura**: `relacionamento` e `leitura`. `relacionamento` é a exceção — lê
  TUDO e ainda **aprova/recusa inscrições**; `leitura` é leitura pura.
- Helpers puros em **`lib/auth/permissoes.ts`**: `ehSomenteLeitura`, `podeEditar`,
  `podeDecidirInscricao`, `assertPodeEditar`/`assertPodeDecidirInscricao`. NÃO importar
  esse módulo em client component (ele puxa `getCurrentUser`); no cliente, cheque o papel
  inline (ex.: `AppShell` calcula `somenteLeitura` direto de `user.papel`).
- **Enforcement em 2 camadas:**
  1. **RLS (migration `0046`)**: função `is_readonly()` (fail-open) + políticas
     RESTRICTIVE de insert/update/delete bloqueando `relacionamento`/`leitura` em todas
     as tabelas de dados. Cobre as ações que escrevem com a **sessão** do usuário
     (`getServerClient()`) — a maioria (expedicoes/actions.ts, grupos, fornecedores,
     portal CRUD). SELECT continua liberado. Só vale em **produção** (dev bypass/mock
     ignora RLS, e o `MOCK_USER` é admin).
  2. **Guardas no app**: as ações que usam **service role** ignoram RLS, então checam
     `podeEditar`/`podeDecidirInscricao` na mão: inscrições (aprovar/recusar liberam
     `relacionamento`; restaurar/excluir só editores), roteiro-líder, fotos/vouchers do
     portal, compra de passeio opcional, câmbios, bitrix-sync, e as rotas
     `/api/arquivos/{upload,[id]}` (403 p/ read-only). `expedamigo-actions` já era admin-only.
- **UI**: `AppShell` mostra uma faixa "Modo leitura" p/ perfis read-only. Os botões de
  edição ainda aparecem (v1), mas o servidor rejeita a ação com "somente leitura".
- **Migrations**: `0045` adiciona o valor `relacionamento` ao enum (rodar ANTES da `0046`).
- **Mudar papel**: `alterarPapelUsuario` (admin, service role) — não deixa alterar o
  próprio papel (anti-lockout); UI em `MudarPapelSelect.tsx`.

## 📝 Inscrição pública: área de espera + materialização na aprovação

Ao se inscrever pelo `/inscricao`, o cliente é reconhecido **em qualquer expedição**
(não só na atual) pelo CPF — `acharLinhasPorCpf` + `agregarPerfil` (valor mais recente
não-nulo dos `CAMPOS_PESSOAIS_CARRY`). O **núcleo compartilhado** vive em
`lib/inscricao/core.ts` (não é `use server`): schema, helpers, `montarValores` e a
função `materializarInscricao`. `app/inscricao/actions.ts` tem só `identificar`/`enviar`/
`listExpedicoes`.

- **Aviso + link direto do PORTAL:** no `/amigo`, quem está **sem `perfil_viajante`**
  (não fez o formulário) vê um banner "Complete sua inscrição". O botão gera um **token
  assinado** (`lib/inscricao/token.ts`, HMAC + validade 30 min) via `gerarTokenInscricao`
  (reverifica a senha do portal) e abre **`/inscricao?t=...`**. A `InscricaoPage` lê o `t`,
  e `identificarPorToken` carrega os dados **JÁ pré-preenchidos pulando o portão de
  nascimento** (a senha do portal já autenticou — auth mais forte). Sinal de "não fez a
  inscrição" no portal = `inscricao_incompleta` (`AmigoExpedicao`, perfil_viajante vazio).
- **Reconhecimento + edição (P):** `identificarInscricao` devolve os **valores**
  guardados (`montarValores`), não só rótulos — o form **pré-preenche** e a pessoa
  **edita**. Portão de privacidade = CPF + nascimento (nascimento divergente → `conflito`,
  não revela nada). **Todos os campos são obrigatórios** (validação por etapa no client +
  `essenciaisFaltando` no servidor pra inscrição nova).
- **Área de espera (migration 0037):** a RESERVA na expedição só materializa na
  aprovação. O envio guarda a inscrição em `inscricoes_pendentes` (jsonb `dados` +
  `passaporte_arquivo_id`; unique `(expedicao_id, cpf)` → reenvio substitui). O anexo
  do passaporte é subido na hora com `passageiro_id = null` (linkado só na aprovação).
- **Perfil salvo no GLOBAL já no envio (cinto de segurança):** pra o dado NÃO se perder
  antes/independente da aprovação, `enviarInscricao` chama `salvarPerfilGlobalInscricao`
  (`lib/inscricao/core.ts`, best-effort). Pessoa que já existe → preenche só o que está
  **vazio** nas linhas dela (não sobrescreve edição do operacional; saúde mescla). Pessoa
  nova → cria uma linha **AVULSA** (`expedicao_id null`, `pendente_aprovacao=true`, status
  Lead). Na aprovação, `materializarInscricao` **reaproveita a avulsa** (converte em
  reserva da expedição, setando `expedicao_id`) em vez de criar linha nova — sem duplicar.
- **Materialização na APROVAÇÃO:** `aprovarInscricao` (fila `/inscricoes`) lê a pendência
  e chama `materializarInscricao` → cria/atualiza a linha do passageiro (**sobrescreve**
  com os dados revisados), promove Lead→Pré-reserva, **propaga** os dados pessoais para as
  outras expedições da pessoa (`CAMPOS_PROPAGAR` — saúde e anexo ficam por linha), linka o
  anexo, gera requisitos e dispara o outbound Bitrix. Depois apaga a pendência.
- **Recusar NÃO apaga (migration 0041):** `inscricoes_pendentes.status` (`pendente` |
  `recusada`) + `recusada_em`. `recusarInscricao(id, motivo, recusaArquivoId?)` marca
  `status='recusada'` (mantém tudo, inclusive anexos) e registra **motivo** (obrigatório)
  + **anexo técnico opcional** (`motivo_recusa`, `recusa_arquivo_id` — migration 0042; o
  anexo é subido pelo cliente via `/api/arquivos/upload`, categoria "Outros"). Um **pop-up**
  (`Dialog` em `InscricoesPendentes.tsx`) coleta motivo + arquivo antes de confirmar. A
  inscrição fica numa seção **"Recusadas"** da fila (mostra motivo + link do anexo), de onde
  dá pra `restaurarInscricao` (volta a `pendente`) ou `excluirInscricaoDefinitivo` (aí sim
  apaga a linha + anexos de staging: passaporte, foto, **anexo do motivo** e certificado de
  febre amarela).
  Reenvio pelo form revive como `pendente` (o `registro` do `enviarInscricao` seta
  `status:'pendente'`). `listInscricoesPendentes`/`listInscricoesRecusadas` filtram por
  status; `contarInscricoesPendentes` (badge) só conta `pendente`.
- A fila `/inscricoes` lê `inscricoes_pendentes` (mapeia o jsonb → `InscricaoPendente`,
  com `situacao`/`recusada_em`). Badge = `contarInscricoesPendentes`.
- **Log de decisões (migration 0047):** tabela `inscricoes_decisoes` registra QUEM
  aprovou/recusou/restaurou/excluiu cada inscrição (ação, quem decidiu, data/hora,
  motivo na recusa). Escrito best-effort pelas 4 ações (`app/(app)/inscricoes/decisoes.ts`:
  `registrarDecisaoInscricao`; nunca quebra a decisão). Visualização **só admin**:
  seção recolhível `DecisoesLog` no rodapé de `/inscricoes` (a página gate por
  `getCurrentUser().papel === "admin"`; `listDecisoesInscricao` resolve o nome da
  expedição). Código degrada sem a tabela (log no-op / lista vazia).
- **Envio da inscrição comprime imagens no navegador** (`lib/comprimir-imagem.ts`):
  passaporte/foto/certificado são reduzidos (máx 2000px, JPEG) ANTES do upload, pra não
  estourar o `bodySizeLimit` da server action (32mb) — o que aparecia como "Falha de
  rede". Guarda de tamanho no `InscricaoForm` avisa claro se ainda passar do limite.
- **Perfil & conexões (migration 0038):** o form ganhou 2 etapas — "Perfil & conexões"
  (profissão, "como se descreve em grupo", "o que te anima", significado, @Instagram,
  camiseta, música, foto opcional) e "Próximos passos" (texto + checkbox obrigatório
  `confirmou_veracidade`). Guardados no jsonb `passageiros.perfil_viajante` +
  `passageiros.foto_arquivo_id`. **A INSCRIÇÃO É POR EXPEDIÇÃO:** a pessoa preenche o
  formulário uma vez PARA CADA expedição (tem perguntas que mudam — "o que te anima",
  "significado da viagem", conexão/acompanhante). Então o **`perfil_viajante` NÃO propaga**
  entre expedições (saiu do `CAMPOS_PESSOAIS`; fica por-reserva, como `acompanhante_*`) — é
  o que faz o `inscricao_incompleta` (perfil_viajante vazio) alarmar corretamente em cada
  expedição. Só a **`foto_arquivo_id`** (e os demais dados pessoais universais) propaga entre
  as linhas da pessoa. No envio, `salvarPerfilGlobalInscricao` grava o perfil SÓ na linha da
  expedição sendo inscrita (não vaza p/ as outras); os campos "carry" (profissão, instagram,
  camiseta, música, "como se descreve") só **pré-preenchem** o form (via `agregarPerfil`),
  sem propagar o registro. A foto é subida no staging como o
  passaporte (`inscricoes_pendentes.foto_arquivo_id`, linkada na aprovação). Selects com
  opções fixas no `InscricaoForm`. Fila mostra tudo no grupo "Perfil & conexões".
  - **Pré-preenchimento seletivo (só no form, via `agregarPerfil`/`montarValores`):**
    ao reconhecer a pessoa numa nova inscrição, **profissão**, **"como se descreve em
    grupo"**, **@Instagram**, **camiseta** e **música** (`CAMPOS_PERFIL_CARRY`) vêm
    pré-preenchidos do histórico; **"o que te anima"**, **"significado especial"** e a
    **Conexão/acompanhante** voltam SEMPRE em branco (respondidos a cada expedição). Isso
    é só UX de pré-preencher no FORM; o `perfil_viajante` GRAVADO fica **por expedição**
    (não propaga) — só a `foto_arquivo_id` e os dados pessoais universais propagam.

## 🧪 Como rodar

```bash
npm install
cp .env.local.example .env.local   # se ainda não tiver
# (deixe NEXT_PUBLIC_DEV_AUTH_BYPASS=true se Supabase nao estiver configurado)
npm run dev
```

Abrir http://localhost:3000 → redireciona pra `/expedicoes` (login pulado em dev).

## 💸 Pagamento: só fornecedor (passageiro removido)

O sistema controla **apenas o pagamento de fornecedores** — a aba **Pagamentos**
dentro da expedição (`custos ──< pagamentos`, ligados a `fornecedores`). O
controle de **pagamento de passageiro foi removido** (funcional):

- Sem seção "Financeiro" no perfil global; `PessoaAgregada` não soma contratado/pago.
- Sem requisito **"Pagamento"** na prontidão: removido de `BASE_INTERNACIONAL`
  (`requisitos-destino.ts`), de `REQUISITOS_DE_COLUNA`/`checarFinanceiro`
  (`prontidao/regras.ts`) e das regras de aviso (`alertas/regras.ts`). Saldo em
  aberto **não bloqueia mais embarque**.
- As colunas `valor_contratado_brl`/`valor_pago_brl`/`saldo_brl`/`status_financeiro`
  continuam no schema/tipos como **dormentes** (não exibidas/usadas). A seed
  `0011` ainda traz a linha `Pagamento` em `requisitos_destino`, mas o builder
  (`construirRequisitosPadrao`) usa o template TS, então nada instancia "Pagamento".
- **Dashboard é a tela inicial** (`/dashboard`, `app/(app)/dashboard/page.tsx`): resumo
  geral clicável (números-chave, próximas expedições, prontidão/alertas, prazos, momentos
  especiais). Home (`app/page.tsx`) e pós-login redirecionam pra `/dashboard`; sidebar tem
  "Início". Reaproveita `listExpedicoesComAgregados`/`getResumoProntidao`/`getResumoProcessos`.

## ⚠️ Convenções obrigatórias

1. **Server Components por padrão.** Adicione `"use client"` só quando precisar de hook/event.
2. **Server Actions** para mutations. Não use `fetch` pra rota interna.
3. **Zod em todo input externo** (forms, webhooks).
4. **pt-BR em tudo** (textos, comentários quando necessários, datas via `date-fns/locale/ptBR`).
5. **Não criar arquivos de doc/decisão fora de `/docs`** sem motivo.
6. **Edição inline > drawer > modal**. Evite modais.
7. **Ao adicionar tabela nova ao schema:** atualize `0001_initial_schema.sql`, `types/database.ts`, e este CLAUDE.md.
