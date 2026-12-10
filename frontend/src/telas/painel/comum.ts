// Coisas usadas em mais de uma parte do painel.
export { PAGAMENTOS, nomeDoPagamento } from '../../pagamento'

/** Link para conversar com o cliente no WhatsApp (telefone guardado só com números, sem o 55). */
export const whatsDoCliente = (telefone: string, mensagem = '') =>
  `https://wa.me/55${telefone}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''}`
