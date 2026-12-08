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
