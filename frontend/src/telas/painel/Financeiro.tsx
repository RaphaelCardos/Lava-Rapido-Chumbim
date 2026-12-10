// Financeiro: quanto entrou (agendamentos marcados como concluídos na Agenda), quanto ainda
// vai entrar, faltas e de onde veio o dinheiro (serviço, forma de pagamento e dia).
import { useEffect, useState } from 'react'

import { admin, type Financeiro, type LinhaFinanceiro } from '../../api'
import { Carregando, MensagemErro } from '../../componentes'
import { dataCurta, inicioDaSemana, isoDoDia, paraData, reais, somarDias } from '../../formatar'
import { Icone } from '../../icones'
import { navegar } from '../../rotas'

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
  const [erro, setErro] = useState('')

  const [tentativa, setTentativa] = useState(0) // muda no "Tentar de novo" para buscar outra vez

  useEffect(() => {
    admin
      .financeiro(inicio, fim)
      .then(setDados)
      .catch((e: Error) => setErro(e.message))
  }, [inicio, fim, tentativa])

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
            <Numero icone="calendar-outline" rotulo="A receber (agendados)" valor={reais(dados.a_receber_centavos)} />
            <Numero icone="checkmark-circle-outline" rotulo="Carros lavados" valor={String(dados.atendimentos)} />
            <Numero icone="cash-outline" rotulo="Ticket médio" valor={reais(dados.ticket_medio_centavos)} />
            <Numero
              icone="person-remove-outline"
              rotulo="Faltas"
              valor={String(dados.faltas)}
              detalhe={dados.faltas ? `${reais(dados.perdido_centavos)} perdidos` : undefined}
            />
            {dados.descontos_centavos > 0 && (
              <Numero icone="pricetag-outline" rotulo="Descontos (cupons)" valor={reais(dados.descontos_centavos)} />
            )}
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

function Numero({ icone, rotulo, valor, detalhe, destaque }: {
  icone: string
  rotulo: string
  valor: string
  detalhe?: string
  destaque?: boolean
}) {
  return (
    <div className={`numero ${destaque ? 'destaque' : ''}`}>
      <span className="numero-rotulo">
        <Icone nome={icone} tamanho={16} /> {rotulo}
      </span>
      <b>{valor}</b>
      {detalhe && <small className="suave">{detalhe}</small>}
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
