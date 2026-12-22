# Lava Jato do Chumbinho: app de agendamento (projeto para aprender)

Um exemplo pequeno e completo de ponta a ponta:

- **Backend:** Python + FastAPI + SQLAlchemy
- **Banco:** PostgreSQL
- **App de celular (iOS e Android):** TypeScript + React Native (Expo + Expo Router)
- **Site:** TypeScript + React (Vite)

## O app de celular (`mobile/`)

- **Abertura animada** (estilo Netflix): tela preta, o logo surge, um brilho passa por cima e o logo
  "voa" para a câmera. Tocar na tela pula. Depois vai para o login, ou direto para o Início se já estiver logado.
- **Entrar / Criar conta:** telefone + senha. O login fica guardado no cofre do celular (SecureStore).
- **Início:** logo, saudação, o seu próximo horário e os serviços. Tocar num serviço já abre o agendamento.
- **Agendar (uma tela só):** serviço → fita de dias (vagas por dia; lotado e fechado ficam apagados)
  → horários de manhã e de tarde → botão fixo "Confirmar às 10:00". Nome e placa vêm da conta.
- **Meus horários:** próximos agendamentos da conta, com botão de cancelar.
- **Perfil:** muda nome e placa (salvos no servidor) e sai da conta.

**Tudo é dinâmico:** o app não tem nenhuma informação da loja escrita nele. Nome, slogan, horário de
funcionamento, formas de pagamento, serviços, preços, descrições e ícones vêm da API.
Para mudar: dados da loja em `backend/app/config.py`; serviços direto na tabela `servicos` do banco
(coluna `ativo = false` esconde um serviço sem apagar o histórico).

**Cores** (tiradas do logo, em `mobile/src/tema.ts`): preto `#000000` (fundo), azul `#0c84e4`
(faixas do logo; nos botões `#0b74c8` para o texto branco ficar legível), ciano `#18c3fa` (brilho da água:
item escolhido e links), azul-gelo `#99d1e6`, azul profundo `#055482` e prata `#c5cdd3` (letreiro).

## Estrutura

```
lava-jato/
├── docker-compose.yml      # sobe o PostgreSQL
├── backend/
│   ├── app/
│   │   ├── config.py       # dados da loja + regras (horário, capacidade) + serviços iniciais
│   │   ├── db.py           # conexão com o PostgreSQL
│   │   ├── models.py       # tabelas: servicos, clientes, sessoes, agendamentos
│   │   ├── schemas.py      # o que a API recebe e devolve (validação de telefone e placa)
│   │   ├── auth.py         # senha com hash (scrypt) e token de login
│   │   ├── preparar_banco.py # cria tabelas/colunas novas sem perder dados
│   │   ├── horarios.py     # A REGRA PRINCIPAL: quais horários estão livres
│   │   └── main.py         # as rotas da API
│   └── tests/test_api.py   # testes automáticos
├── mobile/                 # app React Native (Expo)
│   └── src/
│       ├── app/            # cada arquivo é uma tela (Expo Router)
│       │   ├── _layout.tsx         # pilha de telas + quem pode ver o quê (Stack.Protected)
│       │   ├── index.tsx           # abertura animada com o logo
│       │   ├── entrar.tsx          # login
│       │   ├── cadastro.tsx        # criar conta
│       │   ├── agendar.tsx         # A TELA PRINCIPAL: serviço, dia, horário e confirmação
│       │   └── (abas)/             # abas de baixo: inicio, agendamentos, perfil
│       ├── api.ts          # funções que chamam a API (manda o token; descobre o IP do computador)
│       ├── sessao.tsx      # login: entrar, cadastrar, sair (token no SecureStore)
│       ├── loja.ts         # nome, slogan e horário da loja vindos da API
│       ├── componentes.tsx # logo, botão, campo, cartão de agendamento…
│       ├── formatar.ts     # datas, dinheiro, máscara de telefone, validação de placa
│       └── tema.ts         # cores
└── frontend/               # versão site (Vite)
    └── src/
        ├── api.ts          # funções que chamam a API
        ├── App.tsx         # a tela inteira (3 passos)
        └── index.css       # estilo
```

### Como os pedaços conversam

1. O navegador abre o React em `http://localhost:5173`.
2. O React chama `/api/...`; o Vite repassa para o Python em `http://localhost:8000`.
3. O FastAPI consulta o PostgreSQL pelo SQLAlchemy e devolve JSON.

### As rotas

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/loja` | nome, slogan, horário de funcionamento, pagamento |
| GET | `/api/servicos` | serviços, preços, descrição e ícone |
| GET | `/api/horarios?servico_id=1&dia=2027-01-04` | horários livres no dia |
| GET | `/api/disponibilidade?servico_id=1&inicio=2027-01-04&dias=14` | vagas por dia (e se a loja abre) |
| POST | `/api/agendamentos` | agenda. Logado: só serviço e horário. Sem login (site): também nome, telefone e placa |
| POST | `/api/auth/cadastro` | cria a conta e já entra (devolve um token) |
| POST | `/api/auth/login` | entra com telefone e senha |
| POST | `/api/auth/sair` | sai (apaga o token) |
| GET / PUT | `/api/me` | dados da conta / muda nome e placa |
| GET | `/api/me/agendamentos` | próximos agendamentos da conta |
| DELETE | `/api/me/agendamentos/{id}` | cancela (só o dono) |

As rotas `/api/me` precisam do cabeçalho `Authorization: Bearer <token>`.
A senha nunca é guardada: só um hash (scrypt com sal). Telefone é salvo só com números.

Com a API rodando, abra **http://localhost:8000/docs** para testar as rotas pelo navegador.

### Como o horário livre é calculado (`horarios.py`)

O dia é dividido de 30 em 30 minutos, dentro do horário daquele dia (`HORARIO_POR_DIA` em `config.py`):
sexta das 18h30 às 22h, sábado das 7h às 16h e domingo das 10h às 15h. Os outros dias são fechados.
Para cada horário, o código conta quantos carros já estariam sendo lavados durante o serviço escolhido.
Se for menos que `CAPACIDADE` (1 = um cliente por horário), o horário aparece. Um serviço de 60 min
às 10:00 também "ocupa" 10:30, então não aparece se 10:30 já estiver ocupado.
Se dois clientes tentam o mesmo horário no mesmo segundo, uma trava no banco (`travar_agenda`) deixa
só o primeiro passar; o segundo recebe "Esse horário acabou de ser reservado por outro cliente". Mudou o horário no `config.py`? O app e o site
mudam sozinhos (a agenda e o texto de funcionamento vêm da API).

**Dias de trabalho extra e folgas:** o administrador abre "Meus horários" no site e usa "Marcar um dia":
escolhe a data e o horário (ou "Folga"). Esse dia passa a valer no lugar do horário normal da semana
(tabela `dias_especiais`, regra em `horarios.expediente`). Não dá para dar folga ou encurtar um dia que
já tem carro marcado fora do horário novo: altere ou cancele na Agenda antes.

### Visual do site ("pit stop")

Amarelo e laranja de corrida, com tema escuro e claro (botão de sol/lua no topo).
As cores ficam no começo de `frontend/src/index.css`; os pedaços (marca, carro neon, cartão de serviço,
placa, mapa) em `frontend/src/vitrine.tsx`. Quem abre o site sem conta cai direto na vitrine:
herói com o carro neon e o agendamento em 3 etapas (serviço → dia e horário → seus dados).
Movimentos: carro que se desenha e segue o mouse, linhas de velocidade, etapas que surgem, cartões
com luz seguindo o mouse e partes que aparecem ao rolar (`movimento.ts`). Quem marca "reduzir
movimento" no celular ou computador vê tudo parado.

O endereço de "Onde estamos" e do botão "Como chegar" fica em `ENDERECO` no `config.py`
(vazio = essa parte some). O selo "Aberto agora / Fechado" do topo vem de `HORARIO_POR_DIA` e dos dias marcados pelo administrador.

### Botão de WhatsApp

O número fica em `WHATSAPP` no `config.py` (só números, com 55 + DDD, ex.: `"5511987654321"`).
O app e o site mostram o botão em três lugares: tela de login (link pequeno), Início ("Dúvidas?")
e depois de agendar ("Avisar no WhatsApp", já com serviço, dia, hora, placa e código escritos).
Com `WHATSAPP = ""` o botão some.

### Agendar sem cadastro (site)

Na tela de login do site tem o botão **Agendar sem cadastro**: a pessoa escolhe serviço, dia e
horário e informa só nome, telefone e placa (o site lembra esses dados na próxima vez).
Se depois ela criar uma conta com o mesmo telefone, os agendamentos feitos sem cadastro aparecem
na conta. O administrador vê esses agendamentos na Agenda do Painel com a marca "sem conta".

### Forma de pagamento

Ao agendar (site e app), o cliente escolhe como vai pagar no local: Pix, dinheiro ou cartão.
O Painel mostra "Vai pagar com ..." na Agenda, e essa opção vem primeiro ao marcar *Concluído*.
Para mostrar a chave Pix da loja depois de agendar (para quem escolheu Pix), preencha `PIX_CHAVE`
no `backend/app/config.py`.

### Cupom de desconto

No Painel, aba **Cupons**, o dono cria um código (ex.: `BEMVINDO10`) com desconto em % ou em R$,
validade, limite de usos e "uma vez por cliente" (conferido pelo telefone). O cliente digita o código
ao agendar (site ou app) e o valor a pagar já sai com desconto. Cada agendamento guarda o cupom e o
desconto: a Agenda mostra o valor com desconto e o Financeiro soma os descontos por cupom.
Regras em `backend/app/cupons.py`.

### Painel do administrador (site)

Quem entra no site com o telefone do dono (o mesmo do `WHATSAPP`, sem o 55) vê a aba **Painel**:

- **Agenda:** a semana inteira, com o telefone de cada cliente (toque para chamar no WhatsApp com
  um lembrete pronto). Em cada carro: *Concluído* (escolhe Pix, dinheiro ou cartão), *Faltou* ou
  *Cancelar*. O botão *Encaixe* agenda para quem ligou ou chegou sem marcar.
  *Alterar* troca dia, horário, serviço, nome, telefone ou placa (só mostra horários livres).
  Cada carro mostra quando e por onde foi agendado ("Agendado em qua 09/12 às 22:26 pelo site")
  e o **histórico**: alterações, concluído, faltou. Agendamentos antigos mostram
  "Agendado antes do rastro existir".
- **Financeiro:** recebido, a receber, carros lavados, ticket médio e faltas, por período, com
  totais por serviço, forma de pagamento e dia. Só conta como recebido o que foi marcado *Concluído*.
- **Clientes:** todo mundo que tem conta ou já agendou, quanto gastou, lavagens, faltas e próxima visita.
  O botão *Agendamentos* abre os horários daquele cliente (próximos primeiro) com *Alterar*, *Cancelar*,
  *Concluído* e *Faltou*, iguais aos da Agenda.
- **Serviços:** muda preço, duração, descrição e ícone, cria serviço novo, tira do ar ou exclui.
  *Excluir serviço* (dentro de *Editar*) não deixa se ainda tiver carro marcado nele; os agendamentos
  antigos e o financeiro continuam com o nome dele.
  O preço fica guardado em cada agendamento, então mudar o preço não muda o histórico.

Mais administradores: variável `ADMIN_TELEFONES` no Render (ex.: `28999998888,28988887777`).
O telefone não é confirmado por SMS, então **crie a conta do dono antes de divulgar o site**:
depois disso ninguém mais consegue criar outra conta com o mesmo número.
As rotas ficam em `backend/app/admin.py` (`/api/admin/...`) e respondem 403 para quem não é administrador.

## Como rodar

Precisa de: Python 3.11+, Node 20+ e PostgreSQL (ou Docker).

**1. Banco**

```bash
docker compose up -d
```

O banco do Docker fica na porta **5433** (e não na 5432 padrão) para não brigar com um PostgreSQL
que já esteja instalado no computador. Na primeira vez, ele também cria o banco `lavajato_test` dos testes.

(Sem Docker: crie no seu PostgreSQL o usuário `lavajato` com senha `lavajato` e os bancos `lavajato` e
`lavajato_test`. Depois crie `backend/.env` com `DATABASE_URL=postgresql+psycopg://lavajato:lavajato@localhost:5432/lavajato`.)

Se a API mostrar `password authentication failed for user "lavajato"`, ela está falando com o PostgreSQL
errado: confira se o `docker compose up -d` funcionou e se a porta é a 5433.

**2. API (terminal 1)**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

As tabelas e 3 serviços de exemplo são criados sozinhos na primeira vez.

Para o celular conseguir acessar a API, rode com `--host 0.0.0.0`:

```bash
uvicorn app.main:app --reload --host 0.0.0.0
```

**3. App de celular (terminal 2)**

```bash
cd mobile
npm install
npx expo start
```

- **No celular (iPhone ou Android):** instale o app **Expo Go**, conecte o celular **no mesmo Wi-Fi** do
  computador e leia o QR code que aparece no terminal. O app descobre sozinho o IP do computador e
  chama a API na porta 8000.
- **No navegador:** aperte `w` no terminal do Expo.
- Se o celular não achar a API (firewall, rede diferente), crie `mobile/.env` com
  `EXPO_PUBLIC_API_URL=http://IP-DO-SEU-COMPUTADOR:8000`. A aba **Perfil** mostra qual endereço está em uso.
- Para publicar nas lojas (App Store / Play Store), use o EAS: `npx eas-cli@latest build`.

Checagens: `npx tsc --noEmit` (tipos) e `npx expo lint`.

**4. Site (opcional, terminal 3)**

```bash
cd frontend
npm install
npm run dev
```

Abra **http://localhost:5173**.

**Testes**

Crie também um banco `lavajato_test` (dono `lavajato`) e rode `pytest` dentro de `backend/`.
Para usar outro banco nos testes: `TEST_DATABASE_URL=postgresql+psycopg://... pytest`.

## Publicar: API no Render + app instalado no celular

**1. API e banco no Render** (o arquivo `render.yaml` já descreve tudo)

1. Envie o código para o GitHub (`git push`).
2. Em https://dashboard.render.com: **New > Blueprint**, escolha o repositório e confirme.
   O Render cria o banco `lava-jato-chumbinho-db` e a API `lava-jato-chumbinho-api`.
3. Quando terminar, abra `https://lava-rapido-chumbim.onrender.com/api/loja`: tem que aparecer o nome da loja.
   (Se o nome já estava em uso, o Render dá outro endereço; troque-o em `mobile/eas.json`.)

As tabelas e os serviços iniciais são criados sozinhos quando a API sobe.

Limites do plano grátis:
- A API "dorme" depois de 15 minutos sem uso e leva ~1 minuto para acordar. O app avisa
  ("O servidor está acordando…") e já acorda a API durante a abertura.
- **O banco grátis expira em 30 dias** (e é apagado 14 dias depois). Para uso real, mude o banco para
  um plano pago antes disso, no painel do Render.

**2. App instalado (Android)**

```bash
cd mobile
npx eas-cli@latest login                                 # conta grátis em expo.dev
npx eas-cli@latest build -p android --profile preview    # gera um .apk na nuvem (~15 min)
```

No fim aparece um link/QR code: abra no celular, baixe e instale o `.apk`.
O endereço da API vai dentro do app (está em `mobile/eas.json`, perfil `preview`).
Para a Play Store, use `--profile production` (gera `.aab`) e `npx eas-cli@latest submit -p android`.

**iPhone:** precisa de uma conta de desenvolvedor Apple (paga). Com ela:
`npx eas-cli@latest build -p ios --profile preview` (ou `production` + `submit` para TestFlight/App Store).

## Ideias para praticar depois

1. Mudar o horário de funcionamento em `config.py` e ver o app mudar sozinho.
2. Área do dono: ver a agenda do dia e cadastrar serviços pelo app (conta com papel "admin").
3. "Esqueci minha senha" com código por SMS/WhatsApp.
4. Expirar sessões antigas (hoje o token vale até a pessoa sair).
5. Notificação de lembrete 1 hora antes (`expo-notifications`).
6. Trocar o `create_all` por migrações com Alembic.
