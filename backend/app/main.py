"""API do lava jato. Rode com:  uvicorn app.main:app --reload --host 0.0.0.0

Rotas públicas:
  GET    /api/loja                                           -> nome, slogan, horário de funcionamento
  GET    /api/servicos                                       -> serviços, preços, descrição e ícone
  GET    /api/horarios?servico_id=1&dia=AAAA-MM-DD           -> horários livres no dia
  GET    /api/disponibilidade?servico_id=1&inicio=AAAA-MM-DD -> quantos horários livres por dia
  GET    /api/cupons/BEMVINDO10?servico_id=1                 -> o cupom vale? quanto desconta?
  POST   /api/agendamentos                                   -> agenda (logado ou não), com cupom opcional

Conta (login):
  POST   /api/auth/cadastro    -> cria a conta e já entra
  POST   /api/auth/login       -> entra com telefone e senha
  POST   /api/auth/sair        -> sai (apaga o token)

Precisam de login (cabeçalho  Authorization: Bearer <token>):
  GET    /api/me                      -> dados do cliente
  PUT    /api/me                      -> muda nome e placa
  GET    /api/me/agendamentos         -> próximos agendamentos
  DELETE /api/me/agendamentos/{id}    -> cancela um agendamento

Documentação automática em http://localhost:8000/docs
"""

from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from . import admin, config, cupons, historico, horarios
from .auth import cliente_logado, cliente_opcional, criar_sessao, gerar_hash, senha_confere
from .db import get_db
from .horarios import horarios_livres
from .models import Agendamento, Cliente, Servico, Sessao
from .preparar_banco import preparar_banco
from .schemas import (
    AgendamentoIn,
    AgendamentoOut,
    CadastroIn,
    CupomAplicado,
    ClienteOut,
    DiaDisponivel,
    LoginIn,
    LojaOut,
    PerfilIn,
    ServicoOut,
    SessaoOut,
)


def agora():
    # Passa pelo módulo para os testes conseguirem "congelar" o relógio.
    return horarios.agora()


@asynccontextmanager
async def lifespan(_: FastAPI):
    preparar_banco()
    yield


app = FastAPI(title=config.NOME_DA_LOJA, lifespan=lifespan)

# O app no celular chama a API direto (não precisa de CORS), mas a versão web do
# Expo (porta 8081) e o site (porta 5173) rodam no navegador, que exige essa liberação.
# Liberamos qualquer porta do próprio computador (localhost), útil em desenvolvimento,
# e os sites do projeto no Render (https://lava-rapido-chumbim-1.onrender.com e parecidos).
app.include_router(admin.rotas)  # /api/admin/... (painel do administrador, veja admin.py)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?|https://lava-rapido-chumbim[a-z0-9-]*\.onrender\.com",
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Loja e horários
# ---------------------------------------------------------------------------
DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


_hora = horarios.texto_hora


def texto_funcionamento() -> str:
    """Monta 'Sexta, 18h30 às 22h · Sábado, 7h às 16h · ...' a partir de HORARIO_POR_DIA (config.py)."""
    if not config.HORARIO_POR_DIA:
        return "Fechado"
    partes = [
        f"{DIAS[dia].capitalize()}, {_hora(abre)} às {_hora(fecha)}"
        for dia, (abre, fecha) in sorted(config.HORARIO_POR_DIA.items())
    ]
    return " · ".join(partes)


def situacao_agora(db: Session) -> tuple[bool, str]:
    """(aberto?, texto curto) para o selo do topo do site. Ex.: "Aberto · até 22h" ou "Fechado · abre sex 18h30".
    Leva em conta os dias que o dono marcou no site (trabalho extra ou folga)."""
    agora = horarios.agora()
    hoje = horarios.expediente(db, agora.date())
    if hoje and hoje[0] <= agora.time() < hoje[1]:
        return True, f"Aberto agora · até {_hora(hoje[1])}"
    for n in range(15):  # próximo horário de abrir (hoje mais tarde ou nos próximos dias)
        dia = agora.date() + timedelta(days=n)
        horario = hoje if n == 0 else horarios.expediente(db, dia)
        if horario is None or (n == 0 and agora.time() >= horario[0]):
            continue
        quando = "hoje" if n == 0 else "amanhã" if n == 1 else DIAS[dia.weekday()][:3]
        if n >= 7:
            quando = dia.strftime("%d/%m")
        return False, f"Fechado · abre {quando} {_hora(horario[0])}"
    return False, "Fechado"


@app.get("/api/loja", response_model=LojaOut)
def dados_da_loja(db: Session = Depends(get_db)):
    aberto, situacao = situacao_agora(db)
    return LojaOut(
        nome=config.NOME_DA_LOJA,
        slogan=config.SLOGAN,
        funcionamento=texto_funcionamento(),
        pagamento=config.FORMAS_DE_PAGAMENTO,
        whatsapp="".join(c for c in config.WHATSAPP if c.isdigit()),
        pix=config.PIX_CHAVE.strip(),
        endereco=config.ENDERECO.strip(),
        capacidade=config.CAPACIDADE,
        aberto=aberto,
        situacao=situacao,
    )


@app.get("/api/servicos", response_model=list[ServicoOut])
def listar_servicos(db: Session = Depends(get_db)):
    return db.scalars(select(Servico).where(Servico.ativo).order_by(Servico.preco_centavos)).all()


def buscar_servico(db: Session, servico_id: int) -> Servico:
    servico = db.get(Servico, servico_id)
    if servico is None or not servico.ativo:
        raise HTTPException(status_code=404, detail="Serviço não encontrado")
    return servico


@app.get("/api/horarios")
def listar_horarios(servico_id: int, dia: date, db: Session = Depends(get_db)) -> list[str]:
    servico = buscar_servico(db, servico_id)
    return [h.isoformat() for h in horarios_livres(db, dia, servico)]


@app.get("/api/disponibilidade", response_model=list[DiaDisponivel])
def listar_disponibilidade(
    servico_id: int,
    inicio: date,
    dias: int = Query(default=14, ge=1, le=31),
    db: Session = Depends(get_db),
):
    """Quantos horários livres tem cada dia. O app usa isso para apagar os dias lotados."""
    servico = buscar_servico(db, servico_id)
    resultado = []
    for i in range(dias):
        dia = inicio + timedelta(days=i)
        resultado.append(DiaDisponivel(
            dia=dia,
            livres=len(horarios_livres(db, dia, servico)),
            fechado=horarios.expediente(db, dia) is None,
        ))
    return resultado


@app.get("/api/cupons/{codigo}", response_model=CupomAplicado)
def conferir_cupom(codigo: str, servico_id: int, cliente: Cliente | None = Depends(cliente_opcional),
                   db: Session = Depends(get_db)):
    """Mostra o desconto antes de agendar. Na hora de agendar, a API confere tudo de novo."""
    servico = buscar_servico(db, servico_id)
    cupom = cupons.validar(db, codigo, cliente.telefone if cliente else None)
    desconto = cupons.calcular_desconto(cupom, servico.preco_centavos)
    return CupomAplicado(codigo=cupom.codigo, descricao=cupons.descricao(cupom), desconto_centavos=desconto,
                         preco_final_centavos=servico.preco_centavos - desconto)


# ---------------------------------------------------------------------------
# Conta
# ---------------------------------------------------------------------------
@app.post("/api/auth/cadastro", response_model=SessaoOut, status_code=201)
def cadastrar(dados: CadastroIn, db: Session = Depends(get_db)):
    if db.scalar(select(Cliente.id).where(Cliente.telefone == dados.telefone)):
        raise HTTPException(status_code=409, detail="Já existe uma conta com esse telefone. Faça login.")
    cliente = Cliente(nome=dados.nome, telefone=dados.telefone, placa=dados.placa,
                      senha_hash=gerar_hash(dados.senha))
    db.add(cliente)
    db.flush()  # gera o id do cliente
    # Quem agendou sem cadastro e agora criou a conta: os agendamentos dele passam a aparecer nela.
    db.execute(
        update(Agendamento)
        .where(Agendamento.cliente_telefone == cliente.telefone, Agendamento.cliente_id.is_(None))
        .values(cliente_id=cliente.id)
    )
    db.commit()
    return SessaoOut(token=criar_sessao(db, cliente), cliente=cliente)


@app.post("/api/auth/login", response_model=SessaoOut)
def entrar(dados: LoginIn, db: Session = Depends(get_db)):
    cliente = db.scalar(select(Cliente).where(Cliente.telefone == dados.telefone))
    # Mesma mensagem para "telefone não existe" e "senha errada": não damos pistas a quem tenta adivinhar.
    if cliente is None or not senha_confere(dados.senha, cliente.senha_hash):
        raise HTTPException(status_code=401, detail="Telefone ou senha incorretos.")
    return SessaoOut(token=criar_sessao(db, cliente), cliente=cliente)


@app.post("/api/auth/sair", status_code=204)
def sair(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    if authorization and authorization.lower().startswith("bearer "):
        db.execute(delete(Sessao).where(Sessao.token == authorization[7:].strip()))
        db.commit()


@app.get("/api/me", response_model=ClienteOut)
def meus_dados(cliente: Cliente = Depends(cliente_logado)):
    return cliente


@app.put("/api/me", response_model=ClienteOut)
def atualizar_meus_dados(dados: PerfilIn, cliente: Cliente = Depends(cliente_logado),
                         db: Session = Depends(get_db)):
    cliente.nome, cliente.placa = dados.nome, dados.placa
    db.commit()
    return cliente


# ---------------------------------------------------------------------------
# Agendamentos
# ---------------------------------------------------------------------------
@app.get("/api/me/agendamentos", response_model=list[AgendamentoOut])
def meus_agendamentos(cliente: Cliente = Depends(cliente_logado), db: Session = Depends(get_db)):
    return db.scalars(
        select(Agendamento)
        .where(Agendamento.cliente_id == cliente.id, Agendamento.fim > agora())
        .order_by(Agendamento.inicio)
    ).all()


@app.delete("/api/me/agendamentos/{agendamento_id}", status_code=204)
def cancelar_agendamento(agendamento_id: int, cliente: Cliente = Depends(cliente_logado),
                         db: Session = Depends(get_db)):
    agendamento = db.get(Agendamento, agendamento_id)
    # Só o dono cancela. Para os outros, finge que não existe (não confirma que o id é válido).
    if agendamento is None or agendamento.cliente_id != cliente.id:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado")
    if agendamento.inicio <= agora():
        raise HTTPException(status_code=409, detail="Esse agendamento já começou")
    db.delete(agendamento)
    db.commit()


@app.post("/api/agendamentos", response_model=AgendamentoOut, status_code=201)
def criar_agendamento(dados: AgendamentoIn, cliente: Cliente | None = Depends(cliente_opcional),
                      db: Session = Depends(get_db)):
    servico = buscar_servico(db, dados.servico_id)
    inicio = dados.inicio.replace(tzinfo=None, second=0, microsecond=0)

    if cliente is not None:  # logado: os dados vêm da conta
        nome, telefone, placa = cliente.nome, cliente.telefone, dados.placa or cliente.placa
    elif dados.cliente_nome and dados.cliente_telefone and dados.placa:  # site, sem login
        nome, telefone, placa = dados.cliente_nome, dados.cliente_telefone, dados.placa
        # Se esse telefone já tem conta, o agendamento aparece nela também.
        cliente = db.scalar(select(Cliente).where(Cliente.telefone == telefone))
    else:
        raise HTTPException(status_code=422, detail="Informe nome, telefone e placa (ou entre na sua conta).")

    # Nunca confie no app: confere de novo se o horário ainda está livre.
    # A trava faz dois pedidos para o mesmo horário esperarem um pelo outro: só o primeiro consegue.
    horarios.travar_agenda(db)
    if inicio not in horarios_livres(db, inicio.date(), servico):
        raise HTTPException(status_code=409, detail="Esse horário acabou de ser reservado por outro cliente. Escolha outro.")

    cupom = cupons.validar(db, dados.cupom, telefone) if dados.cupom else None
    desconto = cupons.calcular_desconto(cupom, servico.preco_centavos) if cupom else 0

    agendamento = Agendamento(
        servico_id=servico.id,
        cliente_id=cliente.id if cliente else None,
        cliente_nome=nome,
        cliente_telefone=telefone,
        placa=placa,
        inicio=inicio,
        fim=inicio + timedelta(minutes=servico.duracao_minutos),
        preco_centavos=servico.preco_centavos - desconto,
        desconto_centavos=desconto,
        cupom_codigo=cupom.codigo if cupom else None,
        pagamento_previsto=dados.pagamento,
        criado_em=horarios.agora(),
        origem=dados.origem,
    )
    db.add(agendamento)
    db.flush()  # gera o id, para o histórico
    historico.registrar_criacao(db, agendamento)
    db.commit()
    db.refresh(agendamento)
    return agendamento
