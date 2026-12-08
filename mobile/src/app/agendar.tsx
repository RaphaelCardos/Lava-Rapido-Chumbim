// Agendamento em uma tela só, no estilo dos apps de barbearia:
//   serviço -> dia (fita que rola para o lado) -> horário -> confirmar.
// Os dados do cliente vêm do perfil salvo; só pedimos se ainda não tiver.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState, type ReactNode } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  agendar,
  listarDisponibilidade,
  listarHorarios,
  listarServicos,
  type Agendamento,
  type DiaDisponivel,
  type Servico,
} from '@/api'
import { Botao, Campo, Carregando, MensagemErro, detalhe } from '@/componentes'
import {
  dataCurta,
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
} from '@/formatar'
import { perfilCompleto, usePerfil, type Perfil } from '@/perfil'
import { cores, espaco, raio } from '@/tema'

export default function Agendar() {
  const params = useLocalSearchParams<{ servico?: string }>()
  const baixo = useSafeAreaInsets().bottom
  const { perfil, salvar } = usePerfil()

  const [servicos, setServicos] = useState<Servico[]>([])
  const [servico, setServico] = useState<Servico | null>(null)
  const [dias, setDias] = useState<DiaDisponivel[] | null>(null)
  const [dia, setDia] = useState<string | null>(null)
  const [horarios, setHorarios] = useState<string[] | null>(null)
  const [horario, setHorario] = useState<string | null>(null)
  const [dados, setDados] = useState<Perfil>(perfil)
  const [editandoDados, setEditandoDados] = useState(!perfilCompleto(perfil))
  const [tentouEnviar, setTentouEnviar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmado, setConfirmado] = useState<Agendamento | null>(null)
  const [recarregar, setRecarregar] = useState(0) // aumentar este número busca tudo de novo

  // Trocar serviço, dia ou recarregar limpa o que depende deles (mostra "carregando").
  function escolherServico(s: Servico) {
    setServico(s)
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
    listarDisponibilidade(servico.id, isoDoDia(new Date()))
      .then((lista) => {
        if (!ativo) return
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

  const erros = {
    nome: tentouEnviar && !nomeValido(dados.nome) ? 'Informe seu nome.' : '',
    telefone: tentouEnviar && !telefoneValido(dados.telefone) ? 'Ex.: (11) 98765-4321' : '',
    placa: tentouEnviar && !placaValida(dados.placa) ? 'Use ABC1234 ou ABC1D23.' : '',
  }

  async function confirmar() {
    setTentouEnviar(true)
    if (!servico || !horario) return
    if (!perfilCompleto(dados)) {
      setEditandoDados(true)
      return
    }
    setErro('')
    setEnviando(true)
    try {
      const resultado = await agendar({
        servico_id: servico.id,
        inicio: horario,
        cliente_nome: dados.nome.trim(),
        cliente_telefone: dados.telefone,
        placa: dados.placa,
      })
      await salvar(dados) // da próxima vez não precisa digitar de novo
      setConfirmado(resultado)
    } catch (e) {
      atualizarTudo() // alguém pegou o horário antes: atualiza as listas
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  if (confirmado) return <Confirmacao agendamento={confirmado} />

  const manha = horarios?.filter((h) => hora(h) < '12:00') ?? []
  const tarde = horarios?.filter((h) => hora(h) >= '12:00') ?? []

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
                  onPress={() => s.id !== servico?.id && escolherServico(s)}
                  style={[estilos.servico, ativo && estilos.servicoAtivo]}
                  accessibilityState={{ selected: ativo }}
                >
                  <Ionicons name={detalhe(s).icone} size={22} color={ativo ? cores.dourado : cores.petroleo} />
                  <Text style={[estilos.servicoNome, ativo && { color: cores.creme }]}>{s.nome}</Text>
                  <Text style={[estilos.servicoInfo, ativo && { color: cores.dourado }]}>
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
            </View>
          )}
        </Secao>

        {/* Seus dados ----------------------------------------------------- */}
        <Secao titulo="Seus dados">
          {editandoDados ? (
            <View style={estilos.cartao}>
              <Campo
                rotulo="Nome"
                placeholder="Como podemos te chamar?"
                autoComplete="name"
                value={dados.nome}
                onChangeText={(nome) => setDados({ ...dados, nome })}
                erro={erros.nome}
              />
              <Campo
                rotulo="Telefone / WhatsApp"
                placeholder="(11) 98765-4321"
                keyboardType="phone-pad"
                autoComplete="tel"
                value={dados.telefone}
                onChangeText={(t) => setDados({ ...dados, telefone: mascaraTelefone(t) })}
                erro={erros.telefone}
              />
              <Campo
                rotulo="Placa do carro"
                placeholder="ABC1D23"
                autoCapitalize="characters"
                autoCorrect={false}
                value={dados.placa}
                onChangeText={(p) => setDados({ ...dados, placa: limparPlaca(p) })}
                erro={erros.placa}
              />
              <Text style={estilos.suave}>Guardamos esses dados no seu celular para os próximos agendamentos.</Text>
            </View>
          ) : (
            <View style={[estilos.cartao, estilos.dadosResumo]}>
              <Ionicons name="person-circle" size={36} color={cores.petroleo} />
              <View style={{ flex: 1 }}>
                <Text style={estilos.dadosNome}>{dados.nome}</Text>
                <Text style={estilos.suave}>
                  {dados.telefone} · {dados.placa}
                </Text>
              </View>
              <Pressable onPress={() => setEditandoDados(true)} hitSlop={10}>
                <Text style={estilos.link}>Alterar</Text>
              </Pressable>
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
          <Text style={estilos.barraPreco}>{servico ? reais(servico.preco_centavos) : ''}</Text>
        </View>
        <Botao
          texto={horario ? `Confirmar às ${hora(horario)}` : 'Escolha um horário'}
          icone="checkmark-circle-outline"
          onPress={confirmar}
          carregando={enviando}
          desativado={!horario}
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
      <Text style={estilos.secao}>{titulo}</Text>
      {children}
    </View>
  )
}

function BotaoDia({ item, ativo, onPress }: { item: DiaDisponivel; ativo: boolean; onPress: () => void }) {
  const fechado = paraData(item.dia).getDay() === 0 // domingo
  const semVaga = item.livres === 0
  const hoje = item.dia === isoDoDia(new Date())
  return (
    <Pressable
      onPress={onPress}
      disabled={semVaga}
      style={[estilos.dia, ativo && estilos.diaAtivo, semVaga && { opacity: 0.4 }]}
      accessibilityState={{ selected: ativo, disabled: semVaga }}
    >
      <Text style={[estilos.diaSemana, ativo && { color: cores.marinho }]}>{hoje ? 'Hoje' : diaDaSemanaCurto(item.dia)}</Text>
      <Text style={[estilos.diaNumero, ativo && { color: cores.marinho }]}>{paraData(item.dia).getDate()}</Text>
      <Text style={[estilos.diaMes, ativo && { color: cores.marinho }]}>{mesCurto(item.dia)}</Text>
      <Text style={[estilos.diaVagas, ativo && { color: cores.marinho }]}>
        {fechado ? 'fechado' : semVaga ? 'lotado' : `${item.livres} vagas`}
      </Text>
    </Pressable>
  )
}

function GrupoHorarios(props: {
  titulo: string
  icone: 'sunny-outline' | 'partly-sunny-outline'
  lista: string[]
  escolhido: string | null
  onEscolher: (h: string) => void
}) {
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

function Confirmacao({ agendamento: a }: { agendamento: Agendamento }) {
  const linhas: [string, string][] = [
    ['Serviço', a.servico.nome],
    ['Data', dataPorExtenso(a.inicio.slice(0, 10))],
    ['Horário', `${hora(a.inicio)} às ${hora(a.fim)}`],
    ['Placa', a.placa],
    ['Valor', reais(a.servico.preco_centavos)],
    ['Código', `#${String(a.id).padStart(4, '0')}`],
  ]
  return (
    <ScrollView contentContainerStyle={[estilos.conteudo, { alignItems: 'stretch' }]}>
      <View style={estilos.check}>
        <Ionicons name="checkmark" size={44} color={cores.marinho} />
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
      {/* dismissTo fecha esta tela e volta para as abas já abertas, trocando para "Meus horários".
          (router.push/replace aqui empilharia uma segunda cópia das abas.) */}
      <Botao texto="Ver meus horários" icone="calendar-outline" onPress={() => router.dismissTo('/agendamentos')} />
      <Botao texto="Voltar ao início" variante="contorno" onPress={() => router.dismissTo('/')} />
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  conteudo: { padding: espaco, gap: 24, paddingBottom: 40 },
  secao: { fontSize: 13, fontWeight: '800', color: cores.azul, textTransform: 'uppercase', letterSpacing: 1 },
  suave: { color: cores.textoSuave, fontSize: 14 },
  link: { color: cores.petroleo, fontWeight: '700' },
  fita: { gap: 10, paddingRight: espaco },
  servico: {
    width: 150,
    padding: 14,
    gap: 6,
    borderRadius: raio.medio,
    backgroundColor: cores.branco,
    borderWidth: 1.5,
    borderColor: cores.cremeEscuro,
  },
  servicoAtivo: { backgroundColor: cores.azul, borderColor: cores.azul },
  servicoNome: { fontWeight: '700', color: cores.texto, fontSize: 15 },
  servicoInfo: { color: cores.textoSuave, fontSize: 12 },
  dia: {
    width: 68,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
    borderRadius: raio.medio,
    backgroundColor: cores.branco,
    borderWidth: 1.5,
    borderColor: cores.cremeEscuro,
  },
  diaAtivo: { backgroundColor: cores.dourado, borderColor: cores.dourado },
  diaSemana: { fontSize: 12, fontWeight: '600', color: cores.textoSuave },
  diaNumero: { fontSize: 22, fontWeight: '800', color: cores.texto },
  diaMes: { fontSize: 12, color: cores.textoSuave },
  diaVagas: { fontSize: 10, color: cores.petroleo, marginTop: 4, fontWeight: '600' },
  horarios: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  horario: {
    width: '23%', // 4 por linha
    flexGrow: 0,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: raio.pequeno,
    backgroundColor: cores.branco,
    borderWidth: 1.5,
    borderColor: cores.cremeEscuro,
  },
  horarioAtivo: { backgroundColor: cores.petroleo, borderColor: cores.petroleo },
  horarioTexto: { fontWeight: '700', fontSize: 15, color: cores.azul },
  cartao: {
    backgroundColor: cores.branco,
    borderRadius: raio.medio,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: cores.cremeEscuro,
  },
  dadosResumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dadosNome: { fontWeight: '700', fontSize: 16, color: cores.texto },
  barra: {
    backgroundColor: cores.branco,
    paddingHorizontal: espaco,
    paddingTop: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: cores.cremeEscuro,
  },
  barraResumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barraServico: { fontWeight: '700', color: cores.texto },
  barraQuando: { color: cores.textoSuave, fontSize: 13 },
  barraPreco: { fontWeight: '800', fontSize: 18, color: cores.azul },
  check: {
    alignSelf: 'center',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: cores.dourado,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  confirmadoTitulo: { fontSize: 24, fontWeight: '800', color: cores.marinho, textAlign: 'center' },
  linhaResumo: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  valorResumo: { fontWeight: '700', color: cores.texto, flexShrink: 1, textAlign: 'right' },
})
