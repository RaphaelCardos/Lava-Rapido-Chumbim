// Tela inicial: saudação, próximo agendamento e lista de serviços.
// Tocar num serviço já abre o agendamento com ele escolhido.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { listarServicos, meusAgendamentos, type Agendamento, type Servico } from '@/api'
import { CartaoAgendamento, Carregando, MensagemErro, detalhe } from '@/componentes'
import { reais, saudacao, telefoneValido } from '@/formatar'
import { usePerfil } from '@/perfil'
import { cores, espaco, raio } from '@/tema'

export default function Inicio() {
  const topo = useSafeAreaInsets().top
  const { perfil } = usePerfil()
  const [servicos, setServicos] = useState<Servico[] | null>(null)
  const [proximo, setProximo] = useState<Agendamento | null>(null)
  const [erro, setErro] = useState('')
  const [atualizando, setAtualizando] = useState(false)

  const carregar = useCallback(async () => {
    setErro('')
    try {
      setServicos(await listarServicos())
      // Só dá para buscar "meus agendamentos" se o telefone já estiver salvo no perfil.
      if (telefoneValido(perfil.telefone)) {
        const meus = await meusAgendamentos(perfil.telefone)
        setProximo(meus[0] ?? null)
      } else {
        setProximo(null)
      }
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [perfil.telefone])

  // Recarrega sempre que a tela aparece (ex.: ao voltar de um agendamento).
  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  async function puxarParaAtualizar() {
    setAtualizando(true)
    await carregar()
    setAtualizando(false)
  }

  const agendar = (s?: Servico) =>
    router.push(s ? { pathname: '/agendar', params: { servico: String(s.id) } } : '/agendar')

  const primeiroNome = perfil.nome.split(' ')[0]

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxarParaAtualizar} tintColor={cores.creme} />}
    >
      {/* Topo escuro ----------------------------------------------------- */}
      <View style={[estilos.topo, { paddingTop: topo + 20 }]}>
        <View style={estilos.marca}>
          <Ionicons name="water" size={18} color={cores.dourado} />
          <Text style={estilos.marcaTexto}>LAVA JATO</Text>
        </View>
        <Text style={estilos.ola}>
          {saudacao()}
          {primeiroNome ? `, ${primeiroNome}` : ''}!
        </Text>
        <Text style={estilos.subtitulo}>Seu carro brilhando, sem pegar fila.</Text>

        <Pressable style={({ pressed }) => [estilos.botaoAgendar, pressed && { opacity: 0.85 }]} onPress={() => agendar()}>
          <Ionicons name="calendar-outline" size={20} color={cores.marinho} />
          <Text style={estilos.botaoAgendarTexto}>Agendar horário</Text>
          <Ionicons name="arrow-forward" size={20} color={cores.marinho} />
        </Pressable>
      </View>

      <View style={estilos.corpo}>
        {!!erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}

        {/* Próximo agendamento ------------------------------------------ */}
        {proximo && (
          <View style={{ gap: 10 }}>
            <Text style={estilos.secao}>Seu próximo horário</Text>
            <Pressable onPress={() => router.navigate('/agendamentos')}>
              <CartaoAgendamento agendamento={proximo} destaque />
            </Pressable>
          </View>
        )}

        {/* Serviços ----------------------------------------------------- */}
        <View style={{ gap: 10 }}>
          <Text style={estilos.secao}>Serviços</Text>
          {servicos === null && !erro && <Carregando texto="Carregando serviços…" />}
          {servicos?.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => agendar(s)}
              style={({ pressed }) => [estilos.servico, pressed && { backgroundColor: cores.cremeEscuro }]}
            >
              <View style={estilos.servicoIcone}>
                <Ionicons name={detalhe(s).icone} size={24} color={cores.creme} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={estilos.servicoNome}>{s.nome}</Text>
                <Text style={estilos.servicoDesc}>{detalhe(s).descricao}</Text>
                <Text style={estilos.servicoDuracao}>
                  <Ionicons name="time-outline" size={12} /> {s.duracao_minutos} min
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Text style={estilos.preco}>{reais(s.preco_centavos)}</Text>
                <Text style={estilos.link}>Agendar</Text>
              </View>
            </Pressable>
          ))}
        </View>

        {/* Informações -------------------------------------------------- */}
        <View style={estilos.info}>
          <Ionicons name="time-outline" size={20} color={cores.petroleo} />
          <View style={{ flex: 1 }}>
            <Text style={estilos.infoTitulo}>Segunda a sábado, das 8h às 18h</Text>
            <Text style={estilos.servicoDesc}>Domingo fechado · Pagamento no local (dinheiro, Pix ou cartão)</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  topo: {
    backgroundColor: cores.marinho,
    paddingHorizontal: espaco + 4,
    paddingBottom: 28,
    borderBottomLeftRadius: raio.grande,
    borderBottomRightRadius: raio.grande,
    gap: 6,
  },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  marcaTexto: { color: cores.dourado, fontWeight: '800', letterSpacing: 3, fontSize: 13 },
  ola: { color: cores.creme, fontSize: 28, fontWeight: '800' },
  subtitulo: { color: '#aab6c2', fontSize: 15 },
  botaoAgendar: {
    marginTop: 18,
    backgroundColor: cores.dourado,
    borderRadius: raio.medio,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  botaoAgendarTexto: { flex: 1, color: cores.marinho, fontSize: 17, fontWeight: '800' },
  corpo: { padding: espaco, gap: 24 },
  secao: { fontSize: 13, fontWeight: '800', color: cores.azul, textTransform: 'uppercase', letterSpacing: 1 },
  servico: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: cores.branco,
    borderRadius: raio.medio,
    padding: 14,
    borderWidth: 1,
    borderColor: cores.cremeEscuro,
  },
  servicoIcone: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: cores.petroleo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  servicoNome: { fontSize: 16, fontWeight: '700', color: cores.texto },
  servicoDesc: { fontSize: 13, color: cores.textoSuave },
  servicoDuracao: { fontSize: 12, color: cores.petroleo, fontWeight: '600', marginTop: 2 },
  preco: { fontSize: 16, fontWeight: '800', color: cores.azul },
  link: { fontSize: 13, fontWeight: '700', color: cores.petroleo },
  info: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderRadius: raio.medio,
    padding: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: cores.dourado,
  },
  infoTitulo: { fontWeight: '700', color: cores.texto },
})
