// Sessão de login: quem é o cliente logado, e as ações de entrar, cadastrar e sair.
// O token fica guardado no cofre do celular (SecureStore), assim a pessoa não precisa
// entrar de novo toda vez que abre o app.
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

import * as api from './api'
import type { Cliente, Sessao } from './api'

const CHAVE_TOKEN = 'lavajato.token'
const CHAVE_CLIENTE = 'lavajato.cliente'

// O SecureStore não existe na web; lá usamos o armazenamento comum do navegador.
const cofre = {
  ler: (chave: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(chave) : SecureStore.getItemAsync(chave)),
  gravar: (chave: string, valor: string) =>
    Platform.OS === 'web' ? AsyncStorage.setItem(chave, valor) : SecureStore.setItemAsync(chave, valor),
  apagar: (chave: string) =>
    Platform.OS === 'web' ? AsyncStorage.removeItem(chave) : SecureStore.deleteItemAsync(chave),
}

interface ValorDoContexto {
  carregado: boolean // false enquanto lê o cofre ao abrir o app
  cliente: Cliente | null // null = ninguém logado
  entrar: (telefone: string, senha: string) => Promise<void>
  cadastrar: (dados: { nome: string; telefone: string; placa: string; senha: string }) => Promise<void>
  sair: () => Promise<void>
  atualizarPerfil: (dados: { nome: string; placa: string }) => Promise<void>
}

const ContextoSessao = createContext<ValorDoContexto | null>(null)

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [carregado, setCarregado] = useState(false)
  const [cliente, setCliente] = useState<Cliente | null>(null)

  async function guardar(sessao: Sessao) {
    api.definirToken(sessao.token)
    setCliente(sessao.cliente)
    await cofre.gravar(CHAVE_TOKEN, sessao.token)
    await cofre.gravar(CHAVE_CLIENTE, JSON.stringify(sessao.cliente))
  }

  async function limpar() {
    api.definirToken(null)
    setCliente(null)
    await cofre.apagar(CHAVE_TOKEN).catch(() => {})
    await cofre.apagar(CHAVE_CLIENTE).catch(() => {})
  }

  // Ao abrir o app: tem token guardado? Então já entra direto.
  useEffect(() => {
    api.quandoExpirar(() => void limpar())
    ;(async () => {
      try {
        const token = await cofre.ler(CHAVE_TOKEN)
        if (!token) return
        api.definirToken(token)
        const guardado = await cofre.ler(CHAVE_CLIENTE)
        if (guardado) setCliente(JSON.parse(guardado)) // mostra na hora, mesmo sem internet
        // Confere com o servidor e pega os dados atualizados (se o token expirou, quandoExpirar limpa).
        const atual = await api.meusDados().catch(() => null)
        if (atual) {
          setCliente(atual)
          await cofre.gravar(CHAVE_CLIENTE, JSON.stringify(atual))
        }
      } finally {
        setCarregado(true)
      }
    })()
  }, [])

  const valor: ValorDoContexto = {
    carregado,
    cliente,
    entrar: async (telefone, senha) => guardar(await api.entrar(telefone, senha)),
    cadastrar: async (dados) => guardar(await api.cadastrar(dados)),
    sair: async () => {
      await api.sair().catch(() => {}) // mesmo sem internet, sai do celular
      await limpar()
    },
    atualizarPerfil: async (dados) => {
      const atual = await api.atualizarMeusDados(dados)
      setCliente(atual)
      await cofre.gravar(CHAVE_CLIENTE, JSON.stringify(atual))
    },
  }

  return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>
}

export function useSessao() {
  const valor = useContext(ContextoSessao)
  if (!valor) throw new Error('useSessao precisa estar dentro de <SessaoProvider>')
  return valor
}
