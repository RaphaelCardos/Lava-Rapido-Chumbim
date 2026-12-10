// Painel do administrador: só aparece para quem está na lista de administradores (backend/app/config.py).
// Cinco partes, escolhidas pelas abas do topo: #/painel?aba=agenda|financeiro|clientes|servicos|cupons
import { Icone } from '../../icones'
import { navegar } from '../../rotas'
import { PainelAgenda } from './Agenda'
import { PainelClientes } from './Clientes'
import { PainelFinanceiro } from './Financeiro'
import { PainelCupons } from './Cupons'
import { PainelServicos } from './Servicos'

const ABAS = [
  { id: 'agenda', texto: 'Agenda', icone: 'calendar-outline' },
  { id: 'financeiro', texto: 'Financeiro', icone: 'stats-chart-outline' },
  { id: 'clientes', texto: 'Clientes', icone: 'people-outline' },
  { id: 'servicos', texto: 'Serviços', icone: 'construct-outline' },
  { id: 'cupons', texto: 'Cupons', icone: 'pricetags-outline' },
] as const

type Aba = (typeof ABAS)[number]['id']

export function Painel({ aba }: { aba: string | null }) {
  const atual: Aba = ABAS.some((a) => a.id === aba) ? (aba as Aba) : 'agenda'
  return (
    <main className="conteudo pilha-grande">
      <div className="painel-cabecalho">
        <h1>Painel</h1>
        <div className="painel-abas" role="tablist" aria-label="Partes do painel">
          {ABAS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={atual === a.id}
              onClick={() => navegar(`/painel?aba=${a.id}`, true)}
            >
              <Icone nome={a.icone} tamanho={18} />
              {a.texto}
            </button>
          ))}
        </div>
      </div>
      {atual === 'agenda' && <PainelAgenda />}
      {atual === 'financeiro' && <PainelFinanceiro />}
      {atual === 'clientes' && <PainelClientes />}
      {atual === 'servicos' && <PainelServicos />}
      {atual === 'cupons' && <PainelCupons />}
    </main>
  )
}
