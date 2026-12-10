// Formas de pagamento (no local). Usado na tela de agendar e no Painel.
import type { FormaPagamento } from './api'

export const PAGAMENTOS: { valor: FormaPagamento; texto: string; icone: string }[] = [
  { valor: 'pix', texto: 'Pix', icone: 'qr-code-outline' },
  { valor: 'dinheiro', texto: 'Dinheiro', icone: 'cash-outline' },
  { valor: 'cartao', texto: 'Cartão', icone: 'card-outline' },
]

export const nomeDoPagamento = (f: FormaPagamento | null | undefined) =>
  PAGAMENTOS.find((p) => p.valor === f)?.texto ?? ''
