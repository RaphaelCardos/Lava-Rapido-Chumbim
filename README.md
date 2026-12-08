# Lava Jato: app de agendamento (projeto para aprender)

Um exemplo pequeno e completo de ponta a ponta:

- **Backend:** Python + FastAPI + SQLAlchemy
- **Banco:** PostgreSQL
- **Frontend:** TypeScript + React (Vite)

O cliente escolhe um serviço, vê os horários livres do dia e agenda informando nome, telefone e placa.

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
└── frontend/
    └── src/
        ├── api.ts          # funções que chamam a API
        ├── App.tsx         # a tela inteira (3 passos)
        └── index.css       # estilo
```

### Como os pedaços conversam

1. O navegador abre o React em `http://localhost:5173`.
2. O React chama `/api/...`; o Vite repassa para o Python em `http://localhost:8000`.
3. O FastAPI consulta o PostgreSQL pelo SQLAlchemy e devolve JSON.

### As 3 rotas

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/servicos` | lista serviços e preços |
| GET | `/api/horarios?servico_id=1&dia=2027-01-04` | horários livres no dia |
| POST | `/api/agendamentos` | cria um agendamento (devolve 409 se o horário lotou) |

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

(Sem Docker: crie no seu PostgreSQL o usuário `lavajato` com senha `lavajato` e o banco `lavajato`.)

**2. API (terminal 1)**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

As tabelas e 3 serviços de exemplo são criados sozinhos na primeira vez.

**3. Frontend (terminal 2)**

```bash
cd frontend
npm install
npm run dev
```

Abra **http://localhost:5173**.

**Testes**

Crie também um banco `lavajato_test` (dono `lavajato`) e rode `pytest` dentro de `backend/`.

## Ideias para praticar depois

1. Mudar o horário de funcionamento ou a capacidade em `config.py` e ver a tela mudar.
2. Criar a rota `GET /api/agendamentos?dia=...` para o dono ver a agenda do dia.
3. Cancelar um agendamento (`DELETE /api/agendamentos/{id}`).
4. Validar a placa com regex (formato antigo ABC1234 e Mercosul ABC1D23).
5. Trocar o `create_all` por migrações com Alembic.
