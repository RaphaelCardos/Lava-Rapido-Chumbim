// Agenda do administrador: a semana inteira, com o telefone de cada cliente.
// Em cada horário dá para marcar "concluído" (com a forma de pagamento), "faltou" ou cancelar.
// O botão "Encaixe" agenda para quem ligou ou chegou sem marcar.
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { admin, listarHorarios, listarServicos, type ItemAgenda, type Servico } from '../../api'
import { Botao, Campo, Carregando, MensagemErro } from '../../componentes'
import {
  dataPorExtenso,
  diaDaSemanaCurto,
  hora,
  inicioDaSemana,
  isoDoDia,
  limparPlaca,
  mascaraTelefone,
  mesCurto,
  paraData,
  placaValida,
  reais,
  somarDias,
  telefoneValido,
} from '../../formatar'
import { Icone } from '../../icones'
import { PAGAMENTOS, nomeDoPagamento, whatsDoCliente } from './comum'

export function PainelAgenda() {
  const [hoje] = useState(() => isoDoDia(new Date()))
  const [dia, setDia] = useState(hoje)
  const semana = inicioDaSemana(dia)
  const [itens, setItens] = useState<ItemAgenda[] | null>(null)
  const [erro, setErro] = useState('')
  const [encaixe, setEncaixe] = useState(false)

  const buscar = useCallback(
    () =>
      admin
        .agenda(semana, 7)
        .then(setItens)
        .catch((e: Error) => setErro(e.message)),
    [semana],
  )

  useEffect(() => {
    void buscar()
  }, [buscar])

  function irPara(novo: string) {
    if (inicioDaSemana(novo) !== semana) setItens(null) // outra semana: mostra "carregando"
    setDia(novo)
    setEncaixe(false)
  }

  function trocar(atualizado: ItemAgenda) {
    setItens(
      (lista) =>
        lista?.map((i) => (i.id === atualizado.id ? atualizado : i)).sort((a, b) => a.inicio.localeCompare(b.inicio)) ?? null,
    )
  }

  const dias = Array.from({ length: 7 }, (_, i) => somarDias(semana, i))
  const doDia = itens?.filter((i) => i.inicio.slice(0, 10) === dia) ?? []
  const valendo = doDia.filter((i) => i.status !== 'faltou')
  const recebido = doDia.filter((i) => i.status === 'concluido').reduce((t, i) => t + i.preco_centavos, 0)
  const previsto = valendo.reduce((t, i) => t + i.preco_centavos, 0)
  const d = paraData(semana)
  const fimDaSemana = paraData(somarDias(semana, 6))

  return (
    <section className="pilha-grande">
      {/* Semana --------------------------------------------------------- */}
      <div className="pilha">
        <div className="semana-topo">
          <button type="button" className="botao-icone" onClick={() => irPara(somarDias(dia, -7))} aria-label="Semana anterior">
            <Icone nome="chevron-back" />
          </button>
          <b>
            {d.getDate()} {mesCurto(semana)} – {fimDaSemana.getDate()} {mesCurto(somarDias(semana, 6))}
          </b>
          <button type="button" className="botao-icone" onClick={() => irPara(somarDias(dia, 7))} aria-label="Próxima semana">
            <Icone nome="chevron-forward" />
          </button>
          {dia !== hoje && (
            <button type="button" className="link" onClick={() => irPara(hoje)}>
              Hoje
            </button>
          )}
        </div>
        <div className="semana-dias">
          {dias.map((x) => {
            const qtd = itens?.filter((i) => i.inicio.slice(0, 10) === x && i.status !== 'faltou').length
            return (
              <button
                key={x}
                type="button"
                className={`dia-semana ${x === dia ? 'escolhido' : ''} ${x === hoje ? 'hoje' : ''}`}
                aria-pressed={x === dia}
                onClick={() => irPara(x)}
              >
                <span>{diaDaSemanaCurto(x)}</span>
                <b>{paraData(x).getDate()}</b>
                <small>{qtd === undefined ? '·' : qtd ? `${qtd} carro${qtd > 1 ? 's' : ''}` : '—'}</small>
              </button>
            )
          })}
        </div>
      </div>

      {/* Dia escolhido -------------------------------------------------- */}
      <div className="pilha">
        <div className="dia-resumo">
          <div>
            <h2>{dataPorExtenso(dia)}</h2>
            {itens && (
              <p className="suave">
                {valendo.length} agendamento{valendo.length === 1 ? '' : 's'} · previsto {reais(previsto)} · recebido{' '}
                {reais(recebido)}
              </p>
            )}
          </div>
          <Botao texto="Encaixe" icone="add-circle-outline" variante="contorno" onClick={() => setEncaixe((v) => !v)} />
        </div>

        {encaixe && (
          <FormEncaixe
            key={dia}
            dia={dia}
            onPronto={(novo) => {
              setItens((lista) => [...(lista ?? []), novo].sort((a, b) => a.inicio.localeCompare(b.inicio)))
              setEncaixe(false)
            }}
          />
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
        {itens === null && !erro && <Carregando texto="Buscando a agenda…" />}
        {itens && doDia.length === 0 && <p className="vazio-pequeno suave">Nenhum carro marcado nesse dia.</p>}
        {doDia.map((i) => (
          <ItemDaAgenda
            key={i.id}
            item={i}
            onMudou={trocar}
            onSumiu={() => setItens((lista) => lista?.filter((x) => x.id !== i.id) ?? null)}
          />
        ))}
      </div>
    </section>
  )
}

/** Um agendamento com as ações (concluído, faltou, alterar, cancelar). Usado na Agenda e em Clientes. */
export function ItemDaAgenda({
  item: i,
  onMudou,
  onSumiu,
  comDia = false,
}: {
  item: ItemAgenda
  onMudou: (i: ItemAgenda) => void
  onSumiu: () => void
  /** Mostra o dia em cima da hora (em Clientes os agendamentos são de dias diferentes). */
  comDia?: boolean
}) {
  const [escolhendoPagamento, setEscolhendoPagamento] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [alterando, setAlterando] = useState(false)
  const [vendoHistorico, setVendoHistorico] = useState(false)

  async function fazer(acao: () => Promise<ItemAgenda | void>) {
    setOcupado(true)
    try {
      const novo = await acao()
      if (novo) onMudou(novo)
      else onSumiu()
    } catch (e) {
      window.alert((e as Error).message)
    } finally {
      setOcupado(false)
      setEscolhendoPagamento(false)
    }
  }

  function cancelar() {
    const dia = dataPorExtenso(i.inicio.slice(0, 10)).toLowerCase()
    const texto = `Cancelar o agendamento de ${i.cliente_nome}?\n\n${i.servico.nome}, ${dia}, às ${hora(i.inicio)}`
    if (window.confirm(texto)) void fazer(() => admin.cancelar(i.id))
  }

  const lembrete = `Olá, ${i.cliente_nome.split(' ')[0]}! Passando para lembrar do seu horário no Lava Jato do Chumbinho: ${i.servico.nome}, ${dataPorExtenso(i.inicio.slice(0, 10)).toLowerCase()}, às ${hora(i.inicio)}.`

  return (
    <article className={`item-agenda status-${i.status}`} aria-busy={ocupado}>
      <div className="item-agenda-hora">
        {comDia && <span className="item-agenda-dia">{diaCurto(i.inicio)}</span>}
        <b>{hora(i.inicio)}</b>
        <span>até {hora(i.fim)}</span>
      </div>
      <div className="item-agenda-corpo">
        <div className="item-agenda-linha">
          <h3>{i.cliente_nome}</h3>
          <span className={`selo selo-${i.status}`}>
            {i.status === 'agendado' && 'Agendado'}
            {i.status === 'concluido' && `Pago · ${nomeDoPagamento(i.forma_pagamento)}`}
            {i.status === 'faltou' && 'Faltou'}
          </span>
        </div>
        <p className="suave">
          {i.servico.nome} · <b className="texto">{reais(i.preco_centavos)}</b>
          {!i.tem_conta && ' · sem conta'}
          {i.cupom_codigo && (
            <span className="selo selo-cupom" title={`Desconto de ${reais(i.desconto_centavos)}`}>
              {i.cupom_codigo} −{reais(i.desconto_centavos)}
            </span>
          )}
        </p>
        <p className="item-agenda-linha">
          <span className="placa">{i.placa}</span>
          <a
            className="whats-cliente"
            href={whatsDoCliente(i.cliente_telefone, lembrete)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icone nome="logo-whatsapp" tamanho={16} />
            {mascaraTelefone(i.cliente_telefone)}
          </a>
        </p>
        {i.pagamento_previsto && i.status === 'agendado' && (
          <p className="suave pequeno">
            Vai pagar com <b className="texto">{nomeDoPagamento(i.pagamento_previsto)}</b>
          </p>
        )}
        {/* Rastro: quando e por onde foi agendado */}
        <p className="rastro">
          <Icone nome="time-outline" tamanho={14} />
          {i.criado_em
            ? `Agendado ${quandoFoi(i.criado_em)} ${ORIGEM[i.origem ?? ''] ?? ''}`
            : 'Agendado antes do rastro existir'}
          {i.historico.length > 1 && (
            <button type="button" className="link" onClick={() => setVendoHistorico((v) => !v)}>
              {vendoHistorico ? 'esconder histórico' : `histórico (${i.historico.length})`}
            </button>
          )}
        </p>
        {vendoHistorico && (
          <ol className="historico">
            {i.historico.map((h, n) => (
              <li key={n}>
                <span className="suave">{quandoFoi(h.quando)}</span> {h.texto}
              </li>
            ))}
          </ol>
        )}

        {alterando && (
          <FormAlterar
            item={i}
            onPronto={(novo) => {
              setAlterando(false)
              onMudou(novo)
            }}
            onCancelar={() => setAlterando(false)}
          />
        )}

        <div className="item-agenda-acoes">
          {i.status === 'agendado' && !escolhendoPagamento && (
            <>
              <button type="button" className="acao acao-ok" disabled={ocupado} onClick={() => setEscolhendoPagamento(true)}>
                <Icone nome="checkmark-circle-outline" tamanho={16} /> Concluído
              </button>
              <button
                type="button"
                className="acao"
                disabled={ocupado}
                onClick={() => fazer(() => admin.mudarStatus(i.id, 'faltou'))}
              >
                <Icone nome="person-remove-outline" tamanho={16} /> Faltou
              </button>
              <button type="button" className="acao" disabled={ocupado || alterando} onClick={() => setAlterando(true)}>
                <Icone nome="create-outline" tamanho={16} /> Alterar
              </button>
              <button type="button" className="acao acao-perigo" disabled={ocupado} onClick={cancelar}>
                <Icone nome="close-circle-outline" tamanho={16} /> Cancelar
              </button>
            </>
          )}
          {escolhendoPagamento && (
            <>
              <span className="suave">Pagou com:</span>
              {/* O que o cliente escolheu ao agendar vem primeiro e em destaque. */}
              {[...PAGAMENTOS]
                .sort((x, y) => Number(y.valor === i.pagamento_previsto) - Number(x.valor === i.pagamento_previsto))
                .map((p) => (
                  <button
                    key={p.valor}
                    type="button"
                    className={`acao acao-ok ${p.valor === i.pagamento_previsto ? 'acao-sugerida' : ''}`}
                    disabled={ocupado}
                    onClick={() => fazer(() => admin.mudarStatus(i.id, 'concluido', p.valor))}
                  >
                    {p.texto}
                  </button>
                ))}
              <button type="button" className="link" onClick={() => setEscolhendoPagamento(false)}>
                Voltar
              </button>
            </>
          )}
          {i.status !== 'agendado' && (
            <button
              type="button"
              className="acao"
              disabled={ocupado}
              onClick={() => fazer(() => admin.mudarStatus(i.id, 'agendado'))}
            >
              <Icone nome="arrow-undo-outline" tamanho={16} /> Desfazer
            </button>
          )}
          {i.status !== 'agendado' && !alterando && (
            <button type="button" className="acao" disabled={ocupado} onClick={() => setAlterando(true)}>
              <Icone nome="create-outline" tamanho={16} /> Alterar
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

const ORIGEM: Record<string, string> = { app: 'pelo app', site: 'pelo site', painel: 'no painel (encaixe)' }

/** "2026-12-08T21:15:00" -> "ter 08/12" */
function diaCurto(iso: string) {
  const dia = iso.slice(0, 10)
  return `${diaDaSemanaCurto(dia).toLowerCase()} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`
}

/** "2026-12-08T21:15:00" -> "em ter 08/12 às 21:15" */
function quandoFoi(iso: string) {
  return `em ${diaCurto(iso)} às ${hora(iso)}`
}

/** Corrigir um agendamento feito errado: outro dia/hora, outro serviço ou dados do cliente. */
function FormAlterar({ item: i, onPronto, onCancelar }: {
  item: ItemAgenda
  onPronto: (i: ItemAgenda) => void
  onCancelar: () => void
}) {
  const diaOriginal = i.inicio.slice(0, 10)
  const [servicos, setServicos] = useState<Servico[]>([i.servico])
  const [servicoId, setServicoId] = useState(i.servico.id)
  const [dia, setDia] = useState(diaOriginal)
  const [livres, setLivres] = useState<string[] | null>(null)
  const [horario, setHorario] = useState(i.inicio.slice(0, 19))
  const [dados, setDados] = useState({
    nome: i.cliente_nome,
    telefone: mascaraTelefone(i.cliente_telefone),
    placa: i.placa,
  })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    listarServicos()
      .then((lista) => setServicos(lista.some((s) => s.id === i.servico.id) ? lista : [i.servico, ...lista]))
      .catch(() => {})
  }, [i.servico])

  // Horários livres do dia e serviço escolhidos. O horário atual dele também vale (ele mesmo ocupa).
  useEffect(() => {
    let ativo = true
    listarHorarios(servicoId, dia)
      .then((lista) => {
        if (!ativo) return
        const comOAtual = dia === diaOriginal ? [...new Set([...lista, i.inicio.slice(0, 19)])].sort() : lista
        setLivres(comOAtual)
      })
      .catch((e: Error) => ativo && setErro(e.message))
    return () => {
      ativo = false
    }
  }, [servicoId, dia, diaOriginal, i.inicio])

  const erros = {
    nome: dados.nome.trim().length < 2 ? 'Escreva o nome.' : '',
    telefone: telefoneValido(dados.telefone) ? '' : 'Ex.: (28) 99876-5432',
    placa: placaValida(dados.placa) ? '' : 'Ex.: ABC1D23',
  }
  const horarioValido = !!livres?.includes(horario)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!horarioValido || erros.nome || erros.telefone || erros.placa) return
    setEnviando(true)
    setErro('')
    try {
      onPronto(
        await admin.alterar(i.id, {
          servico_id: servicoId,
          inicio: horario,
          cliente_nome: dados.nome.trim(),
          cliente_telefone: dados.telefone,
          placa: dados.placa,
        }),
      )
    } catch (e) {
      setErro((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <form className="cartao pilha alterar" onSubmit={salvar} noValidate>
      <h3>Alterar agendamento</h3>
      {erro && <MensagemErro texto={erro} />}
      <div className="pilha-pequena">
        <span className="campo-rotulo">Serviço</span>
        <div className="escolhas">
          {servicos.map((s) => (
            <button
              key={s.id}
              type="button"
              className="escolha"
              aria-pressed={servicoId === s.id}
              onClick={() => {
                setServicoId(s.id)
                setLivres(null)
              }}
            >
              {s.nome}
            </button>
          ))}
        </div>
      </div>
      <Campo
        rotulo="Dia"
        type="date"
        value={dia}
        onChange={(e) => {
          if (!e.target.value) return
          setDia(e.target.value)
          setLivres(null)
        }}
      />
      <div className="pilha-pequena">
        <span className="campo-rotulo">Horário</span>
        {livres === null ? (
          <Carregando texto="Vendo horários livres…" />
        ) : livres.length === 0 ? (
          <p className="suave">Nenhum horário livre nesse dia (ou a loja não abre).</p>
        ) : (
          <div className="escolhas">
            {livres.map((h) => (
              <button key={h} type="button" className="escolha" aria-pressed={horario === h} onClick={() => setHorario(h)}>
                {hora(h)}
              </button>
            ))}
          </div>
        )}
        {livres !== null && !horarioValido && livres.length > 0 && <p className="campo-erro">Escolha o horário.</p>}
      </div>
      <Campo
        rotulo="Nome do cliente"
        icone="person-outline"
        value={dados.nome}
        onChange={(e) => setDados({ ...dados, nome: e.target.value })}
        erro={erros.nome}
      />
      <Campo
        rotulo="Telefone / WhatsApp"
        icone="call-outline"
        inputMode="tel"
        value={dados.telefone}
        onChange={(e) => setDados({ ...dados, telefone: mascaraTelefone(e.target.value) })}
        erro={erros.telefone}
      />
      <Campo
        rotulo="Placa"
        icone="car-outline"
        className="placa-input"
        value={dados.placa}
        onChange={(e) => setDados({ ...dados, placa: limparPlaca(e.target.value) })}
        erro={erros.placa}
      />
      <div className="servico-form-acoes">
        <Botao tipo="submit" texto="Salvar alteração" icone="save-outline" carregando={enviando} desativado={!horarioValido} />
        <Botao texto="Cancelar" variante="contorno" onClick={onCancelar} />
      </div>
    </form>
  )
}

/** Agendar pelo cliente (ligou, mandou mensagem ou chegou sem marcar). */
function FormEncaixe({ dia, onPronto }: { dia: string; onPronto: (i: ItemAgenda) => void }) {
  const [servicos, setServicos] = useState<Servico[] | null>(null)
  const [servicoId, setServicoId] = useState<number | null>(null)
  const [horarios, setHorarios] = useState<string[] | null>(null)
  const [horario, setHorario] = useState('')
  const [dados, setDados] = useState({ nome: '', telefone: '', placa: '' })
  const [erro, setErro] = useState('')
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    listarServicos()
      .then(setServicos)
      .catch((e: Error) => setErro(e.message))
  }, [])

  function escolherServico(id: number) {
    setServicoId(id)
    setHorario('')
    setHorarios(null)
    listarHorarios(id, dia)
      .then(setHorarios)
      .catch((e: Error) => setErro(e.message))
  }

  const erros = {
    nome: dados.nome.trim().length < 2 ? 'Escreva o nome.' : '',
    telefone: telefoneValido(dados.telefone) ? '' : 'Ex.: (28) 99876-5432',
    placa: placaValida(dados.placa) ? '' : 'Ex.: ABC1D23',
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (!servicoId || !horario || erros.nome || erros.telefone || erros.placa) return
    setEnviando(true)
    setErro('')
    try {
      onPronto(
        await admin.encaixar({
          servico_id: servicoId,
          inicio: horario,
          cliente_nome: dados.nome.trim(),
          cliente_telefone: dados.telefone,
          placa: dados.placa,
        }),
      )
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="cartao pilha encaixe" onSubmit={enviar} noValidate>
      <h3>Encaixe em {dataPorExtenso(dia).toLowerCase()}</h3>
      {erro && <MensagemErro texto={erro} />}
      <div className="escolhas">
        {servicos?.map((s) => (
          <button
            key={s.id}
            type="button"
            className="escolha"
            aria-pressed={servicoId === s.id}
            onClick={() => escolherServico(s.id)}
          >
            {s.nome} · {reais(s.preco_centavos)}
          </button>
        ))}
      </div>
      {tentou && !servicoId && <p className="campo-erro">Escolha o serviço.</p>}
      {servicoId && horarios === null && <Carregando texto="Vendo horários livres…" />}
      {horarios?.length === 0 && <p className="suave">Nenhum horário livre nesse dia para esse serviço.</p>}
      {!!horarios?.length && (
        <div className="escolhas">
          {horarios.map((h) => (
            <button key={h} type="button" className="escolha" aria-pressed={horario === h} onClick={() => setHorario(h)}>
              {hora(h)}
            </button>
          ))}
        </div>
      )}
      {tentou && servicoId && !horario && <p className="campo-erro">Escolha o horário.</p>}
      <Campo
        rotulo="Nome do cliente"
        icone="person-outline"
        value={dados.nome}
        onChange={(e) => setDados({ ...dados, nome: e.target.value })}
        erro={tentou ? erros.nome : ''}
      />
      <Campo
        rotulo="Telefone / WhatsApp"
        icone="call-outline"
        inputMode="tel"
        placeholder="(28) 99876-5432"
        value={dados.telefone}
        onChange={(e) => setDados({ ...dados, telefone: mascaraTelefone(e.target.value) })}
        erro={tentou ? erros.telefone : ''}
      />
      <Campo
        rotulo="Placa"
        icone="car-outline"
        className="placa-input"
        placeholder="ABC1D23"
        value={dados.placa}
        onChange={(e) => setDados({ ...dados, placa: limparPlaca(e.target.value) })}
        erro={tentou ? erros.placa : ''}
      />
      <Botao tipo="submit" texto="Agendar encaixe" icone="checkmark-circle-outline" carregando={enviando} />
    </form>
  )
}
