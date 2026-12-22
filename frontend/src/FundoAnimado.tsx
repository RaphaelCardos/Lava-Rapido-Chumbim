// Fundo do site inteiro: listras diagonais (como piso de oficina) andando bem devagar
// e alguns riscos de luz amarela passando, como faróis numa pista.
// Só CSS (transform/opacity), então é leve. Fica atrás de tudo e o leitor de tela ignora.
import type { CSSProperties } from 'react'

// Cada risco: altura na tela (%), duração (s), atraso (s) e largura (px). Valores fixos.
const RISCOS = [
  [14, 7, 0, 180],
  [31, 9, 3, 120],
  [48, 6, 5, 220],
  [63, 10, 1, 140],
  [79, 8, 6, 200],
  [91, 11, 2.5, 110],
]

export function FundoAnimado() {
  return (
    <div className="fundo-animado" aria-hidden="true">
      <span className="fundo-listras" />
      <span className="fundo-luz" />
      {RISCOS.map(([y, dur, atraso, largura], i) => (
        <span
          key={i}
          className="risco"
          style={{ top: `${y}%`, width: largura, animationDuration: `${dur}s`, animationDelay: `-${atraso}s` } as CSSProperties}
        />
      ))}
    </div>
  )
}
