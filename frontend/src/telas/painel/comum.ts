// Coisas usadas em mais de uma parte do painel.
import type { FormaPagamento } from '../../api'

export const PAGAMENTOS: { valor: FormaPagamento; texto: string }[] = [
  { valor: 'pix', texto: 'Pix' },
  { valor: 'dinheiro', texto: 'Dinheiro' },
  { valor: 'cartao', texto: 'Cartão' },
]

/** Link para conversar com o cliente no WhatsApp (telefone guardado só com números, sem o 55). */
export const whatsDoCliente = (telefone: string, mensagem = '') =>
  `https://wa.me/55${telefone}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''}`
