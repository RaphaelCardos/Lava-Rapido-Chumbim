// Sessão de login: quem é o cliente logado, e as ações de entrar, cadastrar e sair.
// O token fica no localStorage do navegador, assim a pessoa continua logada ao voltar ao site.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import * as api from './api'
import type { Cliente, Sessao } from './api'

const CHAVE_TOKEN = 'lavajato.token'
const CHAVE_CLIENTE = 'lavajato.cliente'

interface ValorDoContexto {
  carregado: boolean // false enquanto confere o login guardado
  cliente: Cliente | null // null = ninguém logado
  entrar: (telefone: string, senha: string) => Promise<void>
  cadastrar: (dados: { nome: string; telefone: string; placa: string; senha: string }) => Promise<void>
  sair: () => Promise<void>
  atualizarPerfil: (dados: { nome: string; placa: string }) => Promise<void>
}

const ContextoSessao = createContext<ValorDoContexto | null>(null)

function lerClienteGuardado(): Cliente | null {
  try {
    const texto = localStorage.getItem(CHAVE_CLIENTE)
    return texto ? (JSON.parse(texto) as Cliente) : null
  } catch {
    return null
  }
}

export function SessaoProvider({ children }: { children: ReactNode }) {
  const tokenGuardado = localStorage.getItem(CHAVE_TOKEN)
  if (tokenGuardado) api.definirToken(tokenGuardado)
  // Mostra quem estava logado na hora (sem esperar o servidor); depois confere com a API.
  const [cliente, setCliente] = useState<Cliente | null>(() => (tokenGuardado ? lerClienteGuardado() : null))
  const [carregado, setCarregado] = useState(!tokenGuardado)

  function guardar(sessao: Sessao) {
    api.definirToken(sessao.token)
    localStorage.setItem(CHAVE_TOKEN, sessao.token)
    localStorage.setItem(CHAVE_CLIENTE, JSON.stringify(sessao.cliente))
    setCliente(sessao.cliente)
  }

  function limpar() {
    api.definirToken(null)
    localStorage.removeItem(CHAVE_TOKEN)
    localStorage.removeItem(CHAVE_CLIENTE)
    setCliente(null)
  }

  useEffect(() => {
    api.quandoExpirar(limpar)
    if (!localStorage.getItem(CHAVE_TOKEN)) return
    // Se o token expirou, quandoExpirar limpa a sessão.
    api
      .meusDados()
      .then((atual) => {
        localStorage.setItem(CHAVE_CLIENTE, JSON.stringify(atual))
        setCliente(atual)
      })
      .catch(() => {})
      .finally(() => setCarregado(true))
  }, [])

  const valor: ValorDoContexto = {
    carregado,
    cliente,
    entrar: async (telefone, senha) => guardar(await api.entrar(telefone, senha)),
    cadastrar: async (dados) => guardar(await api.cadastrar(dados)),
    sair: async () => {
      await api.sair().catch(() => {})
      limpar()
    },
    atualizarPerfil: async (dados) => {
      const atual = await api.atualizarMeusDados(dados)
      localStorage.setItem(CHAVE_CLIENTE, JSON.stringify(atual))
      setCliente(atual)
    },
  }

  return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>
}

// eslint-disable-next-line react/only-export-components -- o hook mora junto do Provider de propósito
export function useSessao() {
  const valor = useContext(ContextoSessao)
  if (!valor) throw new Error('useSessao precisa estar dentro de <SessaoProvider>')
  return valor
}
