// Tudo que conversa com a API Python fica neste arquivo.
// O Vite redireciona /api para http://localhost:8000 (veja vite.config.ts).

// "Tipos" descrevem o formato dos dados que a API devolve.
export interface Servico {
  id: number
  nome: string
  preco_centavos: number
  duracao_minutos: number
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
async function chamar<T>(url: string, opcoes?: RequestInit): Promise<T> {
  const resposta = await fetch(url, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json' },
  })
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}))
    const erro = typeof corpo.detail === 'string' ? corpo.detail : 'Confira os dados e tente de novo.'
    throw new Error(erro)
  }
  return resposta.json()
}

export const listarServicos = () => chamar<Servico[]>('/api/servicos')

export const listarHorarios = (servicoId: number, dia: string) =>
  chamar<string[]>(`/api/horarios?servico_id=${servicoId}&dia=${dia}`)

export const agendar = (dados: NovoAgendamento) =>
  chamar<Agendamento>('/api/agendamentos', { method: 'POST', body: JSON.stringify(dados) })
