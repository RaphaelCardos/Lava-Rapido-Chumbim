// O site inteiro: abertura -> (sem login) entrar/criar conta -> (com login) início, agendar,
// meus horários e perfil. É o mesmo fluxo do app de celular (pasta mobile/).
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { BotaoTema, Rodape } from './componentes'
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

  // Sem login: entrar, criar conta ou agendar sem cadastro.
  if (!cliente) {
    if (rota.caminho === '/agendar')
      return (
        <div className="app sem-abas">
          <header className="topo">
            <div className="conteudo topo-linha">
              <a href="#/entrar" className="topo-logo" aria-label="Voltar para o login">
                <img src="/logo-principal.jpg" alt="Lava Jato do Chumbinho" width={1200} height={684} />
              </a>
              <a href="#/entrar" className="topo-entrar">
                Entrar
              </a>
            </div>
          </header>
          <Agendar key={rota.params.toString()} servicoInicial={rota.params.get('servico')} />
          <Rodape />
        </div>
      )
    if (rota.caminho !== '/entrar' && rota.caminho !== '/cadastro') return <Redirecionar para="/entrar" />
    return <Entrar modo={rota.caminho === '/cadastro' ? 'cadastro' : 'entrar'} />
  }

  // Com login: telas de entrar/criar conta (ou endereço desconhecido) levam ao início.
  const telas: Record<string, () => ReactNode> = {
    '/inicio': () => <Inicio />,
    '/agendar': () => <Agendar key={rota.params.toString()} servicoInicial={rota.params.get('servico')} />,
    '/horarios': () => <MeusHorarios />,
    '/perfil': () => <Perfil />,
    ...(cliente.admin ? { '/painel': () => <Painel aba={rota.params.get('aba')} /> } : {}),
  }
  const abas = cliente.admin ? [ABA_PAINEL, ...ABAS] : ABAS
  const tela = telas[rota.caminho]
  if (!tela) return <Redirecionar para="/inicio" />

  const naAgenda = rota.caminho === '/agendar'
  return (
    <div className={`app ${naAgenda ? 'sem-abas' : ''}`}>
      <header className="topo">
        <div className="conteudo topo-linha">
          <a href="#/inicio" className="topo-logo" aria-label="Início">
            <img src="/logo-principal.jpg" alt="Lava Jato do Chumbinho" width={1200} height={684} />
          </a>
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
          <BotaoTema />
        </div>
      </header>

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
