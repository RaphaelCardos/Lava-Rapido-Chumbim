SEGUNDA = "2027-01-04"
DOMINGO = "2027-01-10"


def agendar(client, servico_id, inicio, placa="ABC1D23"):
    return client.post("/api/agendamentos", json={
        "servico_id": servico_id, "inicio": inicio,
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": placa,
    })


def test_lista_servicos(client):
    servicos = client.get("/api/servicos").json()
    assert [s["nome"] for s in servicos][0] == "Lavagem simples"


def test_horarios_do_dia(client):
    livres = client.get("/api/horarios", params={"servico_id": 1, "dia": SEGUNDA}).json()
    assert livres[0] == "2027-01-04T08:00:00"
    assert livres[-1] == "2027-01-04T17:30:00"   # 30 min antes de fechar
    assert client.get("/api/horarios", params={"servico_id": 1, "dia": DOMINGO}).json() == []


def test_capacidade_lotada(client):
    assert agendar(client, 1, f"{SEGUNDA}T09:00:00").status_code == 201
    assert agendar(client, 1, f"{SEGUNDA}T09:00:00", "XYZ1234").status_code == 201
    assert agendar(client, 1, f"{SEGUNDA}T09:00:00", "DEF5678").status_code == 409  # já tem 2 carros
    livres = client.get("/api/horarios", params={"servico_id": 1, "dia": SEGUNDA}).json()
    assert f"{SEGUNDA}T09:00:00" not in livres


def test_servico_longo_nao_sobrepoe(client):
    agendar(client, 1, f"{SEGUNDA}T10:30:00")
    agendar(client, 1, f"{SEGUNDA}T10:30:00", "XYZ1234")
    livres = client.get("/api/horarios", params={"servico_id": 2, "dia": SEGUNDA}).json()  # 60 min
    assert f"{SEGUNDA}T10:00:00" not in livres   # 10:00-11:00 bateria nas 10:30
    assert f"{SEGUNDA}T11:00:00" in livres


def test_fora_do_expediente(client):
    assert agendar(client, 1, f"{SEGUNDA}T19:00:00").status_code == 409


def test_loja_e_servicos_vem_do_servidor(client):
    loja = client.get("/api/loja").json()
    assert loja["nome"] == "Lava Jato do Chumbinho"
    assert loja["funcionamento"] == "Segunda a sábado, das 8h às 18h"
    servico = client.get("/api/servicos").json()[0]
    assert servico["descricao"] and servico["icone"] == "water-outline"


def test_disponibilidade_por_dia(client):
    dias = client.get("/api/disponibilidade", params={"servico_id": 1, "inicio": SEGUNDA, "dias": 7}).json()
    assert len(dias) == 7
    assert dias[0] == {"dia": SEGUNDA, "livres": 20, "fechado": False}   # 8:00 até 17:30, de 30 em 30
    assert dias[6] == {"dia": DOMINGO, "livres": 0, "fechado": True}


def test_placa_invalida(client):
    assert agendar(client, 1, f"{SEGUNDA}T09:00:00", "AB12").status_code == 422


# ---------------------------------------------------------------------------
# Conta e login
# ---------------------------------------------------------------------------
def cadastrar(client, telefone="(11) 98888-7777", senha="segredo123"):
    resposta = client.post("/api/auth/cadastro", json={
        "nome": "  Maria Souza ", "telefone": telefone, "placa": "abc-1d23", "senha": senha,
    })
    return resposta


def cabecalho(token):
    return {"Authorization": f"Bearer {token}"}


def test_cadastro_e_login(client):
    criado = cadastrar(client)
    assert criado.status_code == 201
    assert criado.json()["cliente"] == {"id": 1, "nome": "Maria Souza", "telefone": "11988887777", "placa": "ABC1D23"}
    assert cadastrar(client).status_code == 409  # mesmo telefone

    assert client.post("/api/auth/login", json={"telefone": "11988887777", "senha": "errada"}).status_code == 401
    login = client.post("/api/auth/login", json={"telefone": "(11) 98888-7777", "senha": "segredo123"})
    assert login.status_code == 200
    token = login.json()["token"]
    assert client.get("/api/me", headers=cabecalho(token)).json()["nome"] == "Maria Souza"

    # Sair invalida o token
    assert client.post("/api/auth/sair", headers=cabecalho(token)).status_code == 204
    assert client.get("/api/me", headers=cabecalho(token)).status_code == 401
    assert client.get("/api/me").status_code == 401


def test_senha_nao_fica_no_banco(client):
    from app.db import SessionLocal
    from app.models import Cliente

    cadastrar(client)
    with SessionLocal() as db:
        guardado = db.get(Cliente, 1).senha_hash
    assert "segredo123" not in guardado and guardado.startswith("scrypt$")


def test_atualizar_perfil(client):
    token = cadastrar(client).json()["token"]
    resposta = client.put("/api/me", headers=cabecalho(token), json={"nome": "Maria S.", "placa": "XYZ1234"})
    assert resposta.json()["placa"] == "XYZ1234"
    assert client.get("/api/me", headers=cabecalho(token)).json()["nome"] == "Maria S."


def test_agendar_logado_ver_e_cancelar(client):
    token = cadastrar(client).json()["token"]
    outro = cadastrar(client, telefone="11900001111").json()["token"]

    # Logado, só precisa do serviço e do horário: nome e placa vêm da conta.
    criado = client.post("/api/agendamentos", headers=cabecalho(token),
                         json={"servico_id": 1, "inicio": f"{SEGUNDA}T09:00:00"})
    assert criado.status_code == 201
    assert criado.json()["placa"] == "ABC1D23"

    meus = client.get("/api/me/agendamentos", headers=cabecalho(token)).json()
    assert [a["id"] for a in meus] == [criado.json()["id"]]
    assert client.get("/api/me/agendamentos", headers=cabecalho(outro)).json() == []

    # Outro cliente não cancela; o dono cancela.
    url = f"/api/me/agendamentos/{criado.json()['id']}"
    assert client.delete(url, headers=cabecalho(outro)).status_code == 404
    assert client.delete(url, headers=cabecalho(token)).status_code == 204
    assert client.get("/api/me/agendamentos", headers=cabecalho(token)).json() == []


def test_sem_login_exige_dados(client):
    resposta = client.post("/api/agendamentos", json={"servico_id": 1, "inicio": f"{SEGUNDA}T09:00:00"})
    assert resposta.status_code == 422
