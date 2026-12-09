// Cores do app, tiradas do logo "Lava Jato do Chumbinho".
// Mude aqui e o app inteiro acompanha.

export const cores = {
  // Do logo
  preto: '#000000', // fundo do logo
  azul: '#0c84e4', // faixas e contornos azuis
  ciano: '#18c3fa', // brilho da água: destaques, item escolhido, links
  gelo: '#99d1e6', // respingos de água: textos de apoio sobre fundo escuro
  azulProfundo: '#055482', // sombra azul: bordas de destaque
  prata: '#c5cdd3', // letreiro "CHUMBINHO"
  branco: '#f7fbfc',

  // Derivadas (para o app ficar legível)
  fundo: '#000000',
  superficie: '#0c1013', // cartões (o "quase preto" do logo)
  superficieAlta: '#141b22', // cartões em destaque / campos
  borda: '#1f2a35',
  botao: '#0b74c8', // o azul do logo um pouco mais escuro: texto branco fica legível (contraste 4,8)
  texto: '#f7fbfc',
  textoSuave: '#8b9bab',
  erro: '#ff6b5e',
} as const

export const raio = { pequeno: 10, medio: 16, grande: 24 }
export const espaco = 16
