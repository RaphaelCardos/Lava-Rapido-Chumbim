// Movimentos da página que valem para o site inteiro:
// 1) "Revelar": elementos com a classe .revelar sobem e aparecem quando entram na tela ao rolar.
// 2) "Brilho do mouse": em elementos com .brilho-mouse, uma luz segue o ponteiro (o CSS usa --mx e --my).
// Quem pediu ao sistema "reduzir movimento" vê tudo parado (o CSS cuida disso).

export function ligarMovimentos() {
  // 1) Revelar ao rolar
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) {
          e.target.classList.add('visivel')
          observador.unobserve(e.target)
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  const procurar = () => document.querySelectorAll('.revelar:not(.visivel)').forEach((el) => observador.observe(el))
  // As telas mudam sem recarregar a página: procura elementos novos sempre que o conteúdo muda.
  new MutationObserver(procurar).observe(document.body, { childList: true, subtree: true })
  procurar()

  // 2) Brilho seguindo o mouse
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return
      const alvo = (e.target as Element | null)?.closest?.('.brilho-mouse') as HTMLElement | null
      if (!alvo) return
      const caixa = alvo.getBoundingClientRect()
      alvo.style.setProperty('--mx', `${e.clientX - caixa.left}px`)
      alvo.style.setProperty('--my', `${e.clientY - caixa.top}px`)
    },
    { passive: true },
  )
}
