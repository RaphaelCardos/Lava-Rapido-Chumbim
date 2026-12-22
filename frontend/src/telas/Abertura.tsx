// Abertura animada, estilo "largada": o carro neon se desenha, os faróis acendem,
// o nome aparece e tudo "acelera" para fora da tela.
// A animação em si está no index.css (procure por "Abertura"). Clicar ou apertar uma tecla pula.
import { useEffect } from 'react'

import { useLoja } from '../loja'
import { CarroNeon } from '../vitrine'

const DURACAO_MS = 2900

export function Abertura({ onFim }: { onFim: () => void }) {
  // Já pede os dados da loja: isso "acorda" a API no Render enquanto a animação roda.
  useLoja()

  useEffect(() => {
    // Quem pediu ao sistema "reduzir movimento" não vê a animação.
    const semAnimacao = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(onFim, semAnimacao ? 0 : DURACAO_MS)
    window.addEventListener('keydown', onFim)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onFim)
    }
  }, [onFim])

  return (
    <div className="abertura" onClick={onFim} role="presentation">
      <div className="abertura-palco">
        <CarroNeon />
        <p className="abertura-nome titulo-neon">Lava Jato</p>
        <span className="abertura-linha" />
      </div>
      <button type="button" className="abertura-pular" onClick={onFim}>
        Pular
      </button>
    </div>
  )
}
