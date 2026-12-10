// Agendamento em uma tela só, no estilo dos apps de barbearia:
//   serviço -> dia (fita que rola para o lado) -> horário -> confirmar.
// Nome e placa vêm da conta logada. Dá para trocar a placa só para este agendamento.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState, type ReactNode } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  agendar,
  conferirCupom,
  listarDisponibilidade,
  listarHorarios,
  listarServicos,
  type Agendamento,
  type CupomAplicado,
  type FormaPagamento,
  type DiaDisponivel,
  type Servico,
} from '@/api'
import { Botao, BotaoWhatsApp, Campo, Carregando, MensagemErro, TituloSecao, iconeDoServico } from '@/componentes'
import {
  dataCurta,
  dataPorExtenso,
  diaDaSemanaCurto,
  hora,
  isoDoDia,
  limparPlaca,
  mesCurto,
  paraData,
  placaValida,
  reais,
} from '@/formatar'
import { useLoja } from '@/loja'
import { useSessao } from '@/sessao'
import { type Cores, espaco, raio, useCores, useEstilos } from '@/tema'

export default function Agendar() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const params = useLocalSearchParams<{ servico?: string }>()
  const baixo = useSafeAreaInsets().bottom
  const { cliente } = useSessao()

  const [servicos, setServicos] = useState<Servico[]>([])
  const [servico, setServico] = useState<Servico | null>(null)
  const [dias, setDias] = useState<DiaDisponivel[] | null>(null)
  const [dia, setDia] = useState<string | null>(null)
  const [horarios, setHorarios] = useState<string[] | null>(null)
  const [horario, setHorario] = useState<string | null>(null)
  const [placa, setPlaca] = useState(cliente?.placa ?? '')
  const [trocandoPlaca, setTrocandoPlaca] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmado, setConfirmado] = useState<Agendamento | null>(null)
  const [recarregar, setRecarregar] = useState(0) // aumentar este número busca tudo de novo
  // Cupom de desconto
  const [pagamento, setPagamento] = useState<FormaPagamento | null>(null) // pago no local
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

  // 1) Serviços. Se veio ?servico=ID da tela inicial, já deixa escolhido.
  useEffect(() => {
    listarServicos()
      .then((lista) => {
        setServicos(lista)
        setServico(lista.find((s) => String(s.id) === params.servico) ?? lista[0] ?? null)
      })
      .catch((e) => setErro(e.message))
  }, [params.servico])

  // 2) Dias com vaga para o serviço escolhido. Já seleciona o primeiro dia que tiver horário.
  useEffect(() => {
    if (!servico) return
    let ativo = true // evita usar uma resposta antiga se a pessoa trocar de serviço rápido
    listarDisponibilidade(servico.id, isoDoDia(new Date()), 31)
      .then((todos) => {
        if (!ativo) return
        // Só mostra os dias em que a loja abre (sexta, sábado e domingo, conforme a API).
        const lista = todos.filter((d) => !d.fechado)
        setDias(lista)
        setDia((atual) => {
          const atualTemVaga = lista.some((d) => d.dia === atual && d.livres > 0)
          return atualTemVaga ? atual : (lista.find((d) => d.livres > 0)?.dia ?? null)
        })
      })
      .catch((e) => ativo && setErro(e.message))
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
      .catch((e) => ativo && setErro(e.message))
    return () => {
      ativo = false
    }
  }, [servico, dia, recarregar])

  async function confirmar() {
    if (!servico || !horario || !pagamento || !placaValida(placa)) return
    setErro('')
    setEnviando(true)
    try {
      setConfirmado(await agendar({ servico_id: servico.id, inicio: horario, placa, cupom: cupom?.codigo, pagamento, origem: 'app' }))
    } catch (e) {
      atualizarTudo() // alguém pegou o horário antes: atualiza as listas
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  if (confirmado) return <Confirmacao agendamento={confirmado} />

  const manha = horarios?.filter((h) => hora(h) < '12:00') ?? []
  const tarde = horarios?.filter((h) => hora(h) >= '12:00' && hora(h) < '18:00') ?? []
  const noite = horarios?.filter((h) => hora(h) >= '18:00') ?? []

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        {!!erro && <MensagemErro texto={erro} onTentarDeNovo={atualizarTudo} />}

        {/* Serviço -------------------------------------------------------- */}
        <Secao titulo="Serviço">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.fita}>
            {servicos.map((s) => {
              const ativo = s.id === servico?.id
              return (
                <Pressable
                  key={s.id}
                  onPress={() => !ativo && escolherServico(s)}
                  style={[estilos.servico, ativo && estilos.servicoAtivo]}
                  accessibilityState={{ selected: ativo }}
                >
                  <Ionicons name={iconeDoServico(s.icone)} size={22} color={ativo ? cores.ciano : cores.textoSuave} />
                  <Text style={estilos.servicoNome}>{s.nome}</Text>
                  <Text style={[estilos.servicoInfo, ativo && { color: cores.gelo }]}>
                    {reais(s.preco_centavos)} · {s.duracao_minutos} min
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>
        </Secao>

        {/* Dia ------------------------------------------------------------ */}
        <Secao titulo="Dia">
          {dias === null ? (
            <Carregando texto="Vendo os dias com vaga…" />
          ) : (
            <FlatList
              horizontal
              data={dias}
              keyExtractor={(d) => d.dia}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={estilos.fita}
              renderItem={({ item }) => (
                <BotaoDia item={item} ativo={item.dia === dia} onPress={() => item.dia !== dia && escolherDia(item.dia)} />
              )}
            />
          )}
        </Secao>

        {/* Horário -------------------------------------------------------- */}
        <Secao titulo={dia ? `Horário · ${dataCurta(dia)}` : 'Horário'}>
          {!dia ? (
            dias && <Text style={estilos.suave}>Nenhum dia com vaga nas próximas semanas.</Text>
          ) : horarios === null ? (
            <Carregando texto="Buscando horários livres…" />
          ) : horarios.length === 0 ? (
            <Text style={estilos.suave}>Esse dia lotou. Escolha outro dia acima.</Text>
          ) : (
            <View style={{ gap: 14 }}>
              <GrupoHorarios titulo="Manhã" icone="sunny-outline" lista={manha} escolhido={horario} onEscolher={setHorario} />
              <GrupoHorarios titulo="Tarde" icone="partly-sunny-outline" lista={tarde} escolhido={horario} onEscolher={setHorario} />
              <GrupoHorarios titulo="Noite" icone="moon-outline" lista={noite} escolhido={horario} onEscolher={setHorario} />
            </View>
          )}
        </Secao>

        {/* Para quem ------------------------------------------------------ */}
        <Secao titulo="Para quem">
          <View style={[estilos.cartao, estilos.dadosResumo]}>
            <Ionicons name="person-circle" size={36} color={cores.ciano} />
            <View style={{ flex: 1 }}>
              <Text style={estilos.dadosNome}>{cliente?.nome}</Text>
              <Text style={estilos.suave}>Placa {placa || '—'}</Text>
            </View>
            {!trocandoPlaca && (
              <Pressable onPress={() => setTrocandoPlaca(true)} hitSlop={10}>
                <Text style={estilos.link}>Outro carro?</Text>
              </Pressable>
            )}
          </View>
          {trocandoPlaca && (
            <Campo
              rotulo="Placa só para este agendamento"
              icone="car-outline"
              placeholder="ABC1D23"
              autoCapitalize="characters"
              autoCorrect={false}
              value={placa}
              onChangeText={(p) => setPlaca(limparPlaca(p))}
              erro={placa.length > 0 && !placaValida(placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
            />
          )}
        </Secao>

        {/* Forma de pagamento --------------------------------------------- */}
        <Secao titulo="Forma de pagamento">
          <Text style={estilos.suave}>O pagamento é feito no local, depois da lavagem.</Text>
          <View style={estilos.pagamentos}>
            {PAGAMENTOS.map((p) => {
              const ativo = pagamento === p.valor
              return (
                <Pressable
                  key={p.valor}
                  onPress={() => setPagamento(p.valor)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativo }}
                  style={({ pressed }) => [estilos.pagamento, ativo && estilos.pagamentoAtivo, pressed && { opacity: 0.85 }]}
                >
                  <Ionicons name={p.icone} size={24} color={ativo ? cores.branco : cores.ciano} />
                  <Text style={[estilos.pagamentoTexto, ativo && { color: cores.branco }]}>{p.texto}</Text>
                </Pressable>
              )
            })}
          </View>
        </Secao>

        {/* Cupom de desconto ---------------------------------------------- */}
        <Secao titulo="Cupom de desconto">
          {cupom ? (
            <View style={estilos.cupomAplicado}>
              <Ionicons name="pricetag-outline" size={22} color={cores.ok} />
              <View style={{ flex: 1 }}>
                <Text style={estilos.cupomCodigo}>{cupom.codigo}</Text>
                <Text style={estilos.suave}>
                  {cupom.descricao} · você economiza {reais(cupom.desconto_centavos)}
                </Text>
              </View>
              <Pressable onPress={tirarCupom} hitSlop={10}>
                <Text style={estilos.link}>Remover</Text>
              </Pressable>
            </View>
          ) : (
            <View style={estilos.cupomLinha}>
              <View style={{ flex: 1 }}>
                <Campo
                  rotulo="Tem um cupom? Digite aqui"
                  icone="pricetag-outline"
                  placeholder="EX.: BEMVINDO10"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={cupomTexto}
                  onChangeText={(t) => {
                    setCupomTexto(t.toUpperCase())
                    setCupomErro('')
                  }}
                  onSubmitEditing={() => aplicarCupom(cupomTexto, servico)}
                  returnKeyType="done"
                  erro={cupomErro}
                />
              </View>
              <View style={estilos.cupomBotao}>
                <Botao
                  texto="Aplicar"
                  variante="contorno"
                  onPress={() => aplicarCupom(cupomTexto, servico)}
                  carregando={conferindo}
                  desativado={!cupomTexto.trim()}
                />
              </View>
            </View>
          )}
        </Secao>
      </ScrollView>

      {/* Barra fixa embaixo com o resumo e o botão ------------------------ */}
      <View style={[estilos.barra, { paddingBottom: baixo + 12 }]}>
        <View style={estilos.barraResumo}>
          <View style={{ flex: 1 }}>
            <Text style={estilos.barraServico} numberOfLines={1}>{servico?.nome ?? 'Escolha um serviço'}</Text>
            <Text style={estilos.barraQuando} numberOfLines={1}>
              {dia && horario ? `${dataCurta(dia)} às ${hora(horario)}` : 'Escolha o dia e o horário'}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {!!cupom && !!servico && <Text style={estilos.barraPrecoAntigo}>{reais(servico.preco_centavos)}</Text>}
            <Text style={estilos.barraPreco}>
              {servico ? reais(cupom ? cupom.preco_final_centavos : servico.preco_centavos) : ''}
            </Text>
          </View>
        </View>
        <Botao
          texto={!horario ? 'Escolha um horário' : !pagamento ? 'Escolha como vai pagar' : `Confirmar às ${hora(horario)}`}
          icone="checkmark-circle-outline"
          onPress={confirmar}
          carregando={enviando}
          desativado={!horario || !pagamento || !placaValida(placa)}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

// ---------------------------------------------------------------------------
// Pedaços da tela
// ---------------------------------------------------------------------------
function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <TituloSecao>{titulo}</TituloSecao>
      {children}
    </View>
  )
}

function BotaoDia({ item, ativo, onPress }: { item: DiaDisponivel; ativo: boolean; onPress: () => void }) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const semVaga = item.livres === 0
  const hoje = item.dia === isoDoDia(new Date())
  const corTexto = ativo ? cores.sobreCiano : cores.texto
  const corSuave = ativo ? cores.sobreCiano : cores.textoSuave
  return (
    <Pressable
      onPress={onPress}
      disabled={semVaga}
      style={[estilos.dia, ativo && estilos.diaAtivo, semVaga && { opacity: 0.35 }]}
      accessibilityState={{ selected: ativo, disabled: semVaga }}
    >
      <Text style={[estilos.diaSemana, { color: corSuave }]}>{hoje ? 'Hoje' : diaDaSemanaCurto(item.dia)}</Text>
      <Text style={[estilos.diaNumero, { color: corTexto }]}>{paraData(item.dia).getDate()}</Text>
      <Text style={[estilos.diaMes, { color: corSuave }]}>{mesCurto(item.dia)}</Text>
      <Text style={[estilos.diaVagas, ativo && { color: cores.sobreCiano }]}>
        {item.fechado ? 'fechado' : semVaga ? 'lotado' : `${item.livres} vagas`}
      </Text>
    </Pressable>
  )
}

function GrupoHorarios(props: {
  titulo: string
  icone: 'sunny-outline' | 'partly-sunny-outline' | 'moon-outline'
  lista: string[]
  escolhido: string | null
  onEscolher: (h: string) => void
}) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  if (props.lista.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={props.icone} size={16} color={cores.textoSuave} />
        <Text style={estilos.suave}>{props.titulo}</Text>
      </View>
      <View style={estilos.horarios}>
        {props.lista.map((h) => {
          const ativo = h === props.escolhido
          return (
            <Pressable
              key={h}
              onPress={() => props.onEscolher(h)}
              style={[estilos.horario, ativo && estilos.horarioAtivo]}
              accessibilityState={{ selected: ativo }}
            >
              <Text style={[estilos.horarioTexto, ativo && { color: cores.branco }]}>{hora(h)}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** Texto que vai pronto para o WhatsApp da loja depois de agendar. */
const mensagemDoAgendamento = (a: Agendamento) =>
  `Olá! Acabei de agendar pelo app:\n` +
  `• ${a.servico.nome}\n` +
  `• ${dataPorExtenso(a.inicio.slice(0, 10))}, às ${hora(a.inicio)}\n` +
  `• Placa ${a.placa}\n` +
  (a.pagamento_previsto ? `• Vou pagar com ${nomeDoPagamento(a.pagamento_previsto)}\n` : '') +
  (a.cupom_codigo ? `• Cupom ${a.cupom_codigo}: ${reais(a.preco_centavos)} (desconto de ${reais(a.desconto_centavos)})\n` : '') +
  `• Código #${String(a.id).padStart(4, '0')}\n` +
  `Nome: ${a.cliente_nome}`

function Confirmacao({ agendamento: a }: { agendamento: Agendamento }) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const linhas: [string, string][] = [
    ['Serviço', a.servico.nome],
    ['Data', dataPorExtenso(a.inicio.slice(0, 10))],
    ['Horário', `${hora(a.inicio)} às ${hora(a.fim)}`],
    ['Placa', a.placa],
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
    <ScrollView contentContainerStyle={[estilos.conteudo, { alignItems: 'stretch' }]}>
      <View style={estilos.check}>
        <Ionicons name="checkmark" size={44} color={cores.sobreCiano} />
      </View>
      <Text style={estilos.confirmadoTitulo}>Agendamento confirmado!</Text>
      <Text style={[estilos.suave, { textAlign: 'center' }]}>
        Obrigado, {a.cliente_nome.split(' ')[0]}! Chegue uns 5 minutos antes. 😉
      </Text>
      <View style={estilos.cartao}>
        {linhas.map(([rotulo, valor]) => (
          <View key={rotulo} style={estilos.linhaResumo}>
            <Text style={estilos.suave}>{rotulo}</Text>
            <Text style={estilos.valorResumo}>{valor}</Text>
          </View>
        ))}
      </View>
      {/* dismissTo fecha esta tela e volta para as abas já abertas, trocando de aba.
          (router.push/replace aqui empilharia uma segunda cópia das abas.) */}
      {a.pagamento_previsto === 'pix' && <ChavePix />}
      <BotaoWhatsApp texto="Avisar no WhatsApp" mensagem={mensagemDoAgendamento(a)} />
      <Botao texto="Ver meus horários" icone="calendar-outline" onPress={() => router.dismissTo('/agendamentos')} />
      <Botao texto="Voltar ao início" variante="contorno" onPress={() => router.dismissTo('/inicio')} />
    </ScrollView>
  )
}

// Formas de pagamento (no local)
const PAGAMENTOS: { valor: FormaPagamento; texto: string; icone: 'qr-code-outline' | 'cash-outline' | 'card-outline' }[] = [
  { valor: 'pix', texto: 'Pix', icone: 'qr-code-outline' },
  { valor: 'dinheiro', texto: 'Dinheiro', icone: 'cash-outline' },
  { valor: 'cartao', texto: 'Cartão', icone: 'card-outline' },
]
const nomeDoPagamento = (f: FormaPagamento | null) => PAGAMENTOS.find((p) => p.valor === f)?.texto ?? ''

/** Chave Pix da loja (PIX_CHAVE no config.py da API). Segure o dedo no texto para copiar. */
function ChavePix() {
  const estilos = useEstilos(criarEstilos)
  const loja = useLoja()
  if (!loja?.pix) return null
  return (
    <View style={estilos.chavePix}>
      <Text style={estilos.suave}>Chave Pix da loja (segure para copiar)</Text>
      <Text selectable style={estilos.chavePixTexto}>
        {loja.pix}
      </Text>
      <Text style={[estilos.suave, { textAlign: 'center', fontSize: 12 }]}>
        Pode pagar na hora ou adiantar o Pix e mostrar o comprovante.
      </Text>
    </View>
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    conteudo: { padding: espaco, gap: 24, paddingBottom: 40 },
    suave: { color: cores.textoSuave, fontSize: 14 },
    link: { color: cores.ciano, fontWeight: '700' },
    fita: { gap: 10, paddingRight: espaco },
    servico: {
      width: 150,
      padding: 14,
      gap: 6,
      borderRadius: raio.medio,
      backgroundColor: cores.superficie,
      borderWidth: 1.5,
      borderColor: cores.borda,
    },
    servicoAtivo: { backgroundColor: cores.superficieAlta, borderColor: cores.ciano },
    servicoNome: { fontWeight: '700', color: cores.texto, fontSize: 15 },
    servicoInfo: { color: cores.textoSuave, fontSize: 12 },
    dia: {
      width: 68,
      paddingVertical: 12,
      alignItems: 'center',
      gap: 2,
      borderRadius: raio.medio,
      backgroundColor: cores.superficie,
      borderWidth: 1.5,
      borderColor: cores.borda,
    },
    diaAtivo: { backgroundColor: cores.ciano, borderColor: cores.ciano },
    diaSemana: { fontSize: 12, fontWeight: '600' },
    diaNumero: { fontSize: 22, fontWeight: '800' },
    diaMes: { fontSize: 12 },
    diaVagas: { fontSize: 10, color: cores.gelo, marginTop: 4, fontWeight: '700' },
    horarios: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    horario: {
      width: '23%', // 4 por linha
      flexGrow: 0,
      paddingVertical: 12,
      alignItems: 'center',
      borderRadius: raio.pequeno,
      backgroundColor: cores.superficie,
      borderWidth: 1.5,
      borderColor: cores.borda,
    },
    horarioAtivo: { backgroundColor: cores.botao, borderColor: cores.ciano },
    horarioTexto: { fontWeight: '700', fontSize: 15, color: cores.rotulo },
    cartao: {
      backgroundColor: cores.superficie,
      borderRadius: raio.medio,
      padding: 16,
      gap: 14,
      borderWidth: 1,
      borderColor: cores.borda,
    },
    dadosResumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    dadosNome: { fontWeight: '700', fontSize: 16, color: cores.texto },
    barra: {
      backgroundColor: cores.superficie,
      paddingHorizontal: espaco,
      paddingTop: 12,
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: cores.borda,
    },
    barraResumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    barraServico: { fontWeight: '700', color: cores.texto },
    barraQuando: { color: cores.textoSuave, fontSize: 13 },
    barraPreco: { fontWeight: '800', fontSize: 18, color: cores.ciano },
    barraPrecoAntigo: { fontSize: 12, color: cores.textoSuave, textDecorationLine: 'line-through' },
    cupomLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    pagamentos: { flexDirection: 'row', gap: 8 },
    pagamento: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: raio.medio,
      borderWidth: 1.5,
      borderColor: cores.borda,
      backgroundColor: cores.superficie,
    },
    pagamentoAtivo: { backgroundColor: cores.botao, borderColor: cores.ciano },
    pagamentoTexto: { fontWeight: '700', color: cores.texto },
    chavePix: {
      alignItems: 'center',
      gap: 6,
      padding: 16,
      borderRadius: raio.medio,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: cores.ciano,
      backgroundColor: cores.superficie,
    },
    chavePixTexto: { fontSize: 17, fontWeight: '800', color: cores.texto, textAlign: 'center' },
    cupomBotao: { marginTop: 26, width: 110 },
    cupomAplicado: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: raio.medio,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: cores.ok,
      backgroundColor: cores.okFundo,
    },
    cupomCodigo: { fontWeight: '800', letterSpacing: 1, color: cores.texto },
    check: {
      alignSelf: 'center',
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: cores.ciano,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 12,
      shadowColor: cores.ciano,
      shadowOpacity: 0.8,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 0 },
    },
    confirmadoTitulo: { fontSize: 24, fontWeight: '800', color: cores.texto, textAlign: 'center' },
    linhaResumo: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    valorResumo: { fontWeight: '700', color: cores.texto, flexShrink: 1, textAlign: 'right' },
  })
