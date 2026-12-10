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

// ---------------------------------------------------------------------------
// Tipos: o formato dos dados que a API devolve
// ---------------------------------------------------------------------------
export interface Loja {
  nome: string
  slogan: string
  funcionamento: string // ex.: "Segunda a sábado, das 8h às 18h"
  pagamento: string
  whatsapp: string // só números, ex.: "5511987654321" ("" = loja sem WhatsApp)
  pix: string // chave Pix da loja ("" = não mostra)
}

export interface Servico {
  id: number
  nome: string
  preco_centavos: number
  duracao_minutos: number
  descricao: string
  icone: string // nome de um ícone do Ionicons
}

export interface DiaDisponivel {
  dia: string // "AAAA-MM-DD"
  livres: number
  fechado: boolean
}

export interface Cliente {
  id: number
  nome: string
  telefone: string // só números
  placa: string
}

export interface Sessao {
  token: string
  cliente: Cliente
}

export interface Agendamento {
  id: number
  servico: Servico
  cliente_nome: string
  placa: string
  inicio: string
  fim: string
  preco_centavos: number // valor a pagar (já com o desconto do cupom)
  desconto_centavos: number
  cupom_codigo: string | null
  pagamento_previsto: FormaPagamento | null // como o cliente disse que vai pagar
}

export interface CupomAplicado {
  codigo: string
  descricao: string // ex.: "10% de desconto"
  desconto_centavos: number
  preco_final_centavos: number
}

// ---------------------------------------------------------------------------
// Requisições
// ---------------------------------------------------------------------------

/** Erro da API com o código HTTP (ex.: 401 = precisa entrar de novo). */
export class ErroDaApi extends Error {
  constructor(mensagem: string, public status: number) {
    super(mensagem)
  }
}

// O token de login fica aqui; o arquivo sessao.tsx define ele ao entrar e apaga ao sair.
let token: string | null = null
let aoExpirar: (() => void) | null = null
export const definirToken = (novo: string | null) => (token = novo)
/** Avisa quando a API disser que o login expirou (a sessão volta para a tela de entrar). */
export const quandoExpirar = (funcao: () => void) => (aoExpirar = funcao)

/** Transforma o erro do FastAPI em uma mensagem legível. */
function mensagemDeErro(corpo: unknown): string {
  const detalhe = (corpo as { detail?: unknown })?.detail
  if (typeof detalhe === 'string') return detalhe
  // Erro de validação (422): lista de problemas. Mostra o primeiro, sem o "Value error, ".
  if (Array.isArray(detalhe) && typeof detalhe[0]?.msg === 'string') {
    return detalhe[0].msg.replace(/^Value error, /, '')
  }
  return 'Confira os dados e tente de novo.'
}

async function chamar<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  let resposta: Response
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      ...opcoes,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
  } catch {
    throw new ErroDaApi(`Não consegui falar com o servidor (${API_URL}). Ele está ligado?`, 0)
  }
  if (!resposta.ok) {
    const erro = new ErroDaApi(mensagemDeErro(await resposta.json().catch(() => ({}))), resposta.status)
    if (resposta.status === 401 && token) aoExpirar?.()
    throw erro
  }
  if (resposta.status === 204) return undefined as T // "deu certo, sem conteúdo"
  return resposta.json()
}

const json = (metodo: string, corpo: unknown): RequestInit => ({ method: metodo, body: JSON.stringify(corpo) })

// Loja e serviços (públicos)
export const buscarLoja = () => chamar<Loja>('/api/loja')
export const listarServicos = () => chamar<Servico[]>('/api/servicos')
export const listarDisponibilidade = (servicoId: number, inicio: string, dias = 21) =>
  chamar<DiaDisponivel[]>(`/api/disponibilidade?servico_id=${servicoId}&inicio=${inicio}&dias=${dias}`)
export const listarHorarios = (servicoId: number, dia: string) =>
  chamar<string[]>(`/api/horarios?servico_id=${servicoId}&dia=${dia}`)

// Conta
export const cadastrar = (dados: { nome: string; telefone: string; placa: string; senha: string }) =>
  chamar<Sessao>('/api/auth/cadastro', json('POST', dados))
export const entrar = (telefone: string, senha: string) =>
  chamar<Sessao>('/api/auth/login', json('POST', { telefone, senha }))
export const sair = () => chamar<void>('/api/auth/sair', { method: 'POST' })
export const meusDados = () => chamar<Cliente>('/api/me')
export const atualizarMeusDados = (dados: { nome: string; placa: string }) =>
  chamar<Cliente>('/api/me', json('PUT', dados))

// Agendamentos (precisam de login)
export type FormaPagamento = 'pix' | 'dinheiro' | 'cartao'

export const agendar = (dados: {
  servico_id: number
  inicio: string
  placa?: string
  cupom?: string
  pagamento?: FormaPagamento
  origem?: 'app'
}) =>
  chamar<Agendamento>('/api/agendamentos', json('POST', dados))
/** Confere o cupom antes de agendar (a API confere de novo na hora de agendar). */
export const conferirCupom = (codigo: string, servicoId: number) =>
  chamar<CupomAplicado>(`/api/cupons/${encodeURIComponent(codigo)}?servico_id=${servicoId}`)
export const meusAgendamentos = () => chamar<Agendamento[]>('/api/me/agendamentos')
export const cancelarAgendamento = (id: number) => chamar<void>(`/api/me/agendamentos/${id}`, { method: 'DELETE' })
