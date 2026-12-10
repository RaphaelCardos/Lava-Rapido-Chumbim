// Clientes: todo mundo que tem conta ou já agendou. Quem mais gastou aparece primeiro.
// Em cada cliente, "Agendamentos" abre a lista dele para alterar ou remover (igual na Agenda).
import { useCallback, useEffect, useState } from 'react'

import { admin, type ClienteResumo, type ItemAgenda } from '../../api'
import { Carregando, MensagemErro } from '../../componentes'
import { dataCurta, hora, mascaraTelefone, reais } from '../../formatar'
import { Icone } from '../../icones'
import { ItemDaAgenda } from './Agenda'
import { whatsDoCliente } from './comum'

const quando = (iso: string) => `${dataCurta(iso.slice(0, 10))}, ${hora(iso)}`

export function PainelClientes() {
  const [lista, setLista] = useState<ClienteResumo[] | null>(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState<string | null>(null) // telefone do cliente com a lista aberta

  const buscar = useCallback(
    () =>
      admin
        .clientes()
        .then(setLista)
        .catch((e: Error) => setErro(e.message)),
    [],
  )

  useEffect(() => {
    void buscar()
  }, [buscar])

  const termo = busca.trim().toLowerCase()
  const numeros = termo.replace(/\D/g, '')
  const filtrados = lista?.filter(
    (c) =>
      !termo ||
      c.nome.toLowerCase().includes(termo) ||
      c.placa.toLowerCase().includes(termo.replace(/[^a-z0-9]/g, '')) ||
      (numeros.length >= 3 && c.telefone.includes(numeros)),
  )

  return (
    <section className="pilha">
      <label className="busca">
        <Icone nome="search-outline" tamanho={18} />
        <input
          type="search"
          placeholder="Buscar por nome, telefone ou placa"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar cliente"
        />
      </label>
      {lista && (
        <p className="suave">
          {lista.length} cliente{lista.length === 1 ? '' : 's'}
          {termo && ` · ${filtrados?.length ?? 0} encontrado${filtrados?.length === 1 ? '' : 's'}`}
        </p>
      )}

      {erro && (
        <MensagemErro
          texto={erro}
          onTentarDeNovo={() => {
            setErro('')
            void buscar()
          }}
        />
      )}
      {!lista && !erro && <Carregando texto="Buscando clientes…" />}
      {lista?.length === 0 && <p className="vazio-pequeno suave">Ninguém agendou ainda.</p>}

      <div className="grade-clientes">
        {filtrados?.map((c) => (
          <article key={c.telefone} className={`cartao cliente ${aberto === c.telefone ? 'cliente-aberto' : ''}`}>
            <div className="item-agenda-linha">
              <h3>{c.nome}</h3>
              {!c.tem_conta && <span className="selo">sem conta</span>}
            </div>
            <p className="item-agenda-linha">
              <span className="placa">{c.placa}</span>
              <a className="whats-cliente" href={whatsDoCliente(c.telefone)} target="_blank" rel="noopener noreferrer">
                <Icone nome="logo-whatsapp" tamanho={16} />
                {mascaraTelefone(c.telefone)}
              </a>
            </p>
            <dl className="cliente-numeros">
              <div>
                <dt>Gastou</dt>
                <dd>{reais(c.gasto_centavos)}</dd>
              </div>
              <div>
                <dt>Lavagens</dt>
                <dd>{c.concluidos}</dd>
              </div>
              <div>
                <dt>Faltas</dt>
                <dd className={c.faltas ? 'texto-erro' : ''}>{c.faltas}</dd>
              </div>
            </dl>
            <p className="suave cliente-datas">
              {c.proximo ? (
                <>
                  Próximo: <b className="texto">{quando(c.proximo)}</b>
                </>
              ) : c.ultima_visita ? (
                `Última vez: ${quando(c.ultima_visita)}`
              ) : (
                'Ainda não veio'
              )}
            </p>
            {c.agendamentos > 0 && (
              <button
                type="button"
                className="acao cliente-ver"
                aria-expanded={aberto === c.telefone}
                onClick={() => setAberto(aberto === c.telefone ? null : c.telefone)}
              >
                <Icone nome={aberto === c.telefone ? 'chevron-up' : 'calendar-outline'} tamanho={16} />
                {aberto === c.telefone ? 'Fechar agendamentos' : `Agendamentos (${c.agendamentos})`}
              </button>
            )}
            {aberto === c.telefone && <AgendamentosDoCliente telefone={c.telefone} onMudou={() => void buscar()} />}
          </article>
        ))}
      </div>
    </section>
  )
}

/** Lista de agendamentos de um cliente, com alterar, cancelar, concluído e faltou. */
function AgendamentosDoCliente({ telefone, onMudou }: { telefone: string; onMudou: () => void }) {
  const [itens, setItens] = useState<ItemAgenda[] | null>(null)
  const [erro, setErro] = useState('')
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let ativo = true
    admin
      .agendamentosDoCliente(telefone)
      .then((lista) => ativo && setItens(lista))
      .catch((e: Error) => ativo && setErro(e.message))
    return () => {
      ativo = false
    }
  }, [telefone, tentativa])

  if (erro)
    return (
      <MensagemErro
        texto={erro}
        onTentarDeNovo={() => {
          setErro('')
          setTentativa((n) => n + 1)
        }}
      />
    )
  if (!itens) return <Carregando texto="Buscando agendamentos…" />
  if (itens.length === 0) return <p className="vazio-pequeno suave">Nenhum agendamento.</p>
  return (
    <div className="lista-agenda">
      {itens.map((i) => (
        <ItemDaAgenda
          key={i.id}
          item={i}
          comDia
          onMudou={(novo) => {
            // Mudou o telefone? Ele vira outro cliente: sai desta lista.
            setItens((lista) =>
              novo.cliente_telefone === telefone
                ? (lista?.map((x) => (x.id === novo.id ? novo : x)) ?? null)
                : (lista?.filter((x) => x.id !== novo.id) ?? null),
            )
            onMudou()
          }}
          onSumiu={() => {
            setItens((lista) => lista?.filter((x) => x.id !== i.id) ?? null)
            onMudou()
          }}
        />
      ))}
    </div>
  )
}
