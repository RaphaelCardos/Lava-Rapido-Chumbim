// Financeiro: quanto entrou (agendamentos marcados como concluídos na Agenda), quanto ainda
// vai entrar, faltas e de onde veio o dinheiro (serviço, forma de pagamento e dia).
// Tocar em "A receber", "Carros lavados", "Ticket médio", "Faltas" ou "Descontos" abre a lista daquele número.
import { useEffect, useRef, useState } from 'react'

import { admin, type Financeiro, type ItemAgenda, type LinhaFinanceiro } from '../../api'
import { Carregando, MensagemErro } from '../../componentes'
import { dataCurta, hora, inicioDaSemana, isoDoDia, mascaraTelefone, paraData, reais, somarDias } from '../../formatar'
import { Icone } from '../../icones'
import { navegar } from '../../rotas'
import { nomeDoPagamento, whatsDoCliente } from './comum'

type Detalhe = 'receber' | 'lavados' | 'ticket' | 'faltas' | 'descontos'

/** Quantos dias de inicio até fim (os dois entram). */
const diasEntre = (inicio: string, fim: string) =>
  Math.round((paraData(fim).getTime() - paraData(inicio).getTime()) / 86_400_000) + 1

/** Agora, no formato das datas da API ("AAAA-MM-DDTHH:MM"), para separar o que já passou. */
function agoraIso() {
  const d = new Date()
  return `${isoDoDia(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

type Periodo = { id: string; texto: string; inicio: string; fim: string }

function periodos(hoje: string): Periodo[] {
  const d = paraData(hoje)
  const primeiroDoMes = isoDoDia(new Date(d.getFullYear(), d.getMonth(), 1))
  const ultimoDoMes = isoDoDia(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  const mesPassadoInicio = isoDoDia(new Date(d.getFullYear(), d.getMonth() - 1, 1))
  const mesPassadoFim = isoDoDia(new Date(d.getFullYear(), d.getMonth(), 0))
  const semana = inicioDaSemana(hoje)
  return [
    { id: 'hoje', texto: 'Hoje', inicio: hoje, fim: hoje },
    { id: 'semana', texto: 'Esta semana', inicio: semana, fim: somarDias(semana, 6) },
    { id: 'mes', texto: 'Este mês', inicio: primeiroDoMes, fim: ultimoDoMes },
    { id: 'mes-passado', texto: 'Mês passado', inicio: mesPassadoInicio, fim: mesPassadoFim },
    { id: '30', texto: 'Últimos 30 dias', inicio: somarDias(hoje, -29), fim: hoje },
  ]
}

export function PainelFinanceiro() {
  const [hoje] = useState(() => isoDoDia(new Date()))
  const opcoes = periodos(hoje)
  const [periodoId, setPeriodoId] = useState('mes')
  const periodo = opcoes.find((p) => p.id === periodoId) ?? opcoes[2]
  const { inicio, fim } = periodo
  const [dados, setDados] = useState<Financeiro | null>(null)
  const [itens, setItens] = useState<ItemAgenda[]>([]) // os agendamentos do período, para as listas
  const [aberto, setAberto] = useState<Detalhe | null>(null)
  const [agora] = useState(agoraIso)
  const [erro, setErro] = useState('')
  const detalheRef = useRef<HTMLDivElement>(null)

  const [tentativa, setTentativa] = useState(0) // muda no "Tentar de novo" para buscar outra vez

  useEffect(() => {
    Promise.all([admin.financeiro(inicio, fim), admin.agenda(inicio, diasEntre(inicio, fim))])
      .then(([numeros, lista]) => {
        setItens(lista)
        setDados(numeros)
      })
      .catch((e: Error) => setErro(e.message))
  }, [inicio, fim, tentativa])

  function abrir(qual: Detalhe) {
    const novo = aberto === qual ? null : qual
    setAberto(novo)
    // No celular a lista abre embaixo dos cartões: rola até ela.
    if (novo) setTimeout(() => detalheRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  function escolher(id: string) {
    setDados(null)
    setErro('')
    setPeriodoId(id)
  }

  return (
    <section className="pilha-grande">
      <div className="escolhas" role="radiogroup" aria-label="Período">
        {opcoes.map((p) => (
          <button key={p.id} type="button" role="radio" className="escolha" aria-checked={p.id === periodo.id} onClick={() => escolher(p.id)}>
            {p.texto}
          </button>
        ))}
      </div>

      {erro && (
        <MensagemErro
          texto={erro}
          onTentarDeNovo={() => {
            setErro('')
            setTentativa((t) => t + 1)
          }}
        />
      )}
      {!dados && !erro && <Carregando texto="Somando…" />}

      {dados && (
        <>
          {dados.sem_baixa > 0 && (
            <button type="button" className="aviso-baixa" onClick={() => navegar('/painel?aba=agenda', true)}>
              <Icone nome="alert-circle-outline" tamanho={20} />
              <span>
                <b>
                  {dados.sem_baixa} atendimento{dados.sem_baixa > 1 ? 's' : ''} já passou{dados.sem_baixa > 1 ? 'aram' : ''} e
                  ainda não {dados.sem_baixa > 1 ? 'foram marcados' : 'foi marcado'}.
                </b>{' '}
                Marque "Concluído" ou "Faltou" na Agenda para o financeiro ficar certo.
              </span>
            </button>
          )}

          <div className="numeros">
            <Numero icone="wallet-outline" rotulo="Recebido" valor={reais(dados.recebido_centavos)} destaque />
            <Numero
              icone="calendar-outline"
              rotulo="A receber (agendados)"
              valor={reais(dados.a_receber_centavos)}
              aberto={aberto === 'receber'}
              onClick={() => abrir('receber')}
            />
            <Numero
              icone="checkmark-circle-outline"
              rotulo="Carros lavados"
              valor={String(dados.atendimentos)}
              aberto={aberto === 'lavados'}
              onClick={() => abrir('lavados')}
            />
            <Numero
              icone="cash-outline"
              rotulo="Ticket médio"
              valor={reais(dados.ticket_medio_centavos)}
              aberto={aberto === 'ticket'}
              onClick={() => abrir('ticket')}
            />
            <Numero
              icone="person-remove-outline"
              rotulo="Faltas"
              valor={String(dados.faltas)}
              detalhe={dados.faltas ? `${reais(dados.perdido_centavos)} perdidos` : undefined}
              aberto={aberto === 'faltas'}
              onClick={() => abrir('faltas')}
            />
            {dados.descontos_centavos > 0 && (
              <Numero
                icone="pricetag-outline"
                rotulo="Descontos (cupons)"
                valor={reais(dados.descontos_centavos)}
                aberto={aberto === 'descontos'}
                onClick={() => abrir('descontos')}
              />
            )}
          </div>

          <div ref={detalheRef} className="detalhe-ancora">
            {aberto && <PainelDetalhe qual={aberto} dados={dados} itens={itens} agora={agora} onFechar={() => setAberto(null)} />}
          </div>

          {dados.atendimentos === 0 ? (
            <p className="vazio-pequeno suave">Nenhum atendimento concluído nesse período.</p>
          ) : (
            <div className="tabelas">
              <Tabela titulo="Por serviço" linhas={dados.por_servico} />
              <Tabela titulo="Por forma de pagamento" linhas={dados.por_pagamento} />
              <Tabela
                titulo="Por dia"
                linhas={dados.por_dia.map((l) => ({ ...l, nome: dataCurta(l.nome) }))}
              />
              {dados.por_cupom.length > 0 && <Tabela titulo="Descontos por cupom" linhas={dados.por_cupom} />}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Numero({ icone, rotulo, valor, detalhe, destaque, aberto, onClick }: {
  icone: string
  rotulo: string
  valor: string
  detalhe?: string
  destaque?: boolean
  aberto?: boolean
  onClick?: () => void // com onClick, o cartão vira botão que abre a lista
}) {
  const conteudo = (
    <>
      <span className="numero-rotulo">
        <Icone nome={icone} tamanho={16} /> {rotulo}
      </span>
      <b>{valor}</b>
      {detalhe && <small className="suave">{detalhe}</small>}
      {onClick && (
        <span className="numero-ver">
          {aberto ? 'Fechar' : 'Ver lista'} <Icone nome={aberto ? 'chevron-up' : 'chevron-down'} tamanho={14} />
        </span>
      )}
    </>
  )
  if (!onClick) return <div className={`numero ${destaque ? 'destaque' : ''}`}>{conteudo}</div>
  return (
    <button type="button" className={`numero numero-botao ${aberto ? 'aberto' : ''}`} aria-expanded={aberto} onClick={onClick}>
      {conteudo}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Listas que abrem ao tocar nos cartões
// ---------------------------------------------------------------------------
const TITULOS: Record<Detalhe, string> = {
  receber: 'A receber: agendamentos que ainda vão acontecer',
  lavados: 'Carros lavados',
  ticket: 'Como o ticket médio é calculado',
  faltas: 'Quem faltou',
  descontos: 'Descontos dados com cupom',
}

function PainelDetalhe({ qual, dados, itens, agora, onFechar }: {
  qual: Detalhe
  dados: Financeiro
  itens: ItemAgenda[]
  agora: string
  onFechar: () => void
}) {
  const lista = {
    receber: itens.filter((i) => i.status === 'agendado' && i.inicio.slice(0, 16) >= agora),
    lavados: itens.filter((i) => i.status === 'concluido'),
    faltas: itens.filter((i) => i.status === 'faltou'),
    descontos: itens.filter((i) => i.status === 'concluido' && i.cupom_codigo),
    ticket: [],
  }[qual]

  return (
    <section className="cartao detalhe" aria-label={TITULOS[qual]}>
      <div className="detalhe-topo">
        <h3>{TITULOS[qual]}</h3>
        <button type="button" className="botao-icone" onClick={onFechar} aria-label="Fechar lista">
          <Icone nome="close-circle-outline" />
        </button>
      </div>

      {qual === 'ticket' ? (
        <ExplicaTicket dados={dados} />
      ) : lista.length === 0 ? (
        <p className="suave">Nada nesse período.</p>
      ) : (
        <ul className="detalhe-lista">
          {lista.map((i) => (
            <LinhaDetalhe key={i.id} item={i} qual={qual} />
          ))}
        </ul>
      )}

      {qual !== 'ticket' && lista.length > 0 && (
        <p className="detalhe-total">
          {lista.length} {lista.length === 1 ? 'agendamento' : 'agendamentos'} ·{' '}
          <b>
            {reais(lista.reduce((t, i) => t + (qual === 'descontos' ? i.desconto_centavos : i.preco_centavos), 0))}
          </b>
          {qual === 'faltas' && ' que deixaram de entrar'}
          {qual === 'descontos' && ' de desconto'}
        </p>
      )}
    </section>
  )
}

function LinhaDetalhe({ item: i, qual }: { item: ItemAgenda; qual: Detalhe }) {
  return (
    <li className="detalhe-linha">
      <span className="detalhe-quando">
        <b>{hora(i.inicio)}</b>
        <small>{dataCurta(i.inicio.slice(0, 10))}</small>
      </span>
      <span className="detalhe-quem">
        <b>{i.cliente_nome}</b>
        <small className="suave">
          {i.servico.nome} · <span className="placa">{i.placa}</span>
        </small>
        <small className="suave">
          {qual === 'lavados' && `Pagou com ${nomeDoPagamento(i.forma_pagamento) || '—'}`}
          {qual === 'receber' && (i.pagamento_previsto ? `Vai pagar com ${nomeDoPagamento(i.pagamento_previsto)}` : '')}
          {qual === 'descontos' && `Cupom ${i.cupom_codigo}`}
          {qual === 'faltas' && (
            <a className="whats-cliente" href={whatsDoCliente(i.cliente_telefone)} target="_blank" rel="noopener noreferrer">
              <Icone nome="logo-whatsapp" tamanho={14} /> {mascaraTelefone(i.cliente_telefone)}
            </a>
          )}
        </small>
      </span>
      <span className="detalhe-valor">
        {qual === 'descontos' ? (
          <b className="desconto">− {reais(i.desconto_centavos)}</b>
        ) : (
          <b className={qual === 'faltas' ? 'texto-erro' : ''}>{reais(i.preco_centavos)}</b>
        )}
        {qual !== 'descontos' && i.cupom_codigo && <small className="suave">cupom {i.cupom_codigo}</small>}
      </span>
    </li>
  )
}

function ExplicaTicket({ dados }: { dados: Financeiro }) {
  if (dados.atendimentos === 0) return <p className="suave">Ainda não tem carro lavado nesse período.</p>
  return (
    <div className="pilha">
      <p>
        É quanto cada carro deixou, em média: {reais(dados.recebido_centavos)} recebidos ÷ {dados.atendimentos}{' '}
        {dados.atendimentos === 1 ? 'carro' : 'carros'} = <b>{reais(dados.ticket_medio_centavos)}</b>.
      </p>
      <table className="tabela-simples">
        <thead>
          <tr>
            <th scope="col">Serviço</th>
            <th scope="col">Carros</th>
            <th scope="col">Média</th>
          </tr>
        </thead>
        <tbody>
          {dados.por_servico.map((l) => (
            <tr key={l.nome}>
              <th scope="row">{l.nome}</th>
              <td>{l.quantidade}</td>
              <td>{reais(Math.round(l.total_centavos / l.quantidade))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="suave pequeno">Dica: para subir o ticket médio, ofereça a lavagem com cera para quem faz a completa.</p>
    </div>
  )
}

function Tabela({ titulo, linhas }: { titulo: string; linhas: LinhaFinanceiro[] }) {
  return (
    <div className="cartao tabela">
      <h3>{titulo}</h3>
      <table>
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">Qtd.</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.nome}>
              <th scope="row">{l.nome}</th>
              <td>{l.quantidade}</td>
              <td>{reais(l.total_centavos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
