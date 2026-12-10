// Fundo animado do site inteiro: manchas de luz azul (como água) passando devagar
// e bolhas de sabão subindo. Só CSS (transform/opacity), então é leve.
// Fica atrás de tudo (z-index -1) e o leitor de tela ignora (aria-hidden).
import type { CSSProperties } from 'react'

// Cada bolha: posição (% da largura), tamanho (px), duração (s), atraso (s) e balanço lateral (px).
// Valores fixos (não aleatórios) para não mudar a cada redesenho.
const BOLHAS = [
  [4, 18, 19, 0, 14],
  [11, 34, 26, 7, -18],
  [19, 12, 16, 3, 10],
  [27, 24, 23, 12, -12],
  [35, 10, 15, 6, 8],
  [43, 40, 30, 2, 22],
  [52, 16, 18, 10, -10],
  [60, 28, 25, 4, 16],
  [68, 12, 17, 14, -8],
  [75, 36, 28, 8, -20],
  [83, 14, 19, 1, 12],
  [90, 22, 22, 11, -14],
  [96, 10, 16, 5, 6],
  [48, 20, 21, 16, 12],
]

export function FundoAnimado() {
  return (
    <div className="fundo-animado" aria-hidden="true">
      <span className="fundo-luz luz-1" />
      <span className="fundo-luz luz-2" />
      <span className="fundo-luz luz-3" />
      {BOLHAS.map(([x, tam, dur, atraso, balanco], i) => (
        <span
          key={i}
          className="bolha"
          style={
            {
              left: `${x}%`,
              width: tam,
              height: tam,
              animationDuration: `${dur}s, ${dur / 4}s`,
              animationDelay: `-${atraso}s, -${atraso}s`,
              '--balanco': `${balanco}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
