import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { agendar, listarHorarios, listarServicos, type Agendamento, type Servico } from './api'

// ---------------------------------------------------------------------------
// Pequenas funções de formatação
// ---------------------------------------------------------------------------
const reais = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hora = (iso: string) => iso.slice(11, 16) // "2027-01-04T09:00:00" -> "09:00"
const isoDoDia = (d: Date) => d.toLocaleDateString('sv-SE') // formato AAAA-MM-DD no fuso local
const paraData = (dia: string) => new Date(`${dia}T00:00`) // "AAAA-MM-DD" -> Date local
const dataPorExtenso = (dia: string) => {
  const texto = paraData(dia).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1) // "terça-feira" -> "Terça-feira"
}

// Domingo é fechado (mesma regra de DIAS_FECHADOS em backend/app/config.py).
const DOMINGO = 0
const DIAS_A_MOSTRAR = 14

/** Os próximos dias em que o lava jato abre, para mostrar como botões. */
function proximosDias(): string[] {
  const dias: string[] = []
  const d = new Date()
  while (dias.length < DIAS_A_MOSTRAR) {
    if (d.getDay() !== DOMINGO) dias.push(isoDoDia(d))
    d.setDate(d.getDate() + 1)
  }
  return dias
}

/** Deixa o telefone no formato (11) 98765-4321 enquanto a pessoa digita. */
function mascaraTelefone(valor: string) {
  const n = valor.replace(/\D/g, '').slice(0, 11)
  if (n.length <= 2) return n.length ? `(${n}` : ''
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
}

// Placa antiga (ABC1234) ou Mercosul (ABC1D23).
const PLACA_VALIDA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/
const TELEFONE_VALIDO = /^\(\d{2}\) \d{4,5}-\d{4}$/

// Textos extras de cada serviço (a API só guarda nome, preço e duração).
const DETALHES: Record<string, { icone: string; descricao: string }> = {
  'Lavagem simples': { icone: '🚿', descricao: 'Lavagem externa, rodas e secagem.' },
  'Lavagem completa': { icone: '🧽', descricao: 'Externa + aspiração e limpeza interna.' },
  'Completa + cera': { icone: '✨', descricao: 'Completa com enceramento e brilho na pintura.' },
}
const detalhe = (s: Servico) => DETALHES[s.nome] ?? { icone: '🚗', descricao: '' }

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------
export default function App() {
  // "Estado" = dados que, quando mudam, fazem a tela ser redesenhada.
  const [servicos, setServicos] = useState<Servico[]>([])
  const [servico, setServico] = useState<Servico | null>(null)
  const [dias] = useState(proximosDias)
  const [dia, setDia] = useState(dias[0])
  const [horarios, setHorarios] = useState<string[]>([])
  const [carregandoHorarios, setCarregandoHorarios] = useState(false)
  const [horario, setHorario] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [placa, setPlaca] = useState('')
  const [tentouEnviar, setTentouEnviar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmado, setConfirmado] = useState<Agendamento | null>(null)

  // Referências às seções, para rolar a tela até o próximo passo.
  const passo2 = useRef<HTMLElement>(null)
  const passo3 = useRef<HTMLElement>(null)
  const rolarPara = (ref: RefObject<HTMLElement | null>) =>
    setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)

  // Carrega os serviços uma vez, quando a página abre.
  useEffect(() => {
    listarServicos().then(setServicos).catch((e) => setErro(e.message))
  }, [])

  // Sempre que mudar o serviço ou o dia, busca os horários livres de novo.
  useEffect(() => {
    if (!servico) return
    setHorario(null)
    setCarregandoHorarios(true)
    listarHorarios(servico.id, dia)
      .then(setHorarios)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregandoHorarios(false))
  }, [servico, dia])

  const manha = horarios.filter((h) => hora(h) < '12:00')
  const tarde = horarios.filter((h) => hora(h) >= '12:00')

  const nomeOk = nome.trim().length >= 2
  const telefoneOk = TELEFONE_VALIDO.test(telefone)
  const placaOk = PLACA_VALIDA.test(placa)

  function escolherServico(s: Servico) {
    setServico(s)
    setErro('')
    rolarPara(passo2)
  }

  function escolherHorario(h: string) {
    setHorario(h)
    rolarPara(passo3)
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault() // impede o navegador de recarregar a página
    setTentouEnviar(true)
    if (!servico || !horario || !nomeOk || !telefoneOk || !placaOk) return
    setErro('')
    setEnviando(true)
    try {
      const resultado = await agendar({
        servico_id: servico.id,
        inicio: horario,
        cliente_nome: nome.trim(),
        cliente_telefone: telefone,
        placa,
      })
      setConfirmado(resultado)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setErro((e as Error).message)
      // Se alguém pegou o horário antes, atualiza a lista para a pessoa escolher outro.
      setHorario(null)
      listarHorarios(servico.id, dia).then(setHorarios).catch(() => {})
      rolarPara(passo2)
    } finally {
      setEnviando(false)
    }
  }

  function novoAgendamento() {
    setConfirmado(null)
    setServico(null)
    setHorario(null)
    setHorarios([])
    setDia(dias[0])
    setTentouEnviar(false)
    setErro('')
    // Mantém nome, telefone e placa: quem volta costuma ser o mesmo cliente.
  }

  const passoAtual = !servico ? 1 : !horario ? 2 : 3

  return (
    <>
      <header className="topo">
        <div className="conteudo topo-linha">
          <span className="marca">💧 Lava Jato</span>
          <span className="topo-info">Seg a Sáb · 8h às 18h</span>
        </div>
      </header>

      {!confirmado && (
        <section className="hero">
          <div className="conteudo">
            <h1>Seu carro brilhando, sem pegar fila.</h1>
            <p>Escolha o serviço, o horário e pronto: é só chegar na hora marcada.</p>
          </div>
        </section>
      )}

      <main className="conteudo">
        {confirmado ? (
          <Confirmacao agendamento={confirmado} onNovo={novoAgendamento} />
        ) : (
          <div className="grade">
            <div className="passos">
              {erro && <p className="aviso erro" role="alert">{erro}</p>}

              {/* Passo 1 ------------------------------------------------ */}
              <section className="cartao">
                <Titulo numero={1} atual={passoAtual} texto="Escolha o serviço" />
                {servicos.length === 0 && !erro && <p className="suave">Carregando serviços…</p>}
                <div className="servicos">
                  {servicos.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`servico ${s.id === servico?.id ? 'ativo' : ''}`}
                      onClick={() => escolherServico(s)}
                      aria-pressed={s.id === servico?.id}
                    >
                      <span className="servico-icone">{detalhe(s).icone}</span>
                      <span className="servico-nome">{s.nome}</span>
                      <span className="servico-desc">{detalhe(s).descricao}</span>
                      <span className="servico-rodape">
                        <b>{reais(s.preco_centavos)}</b>
                        <span>⏱ {s.duracao_minutos} min</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Passo 2 ------------------------------------------------ */}
              <section ref={passo2} className={`cartao ${!servico ? 'bloqueado' : ''}`}>
                <Titulo numero={2} atual={passoAtual} texto="Escolha o dia e o horário" />
                {!servico ? (
                  <p className="suave">Escolha um serviço primeiro.</p>
                ) : (
                  <>
                    <div className="dias" role="listbox" aria-label="Dia">
                      {dias.map((d) => {
                        const data = paraData(d)
                        return (
                          <button
                            key={d}
                            type="button"
                            className={`dia ${d === dia ? 'ativo' : ''}`}
                            onClick={() => setDia(d)}
                            aria-selected={d === dia}
                          >
                            <span className="dia-semana">
                              {d === dias[0] ? 'Hoje' : data.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                            </span>
                            <span className="dia-numero">{data.getDate()}</span>
                            <span className="dia-mes">
                              {data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    {carregandoHorarios ? (
                      <p className="suave">Buscando horários livres…</p>
                    ) : horarios.length === 0 ? (
                      <p className="aviso">Nenhum horário livre neste dia. Que tal escolher outro?</p>
                    ) : (
                      <>
                        <GrupoHorarios titulo="Manhã" lista={manha} escolhido={horario} onEscolher={escolherHorario} />
                        <GrupoHorarios titulo="Tarde" lista={tarde} escolhido={horario} onEscolher={escolherHorario} />
                      </>
                    )}
                  </>
                )}
              </section>

              {/* Passo 3 ------------------------------------------------ */}
              <section ref={passo3} className={`cartao ${!horario ? 'bloqueado' : ''}`}>
                <Titulo numero={3} atual={passoAtual} texto="Seus dados" />
                {!horario ? (
                  <p className="suave">Escolha um horário para continuar.</p>
                ) : (
                  <form onSubmit={enviar} noValidate>
                    <Campo
                      rotulo="Nome"
                      erro={tentouEnviar && !nomeOk ? 'Informe seu nome.' : ''}
                    >
                      <input autoComplete="name" placeholder="Como podemos te chamar?"
                        value={nome} onChange={(e) => setNome(e.target.value)} />
                    </Campo>
                    <div className="duas-colunas">
                      <Campo
                        rotulo="Telefone / WhatsApp"
                        erro={tentouEnviar && !telefoneOk ? 'Ex.: (11) 98765-4321' : ''}
                      >
                        <input inputMode="tel" autoComplete="tel" placeholder="(11) 98765-4321"
                          value={telefone} onChange={(e) => setTelefone(mascaraTelefone(e.target.value))} />
                      </Campo>
                      <Campo
                        rotulo="Placa do carro"
                        erro={tentouEnviar && !placaOk ? 'Use ABC1234 ou ABC1D23.' : ''}
                      >
                        <input className="placa" placeholder="ABC1D23" maxLength={7}
                          value={placa}
                          onChange={(e) => setPlaca(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
                      </Campo>
                    </div>
                    <button type="submit" className="botao-principal" disabled={enviando}>
                      {enviando ? 'Agendando…' : `Confirmar agendamento às ${hora(horario)}`}
                    </button>
                  </form>
                )}
              </section>
            </div>

            <Resumo servico={servico} dia={dia} horario={horario} />
          </div>
        )}
      </main>

      <footer className="rodape">
        <div className="conteudo">
          <span>💧 Lava Jato</span>
          <span>Segunda a sábado, das 8h às 18h · Domingo fechado</span>
        </div>
      </footer>
    </>
  )
}

// ---------------------------------------------------------------------------
// Componentes menores (pedaços da tela que se repetem)
// ---------------------------------------------------------------------------
function Titulo({ numero, atual, texto }: { numero: number; atual: number; texto: string }) {
  const estado = numero < atual ? 'feito' : numero === atual ? 'atual' : ''
  return (
    <h2 className="titulo-passo">
      <span className={`bolinha ${estado}`}>{numero < atual ? '✓' : numero}</span>
      {texto}
    </h2>
  )
}

function GrupoHorarios(props: {
  titulo: string
  lista: string[]
  escolhido: string | null
  onEscolher: (h: string) => void
}) {
  if (props.lista.length === 0) return null
  return (
    <div className="grupo-horarios">
      <h3>{props.titulo}</h3>
      <div className="horarios">
        {props.lista.map((h) => (
          <button
            key={h}
            type="button"
            className={`horario ${h === props.escolhido ? 'ativo' : ''}`}
            onClick={() => props.onEscolher(h)}
            aria-pressed={h === props.escolhido}
          >
            {hora(h)}
          </button>
        ))}
      </div>
    </div>
  )
}

function Campo({ rotulo, erro, children }: { rotulo: string; erro: string; children: ReactNode }) {
  return (
    <label className={`campo ${erro ? 'com-erro' : ''}`}>
      <span>{rotulo}</span>
      {children}
      {erro && <small>{erro}</small>}
    </label>
  )
}

function Resumo({ servico, dia, horario }: { servico: Servico | null; dia: string; horario: string | null }) {
  return (
    <aside className="cartao resumo">
      <h2>Resumo</h2>
      <dl>
        <dt>Serviço</dt>
        <dd>{servico ? servico.nome : '—'}</dd>
        <dt>Data</dt>
        <dd>{servico ? dataPorExtenso(dia) : '—'}</dd>
        <dt>Horário</dt>
        <dd>{horario ? hora(horario) : '—'}</dd>
        {servico && (
          <>
            <dt>Duração</dt>
            <dd>{servico.duracao_minutos} min</dd>
          </>
        )}
      </dl>
      <div className="total">
        <span>Total</span>
        <b>{servico ? reais(servico.preco_centavos) : reais(0)}</b>
      </div>
      <p className="suave pequeno">Pagamento no local, em dinheiro, Pix ou cartão.</p>
    </aside>
  )
}

function Confirmacao({ agendamento: a, onNovo }: { agendamento: Agendamento; onNovo: () => void }) {
  const dia = a.inicio.slice(0, 10)
  return (
    <section className="cartao confirmacao">
      <div className="check">✓</div>
      <h1>Agendamento confirmado!</h1>
      <p className="suave">
        Obrigado, {a.cliente_nome.split(' ')[0]}! Te esperamos no horário marcado.
      </p>
      <dl>
        <dt>Serviço</dt>
        <dd>{a.servico.nome}</dd>
        <dt>Data</dt>
        <dd>{dataPorExtenso(dia)}</dd>
        <dt>Horário</dt>
        <dd>{hora(a.inicio)} às {hora(a.fim)}</dd>
        <dt>Placa</dt>
        <dd><span className="placa-tag">{a.placa}</span></dd>
        <dt>Valor</dt>
        <dd><b>{reais(a.servico.preco_centavos)}</b></dd>
        <dt>Código</dt>
        <dd>#{String(a.id).padStart(4, '0')}</dd>
      </dl>
      <p className="suave pequeno">Chegue com 5 minutos de antecedência. 😉</p>
      <button type="button" className="botao-principal" onClick={onNovo}>
        Fazer outro agendamento
      </button>
    </section>
  )
}
