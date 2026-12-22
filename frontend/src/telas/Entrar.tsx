// Login (telefone + senha) e Criar conta, numa tela só com duas "abas".
import { useState, type FormEvent } from 'react'

import { Botao, BotaoWhatsApp, Campo, MensagemErro, Rodape } from '../componentes'
import { AVISO_SERVIDOR_ACORDANDO, useDemorando } from '../demora'
import {
  limparPlaca,
  mascaraTelefone,
  nomeValido,
  placaValida,
  senhaValida,
  telefoneValido,
} from '../formatar'
import { useLoja } from '../loja'
import { navegar } from '../rotas'
import { useSessao } from '../sessao'
import { CarroNeon, Topo } from '../vitrine'

export function Entrar({ modo }: { modo: 'entrar' | 'cadastro' }) {
  const { entrar, cadastrar } = useSessao()
  const loja = useLoja()
  const [dados, setDados] = useState({ nome: '', telefone: '', placa: '', senha: '' })
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const demorando = useDemorando(enviando)
  const cadastro = modo === 'cadastro'

  const erros = {
    nome: tentou && cadastro && !nomeValido(dados.nome) ? 'Informe seu nome.' : '',
    telefone: tentou && !telefoneValido(dados.telefone) ? 'Ex.: (11) 98765-4321' : '',
    placa: tentou && cadastro && !placaValida(dados.placa) ? 'Use ABC1234 ou ABC1D23.' : '',
    senha: tentou && !senhaValida(dados.senha) ? 'A senha tem pelo menos 6 caracteres.' : '',
  }

  function trocarModo(novo: 'entrar' | 'cadastro') {
    setTentou(false)
    setErro('')
    navegar(novo === 'cadastro' ? '/cadastro' : '/entrar', true)
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault() // impede o navegador de recarregar a página
    setTentou(true)
    if (!telefoneValido(dados.telefone) || !senhaValida(dados.senha)) return
    if (cadastro && (!nomeValido(dados.nome) || !placaValida(dados.placa))) return
    setErro('')
    setEnviando(true)
    try {
      if (cadastro) await cadastrar({ ...dados, nome: dados.nome.trim() })
      else await entrar(dados.telefone, dados.senha)
      navegar('/inicio', true)
    } catch (e) {
      setErro((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <div className="app sem-abas">
      <Topo inicio="#/agendar">
        <a href="#/agendar" className="topo-entrar">
          Agendar
        </a>
      </Topo>
      <main className="conteudo tela-entrar">
        <div className="entrar-lado">
          <span className="etiqueta">Pit stop para o seu carro</span>
          <h1 className="titulo-neon">
            Lava
            <br />
            Jato
          </h1>
          {loja && <p className="heroi-sub">{loja.funcionamento}</p>}
          <CarroNeon />
        </div>
        <div className="box-reserva entrar-caixa revelar">
          <span className="parafuso esquerdo" aria-hidden="true" />
          <span className="parafuso direito" aria-hidden="true" />

        <div className="entrar-abas" role="tablist">
          <button type="button" role="tab" aria-selected={!cadastro} onClick={() => trocarModo('entrar')}>
            Entrar
          </button>
          <button type="button" role="tab" aria-selected={cadastro} onClick={() => trocarModo('cadastro')}>
            Criar conta
          </button>
        </div>

        <p className="suave">
          {cadastro ? 'Leva menos de um minuto. Depois é só escolher o horário.' : 'Agende sua lavagem em poucos cliques.'}
        </p>

        <form onSubmit={enviar} noValidate className="pilha">
          {erro && <MensagemErro texto={erro} />}
          {cadastro && (
            <Campo
              rotulo="Nome"
              icone="person-outline"
              placeholder="Como podemos te chamar?"
              autoComplete="name"
              value={dados.nome}
              onChange={(e) => setDados({ ...dados, nome: e.target.value })}
              erro={erros.nome}
            />
          )}
          <Campo
            rotulo="Telefone / WhatsApp"
            icone="call-outline"
            placeholder="(11) 98765-4321"
            inputMode="tel"
            autoComplete="tel"
            value={dados.telefone}
            onChange={(e) => setDados({ ...dados, telefone: mascaraTelefone(e.target.value) })}
            erro={erros.telefone}
          />
          {cadastro && (
            <Campo
              rotulo="Placa do carro"
              icone="car-outline"
              placeholder="ABC1D23"
              className="placa-input"
              value={dados.placa}
              onChange={(e) => setDados({ ...dados, placa: limparPlaca(e.target.value) })}
              erro={erros.placa}
            />
          )}
          <Campo
            rotulo="Senha"
            icone="lock-closed-outline"
            placeholder={cadastro ? 'Mínimo de 6 caracteres' : 'Sua senha'}
            senha
            autoComplete={cadastro ? 'new-password' : 'current-password'}
            value={dados.senha}
            onChange={(e) => setDados({ ...dados, senha: e.target.value })}
            erro={erros.senha}
          />
          <Botao
            tipo="submit"
            texto={cadastro ? 'Criar conta' : 'Entrar'}
            icone={cadastro ? 'checkmark-circle-outline' : 'log-in-outline'}
            carregando={enviando}
          />
          {demorando && <p className="aviso">{AVISO_SERVIDOR_ACORDANDO}</p>}
        </form>
        <div className="ou">
          <span>ou</span>
        </div>
        <Botao texto="Agendar sem cadastro" icone="calendar-outline" variante="contorno" onClick={() => navegar('/agendar')} />
        <BotaoWhatsApp discreto texto="Dúvidas? Fale com a gente no WhatsApp" mensagem="Olá! Tenho uma dúvida sobre o lava jato." />
        </div>
      </main>
      <Rodape />
    </div>
  )
}
