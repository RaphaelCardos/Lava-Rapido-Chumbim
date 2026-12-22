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
  pix: string // chave Pix da loja ("" = não mostra)
  endereco: string // "" = esconde "Onde estamos"
  capacidade: number // carros ao mesmo tempo
  aberto: boolean // aberto agora?
  situacao: string // ex.: "Aberto agora · até 22h"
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
  admin?: boolean // true = vê o Painel do administrador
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
// Sem login (visitante): manda também cliente_nome e cliente_telefone.
export const agendar = (dados: {
  servico_id: number
  inicio: string
  placa?: string
  cliente_nome?: string
  cliente_telefone?: string
  cupom?: string
  pagamento?: FormaPagamento
  origem?: 'site' | 'app'
}) =>
  chamar<Agendamento>('/api/agendamentos', json('POST', dados))
/** Confere o cupom antes de agendar (a API confere de novo na hora de agendar). */
export const conferirCupom = (codigo: string, servicoId: number) =>
  chamar<CupomAplicado>(`/api/cupons/${encodeURIComponent(codigo)}?servico_id=${servicoId}`)
export const meusAgendamentos = () => chamar<Agendamento[]>('/api/me/agendamentos')
export const cancelarAgendamento = (id: number) => chamar<void>(`/api/me/agendamentos/${id}`, { method: 'DELETE' })

// ---------------------------------------------------------------------------
// Painel do administrador (a API recusa com 403 quem não for administrador)
// ---------------------------------------------------------------------------
export type Status = 'agendado' | 'concluido' | 'faltou'
export type FormaPagamento = 'dinheiro' | 'pix' | 'cartao'

export interface ItemAgenda extends Agendamento {
  cliente_telefone: string
  criado_em: string | null // rastro: quando foi agendado
  origem: 'app' | 'site' | 'painel' | null
  historico: { quando: string; texto: string }[]
  status: Status
  forma_pagamento: FormaPagamento | null
  tem_conta: boolean
}

export interface LinhaFinanceiro {
  nome: string
  quantidade: number
  total_centavos: number
}

export interface Financeiro {
  recebido_centavos: number
  a_receber_centavos: number
  atendimentos: number
  ticket_medio_centavos: number
  faltas: number
  perdido_centavos: number
  sem_baixa: number
  descontos_centavos: number
  por_servico: LinhaFinanceiro[]
  por_pagamento: LinhaFinanceiro[]
  por_dia: LinhaFinanceiro[]
  por_cupom: LinhaFinanceiro[] // total = quanto cada cupom descontou
}

export interface ClienteResumo {
  nome: string
  telefone: string
  placa: string
  tem_conta: boolean
  agendamentos: number
  concluidos: number
  faltas: number
  gasto_centavos: number
  ultima_visita: string | null
  proximo: string | null
}

export interface ServicoAdmin extends Servico {
  ativo: boolean
}
export type ServicoAdminIn = Omit<ServicoAdmin, 'id'>

export interface CupomIn {
  codigo: string
  tipo: 'porcentagem' | 'valor'
  valor: number // porcentagem (1 a 100) ou centavos
  validade: string | null // "AAAA-MM-DD"
  limite_usos: number | null
  uma_vez_por_cliente: boolean
  ativo: boolean
}
export interface Cupom extends CupomIn {
  id: number
  descricao: string
  usos: number
}

/** Dia marcado pelo dono: trabalho extra (abre/fecha) ou folga (abre e fecha vazios). */
export interface DiaEspecial {
  dia: string // "AAAA-MM-DD"
  abre: string | null // "08:00:00"
  fecha: string | null
  normal: string // horário normal da semana nesse dia, ex.: "7h às 16h" ou "fechado"
}

export const admin = {
  agenda: (inicio: string, dias = 7) => chamar<ItemAgenda[]>(`/api/admin/agenda?inicio=${inicio}&dias=${dias}`),
  encaixar: (dados: {
    servico_id: number
    inicio: string
    cliente_nome: string
    cliente_telefone: string
    placa: string
    cupom?: string
  }) =>
    chamar<ItemAgenda>('/api/admin/agendamentos', json('POST', dados)),
  alterar: (
    id: number,
    dados: { servico_id: number; inicio: string; cliente_nome: string; cliente_telefone: string; placa: string },
  ) => chamar<ItemAgenda>(`/api/admin/agendamentos/${id}`, json('PUT', dados)),
  mudarStatus: (id: number, status: Status, forma_pagamento: FormaPagamento | null = null) =>
    chamar<ItemAgenda>(`/api/admin/agendamentos/${id}`, json('PATCH', { status, forma_pagamento })),
  cancelar: (id: number) => chamar<void>(`/api/admin/agendamentos/${id}`, { method: 'DELETE' }),
  financeiro: (inicio: string, fim: string) => chamar<Financeiro>(`/api/admin/financeiro?inicio=${inicio}&fim=${fim}`),
  clientes: () => chamar<ClienteResumo[]>('/api/admin/clientes'),
  agendamentosDoCliente: (telefone: string) =>
    chamar<ItemAgenda[]>(`/api/admin/clientes/${encodeURIComponent(telefone)}/agendamentos`),
  servicos: () => chamar<ServicoAdmin[]>('/api/admin/servicos'),
  criarServico: (dados: ServicoAdminIn) => chamar<ServicoAdmin>('/api/admin/servicos', json('POST', dados)),
  salvarServico: (id: number, dados: ServicoAdminIn) =>
    chamar<ServicoAdmin>(`/api/admin/servicos/${id}`, json('PUT', dados)),
  excluirServico: (id: number) => chamar<void>(`/api/admin/servicos/${id}`, { method: 'DELETE' }),
  cupons: () => chamar<Cupom[]>('/api/admin/cupons'),
  criarCupom: (dados: CupomIn) => chamar<Cupom>('/api/admin/cupons', json('POST', dados)),
  salvarCupom: (id: number, dados: CupomIn) => chamar<Cupom>(`/api/admin/cupons/${id}`, json('PUT', dados)),
  dias: () => chamar<DiaEspecial[]>('/api/admin/dias'),
  marcarDia: (dia: string, horario: { abre: string; fecha: string } | null) =>
    chamar<DiaEspecial>(`/api/admin/dias/${dia}`, json('PUT', horario ?? {})),
  desmarcarDia: (dia: string) => chamar<void>(`/api/admin/dias/${dia}`, { method: 'DELETE' }),
}

