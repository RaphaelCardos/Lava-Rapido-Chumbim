// Pedaços de tela reaproveitados em mais de um lugar.
import { useState, type InputHTMLAttributes, type ReactNode } from 'react'

import type { Agendamento } from './api'
import { AVISO_SERVIDOR_ACORDANDO, useDemorando } from './demora'
import { dataCurta, hora, reais } from './formatar'
import { Icone } from './icones'
import { useLoja } from './loja'
import { escolherTema, useTema, type PreferenciaTema } from './tema'

// Ano de agora (calculado quando o site abre).
const ANO = new Date().getFullYear()

/** Pé de todas as telas: faixa zebrada (amarelo e preto), horário da loja e direitos autorais. */
export function Rodape() {
  const loja = useLoja()
  return (
    <footer className="rodape">
      <div className="faixa-zebrada" aria-hidden="true" />
      {loja && (
        <p>
          {loja.nome} · {loja.funcionamento}
        </p>
      )}
      <p>© {ANO} Raphael Cardoso. Todos os direitos reservados.</p>
    </footer>
  )
}

export function Botao(props: {
  texto: string
  onClick?: () => void
  tipo?: 'button' | 'submit'
  carregando?: boolean
  desativado?: boolean
  variante?: 'principal' | 'contorno' | 'perigo'
  icone?: string
}) {
  return (
    <button
      type={props.tipo ?? 'button'}
      className={`botao botao-${props.variante ?? 'principal'}`}
      onClick={props.onClick}
      disabled={props.desativado || props.carregando}
      aria-busy={props.carregando}
    >
      {props.carregando ? (
        <span className="girando" aria-label="Carregando" />
      ) : (
        <>
          {props.icone && <Icone nome={props.icone} tamanho={18} />}
          {props.texto}
        </>
      )}
    </button>
  )
}

export function Campo({
  rotulo,
  erro,
  icone,
  senha,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; erro?: string; icone?: string; senha?: boolean }) {
  const [mostrarSenha, setMostrarSenha] = useState(false)
  return (
    <label className={`campo ${erro ? 'com-erro' : ''}`}>
      <span className="campo-rotulo">{rotulo}</span>
      <span className="campo-caixa">
        {icone && <Icone nome={icone} tamanho={18} />}
        <input type={senha && !mostrarSenha ? 'password' : 'text'} {...props} />
        {senha && (
          <button
            type="button"
            className="campo-olho"
            onClick={() => setMostrarSenha(!mostrarSenha)}
            aria-label={mostrarSenha ? 'Esconder senha' : 'Mostrar senha'}
          >
            <Icone nome={mostrarSenha ? 'eye-off-outline' : 'eye-outline'} />
          </button>
        )}
      </span>
      {erro && <small className="campo-erro">{erro}</small>}
    </label>
  )
}

/** Cartão de um agendamento (usado no Início e em Meus horários). */
export function CartaoAgendamento({ agendamento: a, destaque, children }: {
  agendamento: Agendamento
  destaque?: boolean
  children?: ReactNode
}) {
  return (
    <article className={`cartao-ag ${destaque ? 'destaque' : ''}`}>
      <div className="cartao-ag-data">
        <b>{hora(a.inicio)}</b>
        <span>{dataCurta(a.inicio.slice(0, 10))}</span>
      </div>
      <div className="cartao-ag-info">
        <h3>{a.servico.nome}</h3>
        <p className="suave">
          {hora(a.inicio)} às {hora(a.fim)} · {reais(a.preco_centavos)}
          {a.cupom_codigo && ` (cupom ${a.cupom_codigo})`}
        </p>
        <p className="cartao-ag-linha">
          <span className="placa">{a.placa}</span>
          <span className="suave">#{String(a.id).padStart(4, '0')}</span>
        </p>
        {children}
      </div>
    </article>
  )
}

export function Carregando({ texto }: { texto: string }) {
  const demorando = useDemorando(true)
  return (
    <p className="carregando" role="status">
      <span className="girando" />
      {demorando ? AVISO_SERVIDOR_ACORDANDO : texto}
    </p>
  )
}

export function MensagemErro({ texto, onTentarDeNovo }: { texto: string; onTentarDeNovo?: () => void }) {
  return (
    <p className="erro" role="alert">
      <Icone nome="alert-circle-outline" />
      <span>{texto}</span>
      {onTentarDeNovo && (
        <button type="button" className="link" onClick={onTentarDeNovo}>
          Tentar de novo
        </button>
      )}
    </p>
  )
}

const OPCOES_DE_TEMA: { valor: PreferenciaTema; texto: string; icone: string }[] = [
  { valor: 'escuro', texto: 'Escuro', icone: 'moon-outline' },
  { valor: 'claro', texto: 'Claro', icone: 'sunny-outline' },
  { valor: 'sistema', texto: 'Automático', icone: 'phone-portrait-outline' },
]

/** As três opções de tema lado a lado (usado no Perfil). */
export function SeletorDeTema() {
  const { preferencia } = useTema()
  return (
    <div className="seletor-tema" role="radiogroup" aria-label="Tema">
      {OPCOES_DE_TEMA.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          role="radio"
          aria-checked={preferencia === opcao.valor}
          onClick={() => escolherTema(opcao.valor)}
        >
          <Icone nome={opcao.icone} tamanho={18} />
          {opcao.texto}
        </button>
      ))}
    </div>
  )
}

/** Botão do topo: alterna direto entre claro e escuro. */
export function BotaoTema() {
  const { tema } = useTema()
  const proximo = tema === 'escuro' ? 'claro' : 'escuro'
  return (
    <button
      type="button"
      className="botao-tema"
      onClick={() => escolherTema(proximo)}
      aria-label={`Mudar para o tema ${proximo}`}
      title={`Tema ${proximo}`}
    >
      {/* key: o ícone "renasce" ao trocar, e o CSS faz ele girar */}
      <Icone key={tema} nome={tema === 'escuro' ? 'sunny-outline' : 'moon-outline'} tamanho={20} />
    </button>
  )
}

export function TituloSecao({ children }: { children: ReactNode }) {
  return <h2 className="titulo-secao">{children}</h2>
}

/** Link que abre a conversa com a loja no WhatsApp, já com a mensagem escrita. */
const linkWhatsApp = (numero: string, mensagem: string) =>
  `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`

/**
 * Botão "Falar no WhatsApp". O número vem da API (WHATSAPP em backend/app/config.py).
 * Se a loja não tiver número, o botão não aparece.
 * discreto = só um link pequeno.
 */
export function BotaoWhatsApp(props: { mensagem: string; texto?: string; discreto?: boolean }) {
  const loja = useLoja()
  if (!loja?.whatsapp) return null
  return (
    <a
      className={props.discreto ? 'whats-discreto' : 'botao botao-whats'}
      href={linkWhatsApp(loja.whatsapp, props.mensagem)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icone nome="logo-whatsapp" tamanho={props.discreto ? 18 : 20} />
      {props.texto ?? 'Falar no WhatsApp'}
    </a>
  )
}
