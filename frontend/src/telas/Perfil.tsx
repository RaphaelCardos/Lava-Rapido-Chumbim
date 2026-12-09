// Perfil: nome e placa ficam salvos na conta. O telefone é o login, então não muda aqui.
import { useState, type FormEvent } from 'react'

import { Botao, Campo, MensagemErro, SeletorDeTema } from '../componentes'
import { limparPlaca, mascaraTelefone, nomeValido, placaValida } from '../formatar'
import { Icone } from '../icones'
import { navegar } from '../rotas'
import { useSessao } from '../sessao'

export function Perfil() {
  const { cliente, atualizarPerfil, sair } = useSessao()
  const [nome, setNome] = useState(cliente?.nome ?? '')
  const [placa, setPlaca] = useState(cliente?.placa ?? '')
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    setTentou(true)
    if (!nomeValido(nome) || !placaValida(placa)) return
    setErro('')
    setSalvando(true)
    try {
      await atualizarPerfil({ nome: nome.trim(), placa })
      setSalvo(true)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function sairDaConta() {
    if (!window.confirm('Sair da conta?\n\nVocê vai precisar entrar de novo com telefone e senha.')) return
    await sair()
    navegar('/entrar', true)
  }

  return (
    <main className="conteudo pilha-grande estreito">
      <div className="perfil-topo">
        <span className="avatar">{nome.trim().charAt(0).toUpperCase() || '?'}</span>
        <p className="suave">
          <Icone nome="call-outline" tamanho={14} /> {mascaraTelefone(cliente?.telefone ?? '')}
        </p>
      </div>

      <form onSubmit={salvar} noValidate className="pilha">
        {erro && <MensagemErro texto={erro} />}
        <div className="cartao pilha">
          <Campo
            rotulo="Nome"
            icone="person-outline"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value)
              setSalvo(false)
            }}
            erro={tentou && !nomeValido(nome) ? 'Informe seu nome.' : ''}
          />
          <Campo
            rotulo="Placa do carro"
            icone="car-outline"
            className="placa-input"
            value={placa}
            onChange={(e) => {
              setPlaca(limparPlaca(e.target.value))
              setSalvo(false)
            }}
            erro={tentou && !placaValida(placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
          />
        </div>
        <Botao tipo="submit" texto={salvo ? 'Salvo!' : 'Salvar'} icone={salvo ? 'checkmark' : 'save-outline'} carregando={salvando} />
      </form>
      <section className="pilha">
        <h2 className="titulo-secao">Aparência</h2>
        <SeletorDeTema />
        <p className="suave pequeno">"Automático" segue o tema claro/escuro do seu celular ou computador.</p>
      </section>

      <Botao texto="Sair da conta" variante="perigo" icone="log-out-outline" onClick={sairDaConta} />
    </main>
  )
}
