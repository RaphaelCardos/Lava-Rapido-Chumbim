// Clientes: todo mundo que tem conta ou já agendou. Quem mais gastou aparece primeiro.
import { useCallback, useEffect, useState } from 'react'

import { admin, type ClienteResumo } from '../../api'
import { Carregando, MensagemErro } from '../../componentes'
import { dataCurta, hora, mascaraTelefone, reais } from '../../formatar'
import { Icone } from '../../icones'
import { whatsDoCliente } from './comum'

const quando = (iso: string) => `${dataCurta(iso.slice(0, 10))}, ${hora(iso)}`

export function PainelClientes() {
  const [lista, setLista] = useState<ClienteResumo[] | null>(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')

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
          <article key={c.telefone} className="cartao cliente">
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
          </article>
        ))}
      </div>
    </section>
  )
}
