// Funções pequenas de formatação e validação (iguais às do app de celular, em mobile/src/formatar.ts).
// Os nomes de dias e meses ficam escritos aqui para o resultado ser igual em qualquer navegador.

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const SEMANA_LONGA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const doisDigitos = (n: number) => String(n).padStart(2, '0')

export const reais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`

/** "2027-01-04T09:00:00" -> "09:00" */
export const hora = (iso: string) => iso.slice(11, 16)

/** Date -> "AAAA-MM-DD" no fuso do celular. */
export const isoDoDia = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`

/** "AAAA-MM-DD" -> Date à meia-noite local. */
export const paraData = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export const diaDaSemanaCurto = (dia: string) => SEMANA[paraData(dia).getDay()]
export const mesCurto = (dia: string) => MESES[paraData(dia).getMonth()]

/** "2027-01-04" -> "Segunda-feira, 4 de janeiro" */
export const dataPorExtenso = (dia: string) => {
  const d = paraData(dia)
  return `${SEMANA_LONGA[d.getDay()]}, ${d.getDate()} de ${MESES_LONGOS[d.getMonth()]}`
}

/** "2027-01-04" -> "Hoje", "Amanhã" ou "Seg, 4 jan" */
export const dataCurta = (dia: string) => {
  const hoje = new Date()
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1)
  if (dia === isoDoDia(hoje)) return 'Hoje'
  if (dia === isoDoDia(amanha)) return 'Amanhã'
  const d = paraData(dia)
  return `${SEMANA[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]}`
}

/** Deixa o telefone no formato (11) 98765-4321 enquanto a pessoa digita. */
export function mascaraTelefone(valor: string) {
  const n = valor.replace(/\D/g, '').slice(0, 11)
  if (n.length <= 2) return n.length ? `(${n}` : ''
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
}

export const limparPlaca = (valor: string) => valor.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)

// Placa antiga (ABC1234) ou Mercosul (ABC1D23).
export const placaValida = (placa: string) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)
export const telefoneValido = (tel: string) => /^\(\d{2}\) \d{4,5}-\d{4}$/.test(tel)
export const nomeValido = (nome: string) => nome.trim().length >= 2
export const senhaValida = (senha: string) => senha.length >= 6

/** "Bom dia", "Boa tarde" ou "Boa noite", conforme a hora do celular. */
export function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** "2027-01-04" + 3 -> "2027-01-07" (também aceita número negativo). */
export const somarDias = (dia: string, dias: number) => {
  const d = paraData(dia)
  return isoDoDia(new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias))
}

/** Segunda-feira da semana do dia. */
export const inicioDaSemana = (dia: string) => somarDias(dia, -((paraData(dia).getDay() + 6) % 7))

/** "R$ 40,00" ou "40,5" -> 4050 centavos (null se não for um valor). */
export function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!limpo) return null
  const valor = Math.round(Number(limpo) * 100)
  return Number.isFinite(valor) && valor >= 0 ? valor : null
}
