// Tudo que conversa com a API Python fica neste arquivo (igual ao do app, em mobile/src/api.ts).
//
// Endereço da API:
// - No computador (npm run dev): fica vazio, e o Vite redireciona /api para http://localhost:8000
//   (veja vite.config.ts).
// - No Render: vem de VITE_API_URL (arquivo .env.production ou variável no painel).
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

// ---------------------------------------------------------------------------
// Tipos: o formato dos dados que a API devolve
// ---------------------------------------------------------------------------
export interface Loja {
  nome: string
  slogan: string
  funcionamento: string
  pagamento: string
  whatsapp: string // só números, ex.: "5511987654321" ("" = loja sem WhatsApp)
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
}

// ---------------------------------------------------------------------------
// Requisições
// ---------------------------------------------------------------------------

/** Erro da API com o código HTTP (ex.: 401 = precisa entrar de novo). */
export class ErroDaApi extends Error {
  status: number
  constructor(mensagem: string, status: number) {
    super(mensagem)
    this.status = status
  }
}

// O token de login fica aqui; sessao.tsx define ao entrar e apaga ao sair.
let token: string | null = null
let aoExpirar: (() => void) | null = null
export const definirToken = (novo: string | null) => {
  token = novo
}
/** Avisa quando a API disser que o login expirou (a sessão volta para a tela de entrar). */
export const quandoExpirar = (funcao: () => void) => {
  aoExpirar = funcao
}

/** Transforma o erro do FastAPI em uma mensagem legível. */
function mensagemDeErro(corpo: unknown): string {
  const detalhe = (corpo as { detail?: unknown })?.detail
  if (typeof detalhe === 'string') return detalhe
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
    throw new ErroDaApi('Não consegui falar com o servidor. Confira sua internet e tente de novo.', 0)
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
export const agendar = (dados: { servico_id: number; inicio: string; placa?: string }) =>
  chamar<Agendamento>('/api/agendamentos', json('POST', dados))
export const meusAgendamentos = () => chamar<Agendamento[]>('/api/me/agendamentos')
export const cancelarAgendamento = (id: number) => chamar<void>(`/api/me/agendamentos/${id}`, { method: 'DELETE' })
