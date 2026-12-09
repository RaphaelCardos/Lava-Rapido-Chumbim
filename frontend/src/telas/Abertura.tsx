// Abertura animada, no estilo da Netflix (a mesma do app):
//   tela preta -> o logo surge crescendo -> um brilho passa por cima -> o logo "voa" para a câmera.
// A animação em si está no index.css (procure por "Abertura"). Clicar ou apertar uma tecla pula.
import { useEffect } from 'react'

import { useLoja } from '../loja'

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
        <div className="abertura-logo">
          <img src="/logo-principal.jpg" alt="Lava Jato do Chumbinho" width={1200} height={684} />
          <span className="abertura-brilho" />
        </div>
        <span className="abertura-linha" />
      </div>
      <button type="button" className="abertura-pular" onClick={onFim}>
        Pular
      </button>
    </div>
  )
}
