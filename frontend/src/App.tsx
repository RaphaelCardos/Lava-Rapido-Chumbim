// O site inteiro: abertura -> (sem login) vitrine para agendar sem cadastro, entrar ou criar conta
// -> (com login) início, agendar,
// meus horários e perfil. É o mesmo fluxo do app de celular (pasta mobile/).
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { Rodape } from './componentes'
import { Icone } from './icones'
import { navegar, useRota } from './rotas'
import { useSessao } from './sessao'
import { Abertura } from './telas/Abertura'
import { Agendar } from './telas/Agendar'
import { Entrar } from './telas/Entrar'
import { Inicio } from './telas/Inicio'
import { MeusHorarios } from './telas/MeusHorarios'
import { Perfil } from './telas/Perfil'
import { Painel } from './telas/painel/Painel'
import { Heroi, OndeEstamos, Topo } from './vitrine'

// A abertura aparece uma vez por visita (não a cada recarregar a página).
const CHAVE_ABERTURA = 'lavajato.abertura-vista'

const ABAS = [
  { caminho: '/inicio', texto: 'Início', icone: 'home' },
  { caminho: '/horarios', texto: 'Meus horários', icone: 'calendar' },
  { caminho: '/perfil', texto: 'Perfil', icone: 'person-circle' },
]
// Só para o administrador (a API também confere: quem não é admin recebe "acesso negado").
const ABA_PAINEL = { caminho: '/painel', texto: 'Painel', icone: 'briefcase' }

/** Troca de endereço logo depois de desenhar (sem deixar a tela atual no histórico). */
function Redirecionar({ para }: { para: string }) {
  useEffect(() => navegar(para, true), [para])
  return <div className="tela-preta" />
}

export default function App() {
  const { carregado, cliente } = useSessao()
  const rota = useRota()
  const [mostrarAbertura, setMostrarAbertura] = useState(() => !sessionStorage.getItem(CHAVE_ABERTURA))

  const fimDaAbertura = useCallback(() => {
    sessionStorage.setItem(CHAVE_ABERTURA, '1')
    setMostrarAbertura(false)
  }, [])

  if (mostrarAbertura) return <Abertura onFim={fimDaAbertura} />
  if (!carregado) return <div className="tela-preta" />

  // Sem login: a vitrine (herói + agendar sem cadastro + onde estamos), entrar ou criar conta.
  if (!cliente) {
    if (rota.caminho === '/entrar' || rota.caminho === '/cadastro')
      return <Entrar modo={rota.caminho === '/cadastro' ? 'cadastro' : 'entrar'} />
    if (rota.caminho !== '/agendar') return <Redirecionar para="/agendar" />
    return (
      <div className="app sem-abas">
        <Topo inicio="#/agendar">
          <a href="#/entrar" className="topo-entrar">
            Entrar
          </a>
        </Topo>
        <Heroi etiqueta="Pit stop para o seu carro" />
        <main className="conteudo vitrine-corpo">
          <Agendar key={rota.params.toString()} servicoInicial={rota.params.get('servico')} />
          <OndeEstamos />
        </main>
        <Rodape />
      </div>
    )
  }

  // Com login: telas de entrar/criar conta (ou endereço desconhecido) levam ao início.
  const telas: Record<string, () => ReactNode> = {
    '/inicio': () => <Inicio />,
    '/agendar': () => (
      <main className="conteudo pilha-grande">
        <div className="titulo-pagina">
          <span className="etiqueta">Reserva de box</span>
          <h1 className="titulo-italico">Agendar lavagem</h1>
        </div>
        <Agendar key={rota.params.toString()} servicoInicial={rota.params.get('servico')} />
      </main>
    ),
    '/horarios': () => <MeusHorarios />,
    '/perfil': () => <Perfil />,
    ...(cliente.admin ? { '/painel': () => <Painel aba={rota.params.get('aba')} /> } : {}),
  }
  const abas = cliente.admin ? [ABA_PAINEL, ...ABAS] : ABAS
  const tela = telas[rota.caminho]
  if (!tela) return <Redirecionar para="/inicio" />

  return (
    <div className="app">
      <Topo inicio="#/inicio">
        <nav className="topo-menu" aria-label="Menu principal">
          {abas.map((aba) => (
            <a key={aba.caminho} href={`#${aba.caminho}`} aria-current={rota.caminho === aba.caminho ? 'page' : undefined}>
              {aba.texto}
            </a>
          ))}
          <a href="#/agendar" className="topo-agendar">
            Agendar
          </a>
        </nav>
      </Topo>

      {tela()}
      <Rodape />

      {/* No celular: abas fixas embaixo, como no app */}
      <nav className="abas" aria-label="Abas">
        {abas.map((aba) => (
          <a key={aba.caminho} href={`#${aba.caminho}`} aria-current={rota.caminho === aba.caminho ? 'page' : undefined}>
            <Icone nome={aba.icone} tamanho={24} />
            <span>{aba.texto}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}
