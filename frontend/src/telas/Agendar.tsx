// Agendamento em 3 etapas numa caixa só ("box de reserva"): serviço -> dia e horário -> seus dados.
// Cada etapa aparece quando a anterior foi escolhida, e a página rola até ela.
import { useEffect, useState } from 'react'

import {
  agendar,
  conferirCupom,
  listarDisponibilidade,
  listarHorarios,
  listarServicos,
  type Agendamento,
  type CupomAplicado,
  type DiaDisponivel,
  type FormaPagamento,
  type Servico,
} from '../api'
import { Botao, BotaoWhatsApp, Campo, Carregando, MensagemErro } from '../componentes'
import {
  dataPorExtenso,
  diaDaSemanaCurto,
  hora,
  isoDoDia,
  limparPlaca,
  mascaraTelefone,
  mesCurto,
  nomeValido,
  paraData,
  placaValida,
  reais,
  telefoneValido,
} from '../formatar'
import { Icone } from '../icones'
import { useLoja } from '../loja'
import { PAGAMENTOS, nomeDoPagamento } from '../pagamento'
import { navegar } from '../rotas'
import { linkComoChegar, nivelDoServico } from '../servicos'
import { useSessao } from '../sessao'
import { CartaoServico, PlacaBR, TituloEtapa } from '../vitrine'

// Visitante (sem conta): o site lembra nome, telefone e placa para a próxima vez.
const CHAVE_VISITANTE = 'lavajato.visitante'
const CHAVE_PAGAMENTO = 'lavajato.pagamento'
function lerVisitante() {
  try {
    return { nome: '', telefone: '', ...JSON.parse(localStorage.getItem(CHAVE_VISITANTE) ?? '{}') } as {
      nome: string
      telefone: string
      placa?: string
    }
  } catch {
    return { nome: '', telefone: '' }
  }
}

export function Agendar({ servicoInicial }: { servicoInicial: string | null }) {
  const { cliente } = useSessao()
  const [visitante, setVisitante] = useState(() => (cliente ? null : lerVisitante()))
  const [servicos, setServicos] = useState<Servico[]>([])
  const [servico, setServico] = useState<Servico | null>(null)
  const [dias, setDias] = useState<DiaDisponivel[] | null>(null)
  const [hoje, setHoje] = useState('') // "AAAA-MM-DD" de hoje, para escrever "Hoje" no botão do dia
  const [dia, setDia] = useState<string | null>(null)
  const [horarios, setHorarios] = useState<string[] | null>(null)
  const [horario, setHorario] = useState<string | null>(null)
  const [placa, setPlaca] = useState(cliente?.placa ?? visitante?.placa ?? '')
  const [tentou, setTentou] = useState(false)
  const [trocandoPlaca, setTrocandoPlaca] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmado, setConfirmado] = useState<Agendamento | null>(null)
  const [recarregar, setRecarregar] = useState(0) // aumentar este número busca tudo de novo
  // Forma de pagamento (no local). O site lembra a última escolha.
  const [pagamento, setPagamento] = useState<FormaPagamento | null>(
    () => (localStorage.getItem(CHAVE_PAGAMENTO) as FormaPagamento | null) || null,
  )
  // Cupom de desconto
  const [cupomTexto, setCupomTexto] = useState('')
  const [cupom, setCupom] = useState<CupomAplicado | null>(null)
  const [cupomErro, setCupomErro] = useState('')
  const [conferindo, setConferindo] = useState(false)

  /** Pergunta à API se o cupom vale e quanto desconta nesse serviço. */
  function aplicarCupom(codigo: string, s: Servico | null) {
    if (!codigo.trim() || !s) return
    setConferindo(true)
    setCupomErro('')
    conferirCupom(codigo.trim(), s.id)
      .then(setCupom)
      .catch((e: Error) => {
        setCupom(null)
        setCupomErro(e.message)
      })
      .finally(() => setConferindo(false))
  }
  function tirarCupom() {
    setCupom(null)
    setCupomTexto('')
    setCupomErro('')
  }

  // Trocar serviço, dia ou recarregar limpa o que depende deles (mostra "carregando").
  function escolherServico(s: Servico) {
    setServico(s)
    if (cupom) aplicarCupom(cupom.codigo, s) // o desconto em % muda com o preço do serviço
    setDias(null)
    setHorarios(null)
    setHorario(null)
  }
  function escolherDia(d: string) {
    setDia(d)
    setHorarios(null)
    setHorario(null)
  }
  function atualizarTudo() {
    setErro('')
    setDias(null)
    setHorarios(null)
    setHorario(null)
    setRecarregar((n) => n + 1)
  }

  // 1) Serviços. Se veio ?servico=ID do Início, já deixa escolhido.
  useEffect(() => {
    listarServicos()
      .then((lista) => {
        setServicos(lista)
        setServico(lista.find((s) => String(s.id) === servicoInicial) ?? null)
      })
      .catch((e: Error) => setErro(e.message))
  }, [servicoInicial])

  // 2) Dias com vaga. Já seleciona o primeiro dia que tiver horário.
  useEffect(() => {
    if (!servico) return
    let ativo = true // ignora respostas antigas se a pessoa trocar de serviço rápido
    const inicio = isoDoDia(new Date())
    listarDisponibilidade(servico.id, inicio, 31)
      .then((todos) => {
        if (!ativo) return
        // Só mostra os dias em que a loja abre (conforme a API).
        const lista = todos.filter((d) => !d.fechado)
        setHoje(inicio)
        setDias(lista)
        setDia((atual) => {
          const atualTemVaga = lista.some((d) => d.dia === atual && d.livres > 0)
          return atualTemVaga ? atual : (lista.find((d) => d.livres > 0)?.dia ?? null)
        })
      })
      .catch((e: Error) => ativo && setErro(e.message))
    return () => {
      ativo = false
    }
  }, [servico, recarregar])

  // 3) Horários livres do dia escolhido.
  useEffect(() => {
    if (!servico || !dia) return
    let ativo = true
    listarHorarios(servico.id, dia)
      .then((lista) => ativo && setHorarios(lista))
      .catch((e: Error) => ativo && setErro(e.message))
    return () => {
      ativo = false
    }
  }, [servico, dia, recarregar])

  const visitanteOk = !visitante || (nomeValido(visitante.nome) && telefoneValido(visitante.telefone))

  async function confirmar() {
    setTentou(true)
    if (!servico || !horario || !pagamento || !placaValida(placa) || !visitanteOk) return
    setErro('')
    setEnviando(true)
    try {
      const pedido = visitante
        ? { cliente_nome: visitante.nome.trim(), cliente_telefone: visitante.telefone }
        : {}
      const feito = await agendar({ servico_id: servico.id, inicio: horario, placa, cupom: cupom?.codigo, pagamento, origem: 'site', ...pedido })
      localStorage.setItem(CHAVE_PAGAMENTO, pagamento)
      if (visitante) localStorage.setItem(CHAVE_VISITANTE, JSON.stringify({ ...visitante, placa }))
      setConfirmado(feito)
      rolarPara('reservar')
    } catch (e) {
      atualizarTudo() // alguém pegou o horário antes: atualiza as listas
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  // Rola a página até a próxima etapa depois que ela aparece (suave, se a pessoa não pediu menos movimento).
  function rolarPara(id: string) {
    setTimeout(() => {
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      document.getElementById(id)?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' })
    }, 80)
  }

  function novoAgendamento() {
    setConfirmado(null)
    setServico(null)
    setTentou(false)
    tirarCupom()
    atualizarTudo()
    rolarPara('reservar')
  }

  const manha = horarios?.filter((h) => hora(h) < '12:00') ?? []
  const tarde = horarios?.filter((h) => hora(h) >= '12:00' && hora(h) < '18:00') ?? []
  const noite = horarios?.filter((h) => hora(h) >= '18:00') ?? []
  const total = cupom ? cupom.preco_final_centavos : servico?.preco_centavos
  const duracaoMaxima = Math.max(1, ...servicos.map((s) => s.duracao_minutos))
  const etapasFeitas = [!!servico, !!horario, !!confirmado]

  return (
    <section className="box-reserva revelar" id="reservar" aria-label="Reservar horário">
      <span className="parafuso esquerdo" aria-hidden="true" />
      <span className="parafuso direito" aria-hidden="true" />
      <Etapas feitas={etapasFeitas} />

      {erro && <MensagemErro texto={erro} onTentarDeNovo={atualizarTudo} />}

      {confirmado ? (
        <Confirmacao agendamento={confirmado} visitante={!!visitante} onNovo={novoAgendamento} />
      ) : (
        <>
          <div className="etapa-bloco" id="etapa-1">
            <TituloEtapa numero={1}>Escolha o serviço</TituloEtapa>
            {servicos.length === 0 && !erro && <Carregando texto="Carregando serviços…" />}
            <div className="grade-cartoes">
              {servicos.map((s) => (
                <CartaoServico
                  key={s.id}
                  servico={s}
                  nivel={nivelDoServico(s, servicos)}
                  duracaoMaxima={duracaoMaxima}
                  ativo={s.id === servico?.id}
                  onClick={() => {
                    if (s.id === servico?.id) return
                    const primeiraVez = !servico
                    escolherServico(s)
                    if (primeiraVez) rolarPara('etapa-2')
                  }}
                />
              ))}
            </div>
          </div>

          {servico && (
            <div className="etapa-bloco etapa-nova" id="etapa-2">
              <TituloEtapa numero={2}>Escolha o dia e o horário</TituloEtapa>
              {dias === null ? (
                <Carregando texto="Vendo os dias com vaga…" />
              ) : dias.length === 0 ? (
                <p className="suave">Nenhum dia com vaga nas próximas semanas.</p>
              ) : (
                <div className="fita">
                  {dias.map((d) => (
                    <BotaoDia
                      key={d.dia}
                      item={d}
                      ativo={d.dia === dia}
                      hoje={d.dia === hoje}
                      onClick={() => d.dia !== dia && escolherDia(d.dia)}
                    />
                  ))}
                </div>
              )}
              {dia &&
                (horarios === null ? (
                  <Carregando texto="Buscando horários livres…" />
                ) : horarios.length === 0 ? (
                  <p className="suave">Esse dia lotou. Escolha outro dia acima.</p>
                ) : (
                  <div className="pilha">
                    {(
                      [
                        ['Manhã', manha],
                        ['Tarde', tarde],
                        ['Noite', noite],
                      ] as const
                    ).map(([titulo, lista]) => (
                      <GrupoHorarios
                        key={titulo}
                        titulo={titulo}
                        lista={lista}
                        escolhido={horario}
                        onEscolher={(h) => {
                          const primeiraVez = !horario
                          setHorario(h)
                          if (primeiraVez) rolarPara('etapa-3')
                        }}
                      />
                    ))}
                  </div>
                ))}
            </div>
          )}

          {servico && horario && dia && (
            <div className="etapa-bloco etapa-nova" id="etapa-3">
              <TituloEtapa numero={3}>Seus dados</TituloEtapa>
              <div className="dados-grade">
                <div className="pilha-grande">
                  {visitante ? (
                    <div className="pilha">
                      <p className="suave pequeno">
                        Sem cadastro: só precisamos disso para confirmar.{' '}
                        <a href="#/entrar" className="link">
                          Já tenho conta
                        </a>
                      </p>
                      <Campo
                        rotulo="Nome"
                        placeholder="Como podemos te chamar?"
                        autoComplete="name"
                        value={visitante.nome}
                        onChange={(e) => setVisitante({ ...visitante, nome: e.target.value })}
                        erro={tentou && !nomeValido(visitante.nome) ? 'Informe seu nome.' : ''}
                      />
                      <Campo
                        rotulo="Telefone"
                        placeholder="(11) 98765-4321"
                        inputMode="tel"
                        autoComplete="tel"
                        value={visitante.telefone}
                        onChange={(e) => setVisitante({ ...visitante, telefone: mascaraTelefone(e.target.value) })}
                        erro={tentou && !telefoneValido(visitante.telefone) ? 'Ex.: (11) 98765-4321' : ''}
                      />
                      <Campo
                        rotulo="Placa"
                        placeholder="ABC1D23"
                        className="placa-input"
                        value={placa}
                        onChange={(e) => setPlaca(limparPlaca(e.target.value))}
                        erro={tentou && !placaValida(placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
                      />
                    </div>
                  ) : (
                    <div className="pilha">
                      <div className="para-quem">
                        <Icone nome="person-circle" tamanho={36} />
                        <div>
                          <b>{cliente?.nome}</b>
                          <p className="suave pequeno">Placa {placa || '—'}</p>
                        </div>
                        {!trocandoPlaca && (
                          <button type="button" className="link" onClick={() => setTrocandoPlaca(true)}>
                            Outro carro?
                          </button>
                        )}
                      </div>
                      {trocandoPlaca && (
                        <Campo
                          rotulo="Placa só para este agendamento"
                          placeholder="ABC1D23"
                          className="placa-input"
                          value={placa}
                          onChange={(e) => setPlaca(limparPlaca(e.target.value))}
                          erro={placa.length > 0 && !placaValida(placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
                        />
                      )}
                    </div>
                  )}

                  <div className="pilha-pequena">
                    <span className="rotulo-pista">Forma de pagamento · no local</span>
                    <div className="opcoes-pagamento" role="radiogroup" aria-label="Forma de pagamento">
                      {PAGAMENTOS.map((p) => (
                        <button
                          key={p.valor}
                          type="button"
                          role="radio"
                          aria-checked={pagamento === p.valor}
                          className={`opcao-pagamento ${pagamento === p.valor ? 'ativo' : ''}`}
                          onClick={() => setPagamento(p.valor)}
                        >
                          <Icone nome={p.icone} tamanho={22} />
                          {p.texto}
                        </button>
                      ))}
                    </div>
                    {tentou && !pagamento && <small className="campo-erro">Escolha como vai pagar.</small>}
                  </div>

                  {cupom ? (
                    <div className="cupom-aplicado">
                      <Icone nome="pricetag-outline" tamanho={22} />
                      <div>
                        <b>{cupom.codigo}</b>
                        <p className="suave">
                          {cupom.descricao} · você economiza {reais(cupom.desconto_centavos)}
                        </p>
                      </div>
                      <button type="button" className="link" onClick={tirarCupom}>
                        Remover
                      </button>
                    </div>
                  ) : (
                    <form
                      className="cupom-linha"
                      onSubmit={(e) => {
                        e.preventDefault()
                        aplicarCupom(cupomTexto, servico)
                      }}
                    >
                      <Campo
                        rotulo="Cupom de desconto"
                        icone="pricetag-outline"
                        placeholder="EX.: BEMVINDO10"
                        className="cupom-input"
                        autoCapitalize="characters"
                        value={cupomTexto}
                        onChange={(e) => {
                          setCupomTexto(e.target.value.toUpperCase())
                          setCupomErro('')
                        }}
                        erro={cupomErro}
                      />
                      <Botao tipo="submit" texto="Aplicar" variante="contorno" carregando={conferindo} desativado={!cupomTexto.trim()} />
                    </form>
                  )}
                </div>

                <aside className="resumo-box">
                  <span className="rotulo-pista">Resumo</span>
                  <PlacaBR placa={placa} grande />
                  <dl>
                    <dt>Serviço</dt>
                    <dd>{servico.nome}</dd>
                    <dt>Quando</dt>
                    <dd>
                      {dataNumerica(dia)} · {hora(horario)}
                    </dd>
                    <dt>Pagamento</dt>
                    <dd>{pagamento ? nomeDoPagamento(pagamento) : '—'}</dd>
                    {cupom && (
                      <>
                        <dt>Cupom {cupom.codigo}</dt>
                        <dd className="desconto">− {reais(cupom.desconto_centavos)}</dd>
                      </>
                    )}
                    <dt>Total</dt>
                    <dd className="resumo-total">
                      {cupom && <s className="suave">{reais(servico.preco_centavos)}</s>}
                      <b key={total}>{total !== undefined ? reais(total) : ''}</b>
                    </dd>
                  </dl>
                </aside>
              </div>
              <button type="button" className="botao-reservar" onClick={confirmar} disabled={enviando} aria-busy={enviando}>
                {enviando ? (
                  <span className="girando" aria-label="Reservando" />
                ) : (
                  <>
                    Reservar box às {hora(horario)} <Icone nome="arrow-forward" tamanho={20} />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Pedaços da tela
// ---------------------------------------------------------------------------
/** "2026-12-23" -> "23/12/2026" */
const dataNumerica = (dia: string) => dia.split('-').reverse().join('/')

/** Os três passos lá em cima: número quando falta, ✓ quando já foi. */
function Etapas({ feitas }: { feitas: boolean[] }) {
  const atual = feitas.indexOf(false)
  return (
    <ol className="etapas">
      {['Serviço', 'Horário', 'Seus dados'].map((nome, i) => (
        <li key={nome} className={feitas[i] ? 'feita' : i === atual ? 'atual' : ''} aria-current={i === atual ? 'step' : undefined}>
          <span className="etapa-bolinha">{feitas[i] ? <Icone nome="checkmark" tamanho={14} /> : i + 1}</span>
          {nome}
        </li>
      ))}
    </ol>
  )
}

function BotaoDia({ item, ativo, hoje, onClick }: { item: DiaDisponivel; ativo: boolean; hoje: boolean; onClick: () => void }) {
  const semVaga = item.livres === 0
  return (
    <button type="button" className={`opcao-dia ${ativo ? 'ativo' : ''}`} disabled={semVaga} aria-pressed={ativo} onClick={onClick}>
      <span>{hoje ? 'Hoje' : diaDaSemanaCurto(item.dia)}</span>
      <b>{paraData(item.dia).getDate()}</b>
      <span>{semVaga ? 'lotado' : mesCurto(item.dia)}</span>
    </button>
  )
}

function GrupoHorarios(props: { titulo: string; lista: readonly string[]; escolhido: string | null; onEscolher: (h: string) => void }) {
  if (props.lista.length === 0) return null
  return (
    <div className="pilha-pequena">
      <p className="rotulo-pista">{props.titulo}</p>
      <div className="horarios">
        {props.lista.map((h, i) => (
          <button
            key={h}
            type="button"
            className={`opcao-horario ${h === props.escolhido ? 'ativo' : ''}`}
            style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
            aria-pressed={h === props.escolhido}
            onClick={() => props.onEscolher(h)}
          >
            {hora(h)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Texto que vai pronto para o WhatsApp da loja depois de agendar. */
const mensagemDoAgendamento = (a: Agendamento) =>
  `Olá! Acabei de agendar pelo site:\n` +
  `• ${a.servico.nome}\n` +
  `• ${dataPorExtenso(a.inicio.slice(0, 10))}, às ${hora(a.inicio)}\n` +
  `• Placa ${a.placa}\n` +
  (a.pagamento_previsto ? `• Vou pagar com ${nomeDoPagamento(a.pagamento_previsto)}\n` : '') +
  (a.cupom_codigo ? `• Cupom ${a.cupom_codigo}: ${reais(a.preco_centavos)} (desconto de ${reais(a.desconto_centavos)})\n` : '') +
  `• Código #${String(a.id).padStart(4, '0')}\n` +
  `Nome: ${a.cliente_nome}`

function Confirmacao({ agendamento: a, visitante, onNovo }: { agendamento: Agendamento; visitante: boolean; onNovo: () => void }) {
  const loja = useLoja()
  const linhas: [string, string][] = [
    ['Serviço', a.servico.nome],
    ['Data', dataNumerica(a.inicio.slice(0, 10))],
    ['Horário', `${hora(a.inicio)} – ${hora(a.fim)}`],
    ['Cliente', a.cliente_nome],
    ...(loja?.endereco ? ([['Local', loja.endereco]] as [string, string][]) : []),
    ...(a.desconto_centavos
      ? ([
          ['Preço', reais(a.servico.preco_centavos)],
          [`Cupom ${a.cupom_codigo}`, `− ${reais(a.desconto_centavos)}`],
        ] as [string, string][])
      : []),
    ['Valor a pagar', reais(a.preco_centavos)],
    ...(a.pagamento_previsto ? ([['Pagamento', `${nomeDoPagamento(a.pagamento_previsto)}, no local`]] as [string, string][]) : []),
    ['Código', `#${String(a.id).padStart(4, '0')}`],
  ]
  return (
    <div className="ticket">
      <span className="check" aria-hidden="true">
        <Icone nome="checkmark" tamanho={30} />
      </span>
      <h2 className="titulo-italico">Box reservado!</h2>
      <p className="suave">Te esperamos na data abaixo. Chegue 5 minutos antes.</p>
      <dl className="ticket-lista">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      <PlacaBR placa={a.placa} grande />
      {a.pagamento_previsto === 'pix' && <ChavePix />}
      <div className="ticket-botoes">
        {loja?.endereco && (
          <a className="botao botao-contorno" href={linkComoChegar(loja.endereco)} target="_blank" rel="noopener noreferrer">
            <Icone nome="location" tamanho={18} /> Como chegar
          </a>
        )}
        <Botao texto="Novo agendamento" variante="contorno" onClick={onNovo} />
      </div>
      <BotaoWhatsApp texto="Avisar no WhatsApp" mensagem={mensagemDoAgendamento(a)} />
      {visitante ? (
        <p className="suave pequeno">
          Quer ver e cancelar seus horários pelo site?{' '}
          <button type="button" className="link" onClick={() => navegar('/cadastro', true)}>
            Crie uma conta
          </button>{' '}
          com o mesmo telefone: este agendamento já aparece nela.
        </p>
      ) : (
        <Botao texto="Ver meus horários" icone="calendar-outline" onClick={() => navegar('/horarios', true)} />
      )}
    </div>
  )
}

/** Chave Pix da loja para copiar (só aparece se estiver em PIX_CHAVE no config.py). */
function ChavePix() {
  const loja = useLoja()
  const [copiado, setCopiado] = useState(false)
  if (!loja?.pix) return null
  async function copiar() {
    try {
      await navigator.clipboard.writeText(loja!.pix)
      setCopiado(true)
    } catch {
      window.prompt('Copie a chave Pix:', loja!.pix)
    }
  }
  return (
    <div className="chave-pix">
      <span className="suave">Chave Pix da loja</span>
      <b>{loja.pix}</b>
      <button type="button" className="acao" onClick={copiar}>
        <Icone nome="copy-outline" tamanho={16} /> {copiado ? 'Copiada!' : 'Copiar chave'}
      </button>
      <small className="suave">Pode pagar na hora ou adiantar o Pix e mostrar o comprovante.</small>
    </div>
  )
}

