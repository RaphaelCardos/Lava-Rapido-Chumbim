"""Login: senhas guardadas com segurança e "tokens" de sessão.

Como funciona:
1. No cadastro, a senha passa por uma função de hash (scrypt) com um "sal" aleatório.
   No banco fica só o resultado; nem nós conseguimos ver a senha original.
2. No login, refazemos o hash da senha digitada e comparamos.
3. Deu certo: criamos um token aleatório e devolvemos ao app. O app guarda e manda em toda
   requisição no cabeçalho  Authorization: Bearer <token>.
4. Sair = apagar o token do banco.
"""

import hashlib
import hmac
import secrets

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .config import telefones_admin
from .db import get_db
from .models import Cliente, Sessao

# Parâmetros do scrypt (custo). Valores recomendados para senhas interativas.
_N, _R, _P = 2**14, 8, 1


def gerar_hash(senha: str) -> str:
    sal = secrets.token_bytes(16)
    resultado = hashlib.scrypt(senha.encode(), salt=sal, n=_N, r=_R, p=_P)
    return f"scrypt${sal.hex()}${resultado.hex()}"


def senha_confere(senha: str, guardado: str) -> bool:
    try:
        _, sal_hex, hash_hex = guardado.split("$")
    except ValueError:
        return False
    resultado = hashlib.scrypt(senha.encode(), salt=bytes.fromhex(sal_hex), n=_N, r=_R, p=_P)
    # compare_digest compara em tempo constante (não "vaza" quantos caracteres acertou)
    return hmac.compare_digest(resultado.hex(), hash_hex)


def criar_sessao(db: Session, cliente: Cliente) -> str:
    token = secrets.token_urlsafe(32)
    db.add(Sessao(token=token, cliente_id=cliente.id))
    db.commit()
    return token


def _token_do_cabecalho(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def cliente_opcional(
    authorization: str | None = Header(default=None), db: Session = Depends(get_db)
) -> Cliente | None:
    """Devolve o cliente logado, ou None se a requisição veio sem login."""
    token = _token_do_cabecalho(authorization)
    if token is None:
        return None
    sessao = db.get(Sessao, token)
    if sessao is None:
        raise HTTPException(status_code=401, detail="Sua sessão expirou. Entre de novo.")
    return sessao.cliente


def cliente_logado(cliente: Cliente | None = Depends(cliente_opcional)) -> Cliente:
    """Para rotas que exigem login (use com Depends)."""
    if cliente is None:
        raise HTTPException(status_code=401, detail="Entre na sua conta para continuar.")
    return cliente


def admin_logado(cliente: Cliente = Depends(cliente_logado)) -> Cliente:
    """Para as rotas do painel: só o administrador passa."""
    if cliente.telefone not in telefones_admin():
        raise HTTPException(status_code=403, detail="Área só para o administrador.")
    return cliente
