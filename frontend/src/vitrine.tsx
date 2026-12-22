// Pedaços do visual "pit stop" (amarelo e laranja): marca, selo de aberto/fechado, herói com o carro
// neon, cartão de serviço, placa Mercosul, "Onde estamos" com mapa e o topo do site.
// As cores e os movimentos ficam no index.css (procure por "Pit stop").
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import type { Servico } from './api'
import { BotaoTema } from './componentes'
import { reais } from './formatar'
import { Icone } from './icones'
import { useLoja } from './loja'
import { itensDaDescricao, linkComoChegar, linkDoMapa, useServicos } from './servicos'

/** Hexágono "LJ" + nome da loja. */
export function Marca({ href = '#/' }: { href?: string }) {
  return (
    <a href={href} className="marca" aria-label="Lava Jato do Chumbinho, início">
      <span className="marca-hex" aria-hidden="true">
        LJ
      </span>
      <span className="marca-textos">
        <b>Lava Jato</b>
        <small>do Chumbinho</small>
      </span>
    </a>
  )
}

/** "● Aberto agora · até 22h" (verde) ou "● Fechado · abre sex 18h30" (vermelho). */
export function SeloLoja() {
  const loja = useLoja()
  if (!loja) return null
  return (
    <span className={`selo-loja ${loja.aberto ? 'aberto' : 'fechado'}`}>
      <span className="selo-loja-ponto" aria-hidden="true" />
      {loja.situacao}
    </span>
  )
}

/** Barra do topo: marca à esquerda; selo, botões e o que vier em children à direita. */
export function Topo({ inicio = '#/', children }: { inicio?: string; children?: ReactNode }) {
  return (
    <header className="topo">
      <div className="conteudo topo-linha">
        <Marca href={inicio} />
        <div className="topo-direita">
          <SeloLoja />
          {children}
          <BotaoTema />
        </div>
      </div>
    </header>
  )
}

/** Carro desenhado com linhas de neon. As rodas giram; o farol pisca de leve. */
export function CarroNeon() {
  return (
    <svg className="carro-neon" viewBox="0 0 580 200" role="img" aria-label="Desenho de um carro em neon">
      <g className="carro-corpo">
        <path
          pathLength={1}
          d="M18 150 L56 116 L152 92 L218 60 Q272 36 336 34 Q398 34 448 70 L494 80 Q544 90 556 108 L560 150"
        />
        <path pathLength={1} d="M18 150 H98 M184 150 H404 M490 150 H560" />
        <path pathLength={1} d="M226 80 Q276 54 318 50 L314 84 Z M330 50 Q384 52 430 84 L326 84 Z" className="carro-vidro" />
        <path pathLength={1} d="M548 100 L572 106" className="carro-farol" />
      </g>
      <defs>
        <linearGradient id="farol-luz">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="1" />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon className="carro-luz" points="572,104 670,80 670,130" />
      {[141, 447].map((x) => (
        <g key={x} transform={`translate(${x} 150)`}>
          <circle r="36" className="roda" />
          <circle r="16" className="roda-miolo" />
        </g>
      ))}
    </svg>
  )
}

/** Número que conta de 0 até o valor quando aparece (efeito de painel de corrida). */
function Contador({ valor }: { valor: number }) {
  const [mostrado, setMostrado] = useState(0)
  useEffect(() => {
    // Sem movimento: chega ao valor logo no primeiro quadro.
    const duracao = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 900
    let quadro = 0
    const inicio = performance.now()
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao)
      setMostrado(Math.round(valor * (1 - (1 - t) ** 3)))
      if (t < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [valor])
  return <b>{mostrado}</b>
}

/**
 * Herói do topo: título grande, números da loja e o carro neon.
 * Mexer o mouse faz o carro acompanhar de leve (o CSS usa --px e --py).
 */
export function Heroi({ etiqueta, subtitulo, children }: { etiqueta: string; subtitulo?: string; children?: ReactNode }) {
  const loja = useLoja()
  const servicos = useServicos()
  const ref = useRef<HTMLElement>(null)

  function mexer(e: React.PointerEvent) {
    const caixa = ref.current?.getBoundingClientRect()
    if (!caixa || e.pointerType !== 'mouse') return
    ref.current!.style.setProperty('--px', (((e.clientX - caixa.left) / caixa.width) * 2 - 1).toFixed(3))
    ref.current!.style.setProperty('--py', (((e.clientY - caixa.top) / caixa.height) * 2 - 1).toFixed(3))
  }

  const maisRapido = servicos?.length ? Math.min(...servicos.map((s) => s.duracao_minutos)) : 0
  const capacidade = loja?.capacidade ?? 1
  return (
    <section className="heroi" ref={ref} onPointerMove={mexer}>
      {/* Linhas de velocidade passando atrás de tudo */}
      <div className="heroi-linhas" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <div className="conteudo heroi-grade">
        <div className="heroi-textos">
          <span className="etiqueta">{etiqueta}</span>
          <h1 className="titulo-neon">
            Lava
            <br />
            Jato
          </h1>
          <p className="heroi-sub">{subtitulo ?? 'Escolha o serviço, reserve o box e chegue na hora. Sem fila.'}</p>
          {servicos && servicos.length > 0 && (
            <dl className="heroi-numeros">
              <div>
                <dd>
                  <Contador valor={servicos.length} />
                </dd>
                <dt>Serviços</dt>
              </div>
              <div>
                <dd>
                  <Contador valor={maisRapido} />
                </dd>
                <dt>Min o mais rápido</dt>
              </div>
              <div>
                <dd>
                  <Contador valor={capacidade} />
                </dd>
                <dt>{capacidade === 1 ? 'Carro por horário' : 'Boxes ao mesmo tempo'}</dt>
              </div>
            </dl>
          )}
          {children}
        </div>
        <div className="heroi-carro">
          <CarroNeon />
        </div>
      </div>
      <div className="quadriculado" aria-hidden="true" />
    </section>
  )
}

/** Título de cada etapa: "01  ESCOLHA O SERVIÇO". */
export function TituloEtapa({ numero, children }: { numero: number; children: ReactNode }) {
  return (
    <h2 className="titulo-etapa">
      <span>{String(numero).padStart(2, '0')}</span>
      {children}
    </h2>
  )
}

/** Cartão de serviço: nome, preço grande, o que inclui, tempo de box e nível (barrinhas). */
export function CartaoServico(props: {
  servico: Servico
  nivel: number
  duracaoMaxima: number
  ativo?: boolean
  onClick: () => void
  rotuloAcao?: string
}) {
  const s = props.servico
  const itens = itensDaDescricao(s.descricao)
  return (
    <button
      type="button"
      className={`cartao-servico brilho-mouse ${props.ativo ? 'ativo' : ''}`}
      aria-pressed={props.ativo}
      onClick={props.onClick}
    >
      <span className="cartao-servico-topo">
        <span className="cartao-servico-nome">
          <Icone nome={s.icone} tamanho={20} />
          {s.nome}
        </span>
        <span className="nivel" aria-label={`Nível ${props.nivel} de 3`}>
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= props.nivel ? 'cheio' : ''} />
          ))}
        </span>
      </span>
      <span className="cartao-servico-preco">{reais(s.preco_centavos)}</span>
      {itens.length > 0 && (
        <span className="cartao-servico-itens">
          {itens.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </span>
      )}
      <span className="cartao-servico-tempo">
        <Icone nome="time-outline" tamanho={13} /> {s.duracao_minutos} min de box
        {props.rotuloAcao && <b className="cartao-servico-acao">{props.rotuloAcao} →</b>}
      </span>
      <span className="barra-tempo">
        <i style={{ width: `${Math.round((s.duracao_minutos / props.duracaoMaxima) * 100)}%` }} />
      </span>
      {props.ativo && <span className="faixa-selecionado">Selecionado</span>}
    </button>
  )
}

/** Placa Mercosul (faixa azul "BRASIL"). */
export function PlacaBR({ placa, grande }: { placa: string; grande?: boolean }) {
  return (
    <span className={`placa-br ${grande ? 'grande' : ''}`} aria-label={`Placa ${placa}`}>
      <span className="placa-br-faixa">
        <span>Brasil</span>
        <i />
      </span>
      <b>{placa || 'ABC1D23'}</b>
    </span>
  )
}

/** "Onde estamos": endereço, horário, botão "Como chegar" e um mapa desenhado. Some sem ENDERECO. */
export function OndeEstamos() {
  const loja = useLoja()
  if (!loja?.endereco) return null
  return (
    <section className="onde revelar">
      <div className="onde-info">
        <span className="etiqueta">Onde estamos</span>
        <h2 className="titulo-italico">Local de atendimento</h2>
        <p className="onde-endereco">
          <Icone nome="location" tamanho={20} /> {loja.endereco}
        </p>
        <dl className="onde-lista">
          <div>
            <dt>Horário</dt>
            <dd>{loja.funcionamento}</dd>
          </div>
          <div>
            <dt>Atendimento</dt>
            <dd>{loja.capacidade === 1 ? '1 carro por horário, sem fila' : `${loja.capacidade} carros ao mesmo tempo`}</dd>
          </div>
          <div>
            <dt>Pagamento</dt>
            <dd>{loja.pagamento}</dd>
          </div>
        </dl>
        <a className="botao-pista" href={linkComoChegar(loja.endereco)} target="_blank" rel="noopener noreferrer">
          Como chegar <Icone nome="arrow-forward" tamanho={18} />
        </a>
      </div>
      <a className="onde-mapa" href={linkDoMapa(loja.nome, loja.endereco)} target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 540 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <pattern id="grade-mapa" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M60 0H0V60" className="mapa-grade" />
            </pattern>
          </defs>
          <rect width="540" height="300" fill="url(#grade-mapa)" />
          <rect x="54" y="92" width="76" height="82" className="mapa-predio" />
          <rect x="338" y="174" width="96" height="60" className="mapa-predio" />
          <path d="M0 52 L540 120" className="mapa-rua" />
          <path d="M162 0 L214 300" className="mapa-rua" />
          <path d="M0 232 C120 190 200 150 300 146 C380 142 440 110 540 70" className="mapa-avenida" />
          <path d="M0 232 C120 190 200 150 300 146 C380 142 440 110 540 70" className="mapa-faixa" />
          <circle cx="292" cy="146" r="46" className="mapa-pulso" />
          <g className="mapa-pino">
            <path d="M292 140 C270 112 262 100 262 86 a30 30 0 0 1 60 0 c0 14 -8 26 -30 54 Z" />
            <circle cx="292" cy="86" r="11" />
          </g>
        </svg>
        <span className="onde-mapa-botao">
          Abrir no Google Maps <Icone nome="open-outline" tamanho={14} />
        </span>
      </a>
    </section>
  )
}
