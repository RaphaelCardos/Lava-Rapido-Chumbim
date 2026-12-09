# O relógio dos testes está "congelado" numa segunda, 2027-01-04, às 7h (veja conftest.py).
SEGUNDA = "2027-01-04"  # fechado
SEXTA = "2027-01-08"    # 18h30 às 22h
SABADO = "2027-01-09"   # 7h às 16h
DOMINGO = "2027-01-10"  # 10h às 15h


def agendar(client, servico_id, inicio, placa="ABC1D23"):
    return client.post("/api/agendamentos", json={
        "servico_id": servico_id, "inicio": inicio,
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": placa,
    })


def test_lista_servicos(client):
    servicos = client.get("/api/servicos").json()
    assert [s["nome"] for s in servicos][0] == "Lavagem simples"


def test_horarios_do_dia(client):
    def livres(dia):
        return client.get("/api/horarios", params={"servico_id": 1, "dia": dia}).json()

    assert livres(SEGUNDA) == []                                   # segunda a quinta: fechado
    assert (livres(SEXTA)[0], livres(SEXTA)[-1]) == (f"{SEXTA}T18:30:00", f"{SEXTA}T21:30:00")
    assert (livres(SABADO)[0], livres(SABADO)[-1]) == (f"{SABADO}T07:00:00", f"{SABADO}T15:30:00")
    assert (livres(DOMINGO)[0], livres(DOMINGO)[-1]) == (f"{DOMINGO}T10:00:00", f"{DOMINGO}T14:30:00")


def test_capacidade_lotada(client):
    assert agendar(client, 1, f"{SABADO}T09:00:00").status_code == 201
    assert agendar(client, 1, f"{SABADO}T09:00:00", "XYZ1234").status_code == 201
    assert agendar(client, 1, f"{SABADO}T09:00:00", "DEF5678").status_code == 409  # já tem 2 carros
    livres = client.get("/api/horarios", params={"servico_id": 1, "dia": SABADO}).json()
    assert f"{SABADO}T09:00:00" not in livres


def test_servico_longo_nao_sobrepoe(client):
    agendar(client, 1, f"{SABADO}T10:30:00")
    agendar(client, 1, f"{SABADO}T10:30:00", "XYZ1234")
    livres = client.get("/api/horarios", params={"servico_id": 2, "dia": SABADO}).json()  # 60 min
    assert f"{SABADO}T10:00:00" not in livres   # 10:00-11:00 bateria nas 10:30
    assert f"{SABADO}T11:00:00" in livres


def test_fora_do_expediente(client):
    assert agendar(client, 1, f"{SABADO}T16:00:00").status_code == 409   # sábado fecha às 16h
    assert agendar(client, 1, f"{SEXTA}T18:00:00").status_code == 409    # sexta só abre 18h30
    assert agendar(client, 1, f"{SEGUNDA}T09:00:00").status_code == 409  # segunda fechado


def test_loja_e_servicos_vem_do_servidor(client):
    loja = client.get("/api/loja").json()
    assert loja["nome"] == "Lava Jato do Chumbinho"
    assert loja["funcionamento"] == "Sexta, 18h30 às 22h · Sábado, 7h às 16h · Domingo, 10h às 15h"
    assert loja["whatsapp"].isdigit() or loja["whatsapp"] == ""
    servico = client.get("/api/servicos").json()[0]
    assert servico["descricao"] and servico["icone"] == "water-outline"


def test_disponibilidade_por_dia(client):
    dias = client.get("/api/disponibilidade", params={"servico_id": 1, "inicio": SEGUNDA, "dias": 7}).json()
    assert len(dias) == 7
    assert dias[0] == {"dia": SEGUNDA, "livres": 0, "fechado": True}
    assert dias[4] == {"dia": SEXTA, "livres": 7, "fechado": False}     # 18:30 até 21:30
    assert dias[5] == {"dia": SABADO, "livres": 18, "fechado": False}   # 7:00 até 15:30
    assert dias[6] == {"dia": DOMINGO, "livres": 10, "fechado": False}  # 10:00 até 14:30


def test_placa_invalida(client):
    assert agendar(client, 1, f"{SABADO}T09:00:00", "AB12").status_code == 422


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
    assert criado.json()["cliente"] == {"id": 1, "nome": "Maria Souza", "telefone": "11988887777", "placa": "ABC1D23",
                                         "admin": False}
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
                         json={"servico_id": 1, "inicio": f"{SABADO}T09:00:00"})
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
    resposta = client.post("/api/agendamentos", json={"servico_id": 1, "inicio": f"{SABADO}T09:00:00"})
    assert resposta.status_code == 422


# ---------------------------------------------------------------------------
# Painel do administrador
# ---------------------------------------------------------------------------
ADMIN = "11900001111"


def entrar_como_admin(client, monkeypatch):
    from app import config
    monkeypatch.setattr(config.settings, "admin_telefones", ADMIN)
    r = client.post("/api/auth/cadastro", json={
        "nome": "Chumbinho", "telefone": ADMIN, "placa": "AAA1A11", "senha": "segredo123"})
    assert r.json()["cliente"]["admin"] is True
    return cabecalho(r.json()["token"])


def test_painel_so_para_admin(client, monkeypatch):
    assert client.get("/api/admin/clientes").status_code == 401             # sem login
    comum = cadastrar(client).json()["token"]
    assert client.get("/api/admin/clientes", headers=cabecalho(comum)).status_code == 403
    adm = entrar_como_admin(client, monkeypatch)
    assert client.get("/api/admin/clientes", headers=adm).status_code == 200


def test_agenda_e_financeiro(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    agendar(client, 1, f"{SABADO}T09:00:00")                      # R$ 40
    agendar(client, 2, f"{SABADO}T10:00:00", "XYZ1234")           # R$ 70
    agendar(client, 3, f"{DOMINGO}T10:00:00", "DEF5678")          # R$ 100

    # Mudar o preço depois não muda o que já foi agendado.
    servico = client.get("/api/admin/servicos", headers=adm).json()[0]
    novo = {**servico, "preco_centavos": 5000}
    assert client.put(f"/api/admin/servicos/{servico['id']}", json=novo, headers=adm).json()["preco_centavos"] == 5000

    agenda = client.get("/api/admin/agenda", params={"inicio": SABADO, "dias": 2}, headers=adm).json()
    assert [(a["placa"], a["preco_centavos"], a["cliente_telefone"]) for a in agenda] == [
        ("ABC1D23", 4000, "11988887777"), ("XYZ1234", 7000, "11988887777"), ("DEF5678", 10000, "11988887777")]

    # Concluir exige forma de pagamento
    url = f"/api/admin/agendamentos/{agenda[0]['id']}"
    assert client.patch(url, json={"status": "concluido"}, headers=adm).status_code == 422
    assert client.patch(url, json={"status": "concluido", "forma_pagamento": "pix"}, headers=adm).status_code == 200
    client.patch(f"/api/admin/agendamentos/{agenda[1]['id']}", json={"status": "faltou"}, headers=adm)

    fin = client.get("/api/admin/financeiro", params={"inicio": SABADO, "fim": DOMINGO}, headers=adm).json()
    assert (fin["recebido_centavos"], fin["atendimentos"], fin["faltas"], fin["perdido_centavos"]) == (4000, 1, 1, 7000)
    assert fin["a_receber_centavos"] == 10000
    assert fin["por_pagamento"] == [{"nome": "Pix", "quantidade": 1, "total_centavos": 4000}]

    # Quem faltou libera a vaga; cancelar apaga.
    assert client.delete(f"/api/admin/agendamentos/{agenda[2]['id']}", headers=adm).status_code == 204
    clientes = client.get("/api/admin/clientes", headers=adm).json()
    joao = next(c for c in clientes if c["telefone"] == "11988887777")
    assert (joao["agendamentos"], joao["concluidos"], joao["faltas"], joao["gasto_centavos"]) == (2, 1, 1, 4000)


def test_encaixe_pelo_admin(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    dados = {"servico_id": 1, "inicio": f"{SABADO}T08:00:00",
             "cliente_nome": "Pedro", "cliente_telefone": "(11) 97777-6666", "placa": "pqr1234"}
    r = client.post("/api/admin/agendamentos", json=dados, headers=adm)
    assert r.status_code == 201 and r.json()["tem_conta"] is False and r.json()["placa"] == "PQR1234"
    client.post("/api/admin/agendamentos", json=dados, headers=adm)
    assert client.post("/api/admin/agendamentos", json=dados, headers=adm).status_code == 409  # lotou


def test_visitante_agenda_e_depois_cria_conta(client):
    assert agendar(client, 1, f"{SABADO}T09:00:00").status_code == 201   # sem login (telefone 11988887777)
    token = cadastrar(client).json()["token"]                             # cria conta com o mesmo telefone
    meus = client.get("/api/me/agendamentos", headers=cabecalho(token)).json()
    assert [a["inicio"] for a in meus] == [f"{SABADO}T09:00:00"]
    # Já com conta, agendar "como visitante" com esse telefone também aparece na conta.
    agendar(client, 1, f"{SABADO}T10:00:00")
    assert len(client.get("/api/me/agendamentos", headers=cabecalho(token)).json()) == 2

