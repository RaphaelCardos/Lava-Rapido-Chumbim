// Os dados do cliente (nome, telefone, placa) ficam salvos no próprio celular.
// Assim, do segundo agendamento em diante, é só escolher o horário e confirmar.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { nomeValido, placaValida, telefoneValido } from './formatar'

export interface Perfil {
  nome: string
  telefone: string // já com máscara: (11) 98765-4321
  placa: string
}

const CHAVE = 'lavajato:perfil'
const VAZIO: Perfil = { nome: '', telefone: '', placa: '' }

export const perfilCompleto = (p: Perfil) => nomeValido(p.nome) && telefoneValido(p.telefone) && placaValida(p.placa)

interface ValorDoContexto {
  perfil: Perfil
  salvar: (p: Perfil) => Promise<void>
}

// "Contexto" = um jeito de várias telas lerem o mesmo dado sem passar de mão em mão.
const ContextoPerfil = createContext<ValorDoContexto | null>(null)

export function PerfilProvider({ children }: { children: ReactNode }) {
  const [perfil, setPerfil] = useState<Perfil>(VAZIO)
  const [carregado, setCarregado] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((texto) => texto && setPerfil({ ...VAZIO, ...JSON.parse(texto) }))
      .catch(() => {}) // se falhar, só começa com o perfil vazio
      .finally(() => setCarregado(true))
  }, [])

  async function salvar(novo: Perfil) {
    const limpo = { ...novo, nome: novo.nome.trim() }
    setPerfil(limpo)
    await AsyncStorage.setItem(CHAVE, JSON.stringify(limpo))
  }

  // Só mostra as telas depois de ler o perfil (leva milissegundos).
  // Assim nenhuma tela começa com os campos vazios e depois "pula".
  if (!carregado) return null
  return <ContextoPerfil.Provider value={{ perfil, salvar }}>{children}</ContextoPerfil.Provider>
}

export function usePerfil() {
  const valor = useContext(ContextoPerfil)
  if (!valor) throw new Error('usePerfil precisa estar dentro de <PerfilProvider>')
  return valor
}
