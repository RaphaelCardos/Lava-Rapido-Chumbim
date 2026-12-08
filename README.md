# Lava Jato: app de agendamento (projeto para aprender)

Um exemplo pequeno e completo de ponta a ponta:

- **Backend:** Python + FastAPI + SQLAlchemy
- **Banco:** PostgreSQL
- **App de celular (iOS e Android):** TypeScript + React Native (Expo + Expo Router)
- **Site:** TypeScript + React (Vite)

O cliente escolhe um serviço, vê os horários livres do dia e agenda informando nome, telefone e placa.

## O app de celular (`mobile/`)

Agendamento rápido, no estilo dos apps de barbearia:

- **Início:** saudação, o seu próximo horário e os serviços. Tocar num serviço já abre o agendamento.
- **Agendar (uma tela só):** serviço → fita de dias (mostra quantas vagas cada dia tem; dias lotados
  e domingo ficam apagados) → horários de manhã e de tarde → botão fixo "Confirmar às 10:00".
- **Seus dados ficam salvos no celular:** do segundo agendamento em diante não precisa digitar nada.
- **Meus horários:** lista os próximos agendamentos (buscados pelo telefone) e permite cancelar.
- **Perfil:** nome, telefone e placa.

Cores: `#e8ddcb` (fundo), `#cdb380` (destaques), `#036564` (botões), `#033649` e `#031634` (topo e textos).
Ficam todas em `mobile/src/tema.ts`.

## Estrutura

```
lava-jato/
├── docker-compose.yml      # sobe o PostgreSQL
├── backend/
│   ├── app/
│   │   ├── config.py       # endereço do banco + regras (horário, capacidade, intervalo)
│   │   ├── db.py           # conexão com o PostgreSQL
│   │   ├── models.py       # tabelas: servicos e agendamentos
│   │   ├── schemas.py      # o que a API recebe e devolve (validação)
│   │   ├── horarios.py     # A REGRA PRINCIPAL: quais horários estão livres
│   │   └── main.py         # as 3 rotas da API
│   └── tests/test_api.py   # testes automáticos
├── mobile/                 # app React Native (Expo)
│   └── src/
│       ├── app/            # cada arquivo é uma tela (Expo Router)
│       │   ├── _layout.tsx         # pilha de telas + perfil compartilhado
│       │   ├── agendar.tsx         # A TELA PRINCIPAL: serviço, dia, horário e confirmação
│       │   └── (abas)/             # abas de baixo: index (Início), agendamentos, perfil
│       ├── api.ts          # funções que chamam a API (e descobre o IP do computador)
│       ├── perfil.tsx      # dados do cliente salvos no celular (AsyncStorage)
│       ├── componentes.tsx # botão, campo, cartão de agendamento…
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
| GET | `/api/servicos` | lista serviços e preços |
| GET | `/api/horarios?servico_id=1&dia=2027-01-04` | horários livres no dia |
| GET | `/api/disponibilidade?servico_id=1&inicio=2027-01-04&dias=14` | quantos horários livres cada dia tem |
| POST | `/api/agendamentos` | cria um agendamento (devolve 409 se o horário lotou) |
| GET | `/api/agendamentos?telefone=11987654321` | próximos agendamentos do cliente |
| DELETE | `/api/agendamentos/{id}?telefone=11987654321` | cancela (só com o telefone usado no agendamento) |

O telefone é salvo só com números, então `(11) 98765-4321` e `11987654321` são o mesmo cliente.

Com a API rodando, abra **http://localhost:8000/docs** para testar as rotas pelo navegador.

### Como o horário livre é calculado (`horarios.py`)

O dia é dividido de 30 em 30 minutos, das 8h às 18h. Para cada horário, o código conta quantos
carros já estariam sendo lavados durante o serviço escolhido. Se for menos que `CAPACIDADE` (2),
o horário aparece. Um serviço de 60 min às 10:00 também "ocupa" 10:30, então não aparece se
10:30 já estiver lotado. Domingo é fechado.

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

## Ideias para praticar depois

1. Mudar o horário de funcionamento ou a capacidade em `config.py` e ver a tela mudar.
2. Criar uma área do dono com a agenda do dia (`GET /api/agenda?dia=...`, protegida por senha).
3. Validar a placa também no backend (hoje só o app valida o formato ABC1234 / ABC1D23).
4. Login do cliente por código SMS/WhatsApp, em vez de confiar só no telefone digitado.
5. Notificação de lembrete 1 hora antes (`expo-notifications`).
6. Trocar o `create_all` por migrações com Alembic.
