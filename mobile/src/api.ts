// Tudo que conversa com a API Python fica neste arquivo.
import Constants from 'expo-constants'
import { Platform } from 'react-native'

/**
 * Endereço da API.
 *
 * No celular, "localhost" é o próprio celular, e não o seu computador. Por isso:
 * 1. Se existir EXPO_PUBLIC_API_URL (arquivo mobile/.env), usa ele.
 * 2. Senão, pega o IP do computador que está rodando o `npx expo start`
 *    (o Expo Go já conhece esse IP) e troca a porta para 8000.
 * 3. Na web, usa o mesmo endereço da página.
 */
function descobrirEnderecoDaApi() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL
  const hostUri = Constants.expoConfig?.hostUri // ex.: "192.168.0.10:8081"
  if (Platform.OS !== 'web' && hostUri) return `http://${hostUri.split(':')[0]}:8000`
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `http://${window.location.hostname}:8000`
  return 'http://localhost:8000'
}

export const API_URL = descobrirEnderecoDaApi()

// "Tipos" descrevem o formato dos dados que a API devolve.
export interface Servico {
  id: number
  nome: string
  preco_centavos: number
  duracao_minutos: number
}

export interface DiaDisponivel {
  dia: string // "AAAA-MM-DD"
  livres: number
}

export interface NovoAgendamento {
  servico_id: number
  inicio: string // ex.: "2027-01-04T09:00:00"
  cliente_nome: string
  cliente_telefone: string
  placa: string
}

export interface Agendamento {
  id: number
  servico: Servico
  cliente_nome: string
  placa: string
  inicio: string
  fim: string
}

// Função genérica: faz a requisição e transforma erros da API em mensagens legíveis.
async function chamar<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  let resposta: Response
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      ...opcoes,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch {
    throw new Error(`Não consegui falar com o servidor (${API_URL}). Ele está ligado?`)
  }
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}))
    const erro = typeof corpo.detail === 'string' ? corpo.detail : 'Confira os dados e tente de novo.'
    throw new Error(erro)
  }
  if (resposta.status === 204) return undefined as T // "deu certo, sem conteúdo"
  return resposta.json()
}

const tel = (telefone: string) => encodeURIComponent(telefone)

export const listarServicos = () => chamar<Servico[]>('/api/servicos')

export const listarDisponibilidade = (servicoId: number, inicio: string, dias = 21) =>
  chamar<DiaDisponivel[]>(`/api/disponibilidade?servico_id=${servicoId}&inicio=${inicio}&dias=${dias}`)

export const listarHorarios = (servicoId: number, dia: string) =>
  chamar<string[]>(`/api/horarios?servico_id=${servicoId}&dia=${dia}`)

export const agendar = (dados: NovoAgendamento) =>
  chamar<Agendamento>('/api/agendamentos', { method: 'POST', body: JSON.stringify(dados) })

export const meusAgendamentos = (telefone: string) =>
  chamar<Agendamento[]>(`/api/agendamentos?telefone=${tel(telefone)}`)

export const cancelarAgendamento = (id: number, telefone: string) =>
  chamar<void>(`/api/agendamentos/${id}?telefone=${tel(telefone)}`, { method: 'DELETE' })
