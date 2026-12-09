// Tela inicial: logo, saudação, próximo agendamento e serviços (tudo vindo da API).
// Tocar num serviço já abre o agendamento com ele escolhido.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { listarServicos, meusAgendamentos, type Agendamento, type Servico } from '@/api'
import { BotaoWhatsApp, CartaoAgendamento, Carregando, Logo, MensagemErro, TituloSecao, iconeDoServico } from '@/componentes'
import { reais, saudacao } from '@/formatar'
import { useLoja } from '@/loja'
import { useSessao } from '@/sessao'
import { type Cores, espaco, raio, useCores, useEstilos } from '@/tema'

export default function Inicio() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const topo = useSafeAreaInsets().top
  const { cliente } = useSessao()
  const loja = useLoja()
  const [servicos, setServicos] = useState<Servico[] | null>(null)
  const [proximo, setProximo] = useState<Agendamento | null>(null)
  const [erro, setErro] = useState('')
  const [atualizando, setAtualizando] = useState(false)

  const carregar = useCallback(async () => {
    setErro('')
    try {
      const [lista, meus] = await Promise.all([listarServicos(), meusAgendamentos()])
      setServicos(lista)
      setProximo(meus[0] ?? null)
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [])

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

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxarParaAtualizar} tintColor={cores.ciano} />}
    >
      {/* Topo com o logo ------------------------------------------------- */}
      <View style={[estilos.topo, { paddingTop: topo + 8 }]}>
        <Logo larguraMaxima={340} margem={120} />
        <Text style={estilos.ola}>
          {saudacao()}, {cliente?.nome.split(' ')[0]}!
        </Text>
        {!!loja && <Text style={estilos.subtitulo}>{loja.slogan}.</Text>}

        <Pressable style={({ pressed }) => [estilos.botaoAgendar, pressed && { opacity: 0.85 }]} onPress={() => agendar()}>
          <Ionicons name="calendar-outline" size={20} color={cores.branco} />
          <Text style={estilos.botaoAgendarTexto}>Agendar horário</Text>
          <Ionicons name="arrow-forward" size={20} color={cores.branco} />
        </Pressable>
      </View>

      <View style={estilos.corpo}>
        {!!erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}

        {/* Próximo agendamento ------------------------------------------ */}
        {proximo && (
          <View style={{ gap: 10 }}>
            <TituloSecao>Seu próximo horário</TituloSecao>
            <Pressable onPress={() => router.navigate('/agendamentos')}>
              <CartaoAgendamento agendamento={proximo} destaque />
            </Pressable>
          </View>
        )}

        {/* Serviços ----------------------------------------------------- */}
        <View style={{ gap: 10 }}>
          <TituloSecao>Serviços</TituloSecao>
          {servicos === null && !erro && <Carregando texto="Carregando serviços…" />}
          {servicos?.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => agendar(s)}
              style={({ pressed }) => [estilos.servico, pressed && { borderColor: cores.azul }]}
            >
              <View style={estilos.servicoIcone}>
                <Ionicons name={iconeDoServico(s.icone)} size={24} color={cores.ciano} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={estilos.servicoNome}>{s.nome}</Text>
                {!!s.descricao && <Text style={estilos.servicoDesc}>{s.descricao}</Text>}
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

        {/* Informações da loja (vêm da API) ------------------------------ */}
        {!!loja && (
          <View style={estilos.info}>
            <Ionicons name="time-outline" size={20} color={cores.ciano} />
            <View style={{ flex: 1 }}>
              <Text style={estilos.infoTitulo}>{loja.funcionamento}</Text>
              <Text style={estilos.servicoDesc}>{loja.pagamento}</Text>
            </View>
          </View>
        )}

        {/* WhatsApp: some sozinho se a loja não tiver número ------------- */}
        {!!loja?.whatsapp && (
          <View style={{ gap: 10 }}>
            <TituloSecao>Dúvidas?</TituloSecao>
            <BotaoWhatsApp mensagem={`Olá! Sou ${cliente?.nome ?? 'cliente'} e tenho uma dúvida.`} />
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    topo: {
      paddingHorizontal: espaco + 4,
      paddingBottom: 24,
      gap: 4,
      borderBottomWidth: 1,
      borderBottomColor: cores.borda,
    },
    ola: { color: cores.texto, fontSize: 26, fontWeight: '800' },
    subtitulo: { color: cores.gelo, fontSize: 15 },
    botaoAgendar: {
      marginTop: 18,
      backgroundColor: cores.botao,
      borderRadius: raio.medio,
      paddingVertical: 16,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      shadowColor: cores.azul,
      shadowOpacity: 0.6,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 0 },
      elevation: 6,
    },
    botaoAgendarTexto: { flex: 1, color: cores.branco, fontSize: 17, fontWeight: '800' },
    corpo: { padding: espaco, gap: 24 },
    servico: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: cores.superficie,
      borderRadius: raio.medio,
      padding: 14,
      borderWidth: 1,
      borderColor: cores.borda,
    },
    servicoIcone: {
      width: 48,
      height: 48,
      borderRadius: 14,
      backgroundColor: cores.superficieAlta,
      borderWidth: 1,
      borderColor: cores.azulProfundo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    servicoNome: { fontSize: 16, fontWeight: '700', color: cores.texto },
    servicoDesc: { fontSize: 13, color: cores.textoSuave },
    servicoDuracao: { fontSize: 12, color: cores.gelo, fontWeight: '600', marginTop: 2 },
    preco: { fontSize: 16, fontWeight: '800', color: cores.texto },
    link: { fontSize: 13, fontWeight: '700', color: cores.ciano },
    info: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
      borderRadius: raio.medio,
      padding: 14,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: cores.azulProfundo,
    },
    infoTitulo: { fontWeight: '700', color: cores.texto },
  })
