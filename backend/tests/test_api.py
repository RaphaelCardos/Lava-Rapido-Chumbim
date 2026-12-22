# O relógio dos testes está "congelado" numa segunda, 2027-01-04, às 7h (veja conftest.py).
from datetime import datetime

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


def test_um_cliente_por_horario(client):
    assert agendar(client, 1, f"{SABADO}T09:00:00").status_code == 201
    outro = agendar(client, 1, f"{SABADO}T09:00:00", "XYZ1234")                    # mesmo dia e hora
    assert outro.status_code == 409 and "outro cliente" in outro.json()["detail"]
    livres = client.get("/api/horarios", params={"servico_id": 1, "dia": SABADO}).json()
    assert f"{SABADO}T09:00:00" not in livres


def test_servico_longo_nao_sobrepoe(client):
    agendar(client, 1, f"{SABADO}T10:30:00")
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
    # Relógio dos testes: segunda 04/01 às 7h -> fechado, abre sexta
    assert (loja["aberto"], loja["situacao"]) == (False, "Fechado · abre sex 18h30")
    assert loja["capacidade"] == 1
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
    assert client.post("/api/admin/agendamentos", json=dados, headers=adm).status_code == 409  # já tem cliente


def test_visitante_agenda_e_depois_cria_conta(client):
    assert agendar(client, 1, f"{SABADO}T09:00:00").status_code == 201   # sem login (telefone 11988887777)
    token = cadastrar(client).json()["token"]                             # cria conta com o mesmo telefone
    meus = client.get("/api/me/agendamentos", headers=cabecalho(token)).json()
    assert [a["inicio"] for a in meus] == [f"{SABADO}T09:00:00"]
    # Já com conta, agendar "como visitante" com esse telefone também aparece na conta.
    agendar(client, 1, f"{SABADO}T10:00:00")
    assert len(client.get("/api/me/agendamentos", headers=cabecalho(token)).json()) == 2



# ---------------------------------------------------------------------------
# Cupons de desconto
# ---------------------------------------------------------------------------
def criar_cupom(client, adm, **extra):
    dados = {"codigo": " bem-vindo 10 ", "tipo": "porcentagem", "valor": 10, **extra}
    return client.post("/api/admin/cupons", json=dados, headers=adm)


def test_cupom_de_porcentagem(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    criado = criar_cupom(client, adm)
    assert criado.status_code == 201 and criado.json()["codigo"] == "BEMVINDO10"
    assert criar_cupom(client, adm).status_code == 409                       # mesmo código

    # Conferir antes de agendar: 10% de R$ 70 = R$ 7
    r = client.get("/api/cupons/bemvindo10", params={"servico_id": 2}).json()
    assert (r["desconto_centavos"], r["preco_final_centavos"], r["descricao"]) == (700, 6300, "10% de desconto")

    ag = client.post("/api/agendamentos", json={
        "servico_id": 2, "inicio": f"{SABADO}T09:00:00", "cupom": "BemVindo10",
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": "ABC1D23",
    }).json()
    assert (ag["preco_centavos"], ag["desconto_centavos"], ag["cupom_codigo"]) == (6300, 700, "BEMVINDO10")

    # Uma vez por cliente: o mesmo telefone não usa de novo
    de_novo = client.post("/api/agendamentos", json={
        "servico_id": 1, "inicio": f"{SABADO}T10:00:00", "cupom": "BEMVINDO10",
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": "ABC1D23",
    })
    assert de_novo.status_code == 422 and de_novo.json()["detail"] == "Você já usou esse cupom."

    # Financeiro mostra o desconto depois de concluído
    client.patch(f"/api/admin/agendamentos/{ag['id']}", json={"status": "concluido", "forma_pagamento": "pix"}, headers=adm)
    fin = client.get("/api/admin/financeiro", params={"inicio": SABADO, "fim": SABADO}, headers=adm).json()
    assert (fin["recebido_centavos"], fin["descontos_centavos"]) == (6300, 700)
    assert fin["por_cupom"] == [{"nome": "BEMVINDO10", "quantidade": 1, "total_centavos": 700}]
    assert client.get("/api/admin/cupons", headers=adm).json()[0]["usos"] == 1


def test_cupom_invalido_vencido_esgotado(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    def conferir(codigo):
        return client.get(f"/api/cupons/{codigo}", params={"servico_id": 1})

    assert conferir("NAOEXISTE").json()["detail"] == "Cupom inválido. Confira o código."
    criar_cupom(client, adm, codigo="VELHO", validade="2026-12-31")           # relógio dos testes: 2027
    assert conferir("VELHO").json()["detail"] == "Esse cupom venceu em 31/12/2026."
    criar_cupom(client, adm, codigo="DEZREAIS", tipo="valor", valor=1000, limite_usos=1, uma_vez_por_cliente=False)
    assert conferir("DEZREAIS").json()["preco_final_centavos"] == 3000       # R$ 40 - R$ 10
    agendar_com = {"servico_id": 1, "cupom": "DEZREAIS", "cliente_nome": "Ana", "cliente_telefone": "11977776666",
                   "placa": "XYZ1234"}
    assert client.post("/api/agendamentos", json={**agendar_com, "inicio": f"{SABADO}T09:00:00"}).status_code == 201
    assert conferir("DEZREAIS").json()["detail"] == "Esse cupom já esgotou."
    # Desativado não vale
    cupom = next(c for c in client.get("/api/admin/cupons", headers=adm).json() if c["codigo"] == "VELHO")
    client.put(f"/api/admin/cupons/{cupom['id']}", json={**cupom, "validade": None, "ativo": False}, headers=adm)
    assert conferir("VELHO").status_code == 422
    # Desconto em reais nunca passa do preço; porcentagem acima de 100 é recusada
    assert criar_cupom(client, adm, codigo="TUDO", valor=150).status_code == 422


def test_cliente_escolhe_pagamento(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    r = client.post("/api/agendamentos", json={
        "servico_id": 1, "inicio": f"{SABADO}T09:00:00", "pagamento": "pix",
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": "ABC1D23",
    })
    assert r.status_code == 201 and r.json()["pagamento_previsto"] == "pix"
    agenda = client.get("/api/admin/agenda", params={"inicio": SABADO, "dias": 1}, headers=adm).json()
    assert agenda[0]["pagamento_previsto"] == "pix"
    ruim = client.post("/api/agendamentos", json={
        "servico_id": 1, "inicio": f"{SABADO}T10:00:00", "pagamento": "cheque",
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": "ABC1D23",
    })
    assert ruim.status_code == 422
    assert "pix" in client.get("/api/loja").json()


def test_admin_altera_e_rastro(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    ag = client.post("/api/agendamentos", json={
        "servico_id": 1, "inicio": f"{SABADO}T09:00:00", "origem": "site",
        "cliente_nome": "João", "cliente_telefone": "11988887777", "placa": "ABC1D23",
    }).json()
    agendar(client, 1, f"{SABADO}T11:00:00", "XYZ1234")  # outro cliente às 11h
    url = f"/api/admin/agendamentos/{ag['id']}"
    dados = {"servico_id": 1, "inicio": f"{SABADO}T09:00:00", "cliente_nome": "João",
             "cliente_telefone": "11988887777", "placa": "ABC1D23"}

    # Não deixa remarcar para um horário que já tem cliente
    assert client.put(url, json={**dados, "inicio": f"{SABADO}T11:00:00"}, headers=adm).status_code == 409
    # Mudar só a placa no mesmo horário funciona (não conta ele mesmo como ocupando)
    r = client.put(url, json={**dados, "placa": "abc1d24"}, headers=adm)
    assert r.status_code == 200 and r.json()["placa"] == "ABC1D24"
    # Remarcar e trocar serviço: preço e fim mudam
    r = client.put(url, json={**dados, "placa": "ABC1D24", "servico_id": 2, "inicio": f"{DOMINGO}T10:00:00"}, headers=adm).json()
    assert (r["inicio"], r["fim"], r["preco_centavos"]) == (f"{DOMINGO}T10:00:00", f"{DOMINGO}T11:00:00", 7000)
    # O horário antigo ficou livre
    assert f"{SABADO}T09:00:00" in client.get("/api/horarios", params={"servico_id": 1, "dia": SABADO}).json()

    client.patch(url, json={"status": "faltou"}, headers=adm)
    item = client.get("/api/admin/agenda", params={"inicio": DOMINGO, "dias": 1}, headers=adm).json()[0]
    assert item["origem"] == "site" and item["criado_em"] == "2027-01-04T07:00:00"  # relógio dos testes
    textos = [h["texto"] for h in item["historico"]]
    assert textos[0] == "Agendado pelo site para sáb 09/01 09:00"
    assert textos[1] == "Alterado no painel: placa de ABC1D23 para ABC1D24"
    assert "remarcado de sáb 09/01 09:00 para dom 10/01 10:00" in textos[2]
    assert "serviço trocado de Lavagem simples para Lavagem completa" in textos[2]
    assert textos[3] == "Marcado como faltou"
    # Cancelar apaga o agendamento e o rastro junto
    assert client.delete(url, headers=adm).status_code == 204



def test_agendamentos_de_um_cliente(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    dados = {"cliente_nome": "Ana", "cliente_telefone": "11977776666", "placa": "ANA1B23"}
    domingo = client.post("/api/agendamentos", json={"servico_id": 1, "inicio": f"{DOMINGO}T10:00:00", **dados}).json()
    sabado = client.post("/api/agendamentos", json={"servico_id": 1, "inicio": f"{SABADO}T09:00:00", **dados}).json()
    agendar(client, 1, f"{SABADO}T10:00:00", "OUT1R00")  # outro cliente: não entra na lista

    url = "/api/admin/clientes/11977776666/agendamentos"
    assert client.get(url).status_code == 401
    lista = client.get(url, headers=adm).json()
    assert [a["id"] for a in lista] == [sabado["id"], domingo["id"]]  # o mais perto primeiro
    assert lista[0]["historico"][0]["texto"].startswith("Agendado")
    # Remove pelo cliente: some da lista
    assert client.delete(f"/api/admin/agendamentos/{sabado['id']}", headers=adm).status_code == 204
    assert [a["id"] for a in client.get(url, headers=adm).json()] == [domingo["id"]]


def test_situacao_aberto_e_fechado(client, monkeypatch):
    from app import horarios
    monkeypatch.setattr(horarios, "agora", lambda: datetime(2027, 1, 8, 19, 0))  # sexta 19h
    assert client.get("/api/loja").json()["situacao"] == "Aberto agora · até 22h"
    monkeypatch.setattr(horarios, "agora", lambda: datetime(2027, 1, 8, 23, 0))  # sexta 23h
    assert client.get("/api/loja").json()["situacao"] == "Fechado · abre amanhã 7h"
    monkeypatch.setattr(horarios, "agora", lambda: datetime(2027, 1, 9, 6, 0))  # sábado 6h
    assert client.get("/api/loja").json()["situacao"] == "Fechado · abre hoje 7h"


def test_admin_exclui_servico(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    ag = agendar(client, 3, f"{SABADO}T09:00:00").json()  # "Completa + cera" com carro marcado
    url = "/api/admin/servicos/3"
    assert client.delete(url).status_code == 401
    r = client.delete(url, headers=adm)
    assert r.status_code == 409 and "1 agendamento marcado" in r.json()["detail"]
    # Cancelou o carro: agora exclui
    client.delete(f"/api/admin/agendamentos/{ag['id']}", headers=adm)
    assert client.delete(url, headers=adm).status_code == 204
    assert 3 not in [s["id"] for s in client.get("/api/admin/servicos", headers=adm).json()]
    assert 3 not in [s["id"] for s in client.get("/api/servicos").json()]
    assert client.delete(url, headers=adm).status_code == 404
    assert client.put(url, json={"nome": "Volta", "preco_centavos": 100, "duracao_minutos": 30}, headers=adm).status_code == 404


def test_dia_de_trabalho_extra_e_folga(client, monkeypatch):
    adm = entrar_como_admin(client, monkeypatch)
    quarta = "2027-01-06"  # normalmente fechado
    assert client.get("/api/horarios", params={"servico_id": 1, "dia": quarta}).json() == []

    # Dono marca a quarta das 8h às 10h: abre para os clientes agendarem.
    r = client.put(f"/api/admin/dias/{quarta}", json={"abre": "08:00", "fecha": "10:00"}, headers=adm)
    assert r.status_code == 200 and r.json()["normal"] == "fechado"
    livres = client.get("/api/horarios", params={"servico_id": 1, "dia": quarta}).json()
    assert livres[0] == f"{quarta}T08:00:00" and livres[-1] == f"{quarta}T09:30:00"
    disp = client.get("/api/disponibilidade", params={"servico_id": 1, "inicio": quarta, "dias": 1}).json()
    assert disp[0]["fechado"] is False and disp[0]["livres"] == 4
    assert client.get("/api/loja").json()["situacao"] == "Fechado · abre qua 8h"
    assert [d["dia"] for d in client.get("/api/admin/dias", headers=adm).json()] == [quarta]

    # Com carro marcado, não dá para dar folga nem encurtar o horário para fora dele.
    assert agendar(client, 1, f"{quarta}T09:00:00").status_code == 201
    assert client.put(f"/api/admin/dias/{quarta}", json={}, headers=adm).status_code == 409
    assert client.put(f"/api/admin/dias/{quarta}", json={"abre": "08:00", "fecha": "09:00"},
                      headers=adm).status_code == 409
    assert client.delete(f"/api/admin/dias/{quarta}", headers=adm).status_code == 409

    # Folga num sábado (normalmente aberto) e horário inválido.
    assert client.put(f"/api/admin/dias/{SABADO}", json={}, headers=adm).json()["normal"] == "7h às 16h"
    assert client.get("/api/horarios", params={"servico_id": 1, "dia": SABADO}).json() == []
    assert client.put(f"/api/admin/dias/{SABADO}", json={"abre": "10:00", "fecha": "09:00"},
                      headers=adm).status_code == 422
    assert client.put("/api/admin/dias/2027-01-01", json={}, headers=adm).status_code == 422  # já passou
    assert client.delete(f"/api/admin/dias/{SABADO}", headers=adm).status_code == 204
    assert client.get("/api/horarios", params={"servico_id": 1, "dia": SABADO}).json() != []
