// "Meus horários": os próximos agendamentos da conta logada, com opção de cancelar.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'

import { cancelarAgendamento, meusAgendamentos, type Agendamento } from '@/api'
import { Botao, CartaoAgendamento, Carregando, MensagemErro, avisar, confirmar } from '@/componentes'
import { dataCurta, hora } from '@/formatar'
import { type Cores, espaco, useCores, useEstilos } from '@/tema'

export default function MeusHorarios() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const [lista, setLista] = useState<Agendamento[] | null>(null)
  const [erro, setErro] = useState('')
  const [atualizando, setAtualizando] = useState(false)
  const [cancelando, setCancelando] = useState<number | null>(null)

  const carregar = useCallback(async () => {
    setErro('')
    try {
      setLista(await meusAgendamentos())
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  async function cancelar(a: Agendamento) {
    const quando = `${dataCurta(a.inicio.slice(0, 10))} às ${hora(a.inicio)}`
    const ok = await confirmar('Cancelar agendamento?', `${a.servico.nome}\n${quando}`, 'Cancelar horário')
    if (!ok) return
    setCancelando(a.id)
    try {
      await cancelarAgendamento(a.id)
      setLista((atual) => atual?.filter((x) => x.id !== a.id) ?? null)
    } catch (e) {
      avisar('Não deu para cancelar', (e as Error).message)
    } finally {
      setCancelando(null)
    }
  }

  return (
    <FlatList
      data={lista ?? []}
      keyExtractor={(a) => String(a.id)}
      contentContainerStyle={estilos.lista}
      refreshControl={
        <RefreshControl
          tintColor={cores.ciano}
          refreshing={atualizando}
          onRefresh={async () => {
            setAtualizando(true)
            await carregar()
            setAtualizando(false)
          }}
        />
      }
      ListHeaderComponent={
        <>
          {!!erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}
          {lista === null && !erro && <Carregando texto="Buscando seus horários…" />}
        </>
      }
      ListEmptyComponent={
        lista !== null ? (
          <View style={estilos.vazio}>
            <Ionicons name="calendar-clear-outline" size={56} color={cores.ciano} />
            <Text style={estilos.vazioTitulo}>Nenhum horário marcado</Text>
            <Text style={estilos.vazioTexto}>Que tal deixar o carro brilhando essa semana?</Text>
            <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
              <Botao texto="Agendar agora" onPress={() => router.push('/agendar')} />
            </View>
          </View>
        ) : undefined
      }
      renderItem={({ item, index }) => (
        <CartaoAgendamento agendamento={item} destaque={index === 0}>
          <View style={{ marginTop: 10 }}>
            <Botao
              texto="Cancelar"
              variante="perigo"
              icone="close-circle-outline"
              carregando={cancelando === item.id}
              onPress={() => cancelar(item)}
            />
          </View>
        </CartaoAgendamento>
      )}
    />
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    lista: { padding: espaco, gap: 12, flexGrow: 1 },
    vazio: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
    vazioTitulo: { fontSize: 20, fontWeight: '800', color: cores.texto },
    vazioTexto: { fontSize: 15, color: cores.textoSuave, textAlign: 'center' },
  })
