// "Meus horários": os próximos agendamentos do cliente, com opção de cancelar.
// A busca é pelo telefone salvo no perfil.
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'

import { cancelarAgendamento, meusAgendamentos, type Agendamento } from '@/api'
import { Botao, CartaoAgendamento, Carregando, MensagemErro, avisar, confirmar } from '@/componentes'
import { dataCurta, hora, telefoneValido } from '@/formatar'
import { usePerfil } from '@/perfil'
import { cores, espaco } from '@/tema'

export default function MeusHorarios() {
  const { perfil } = usePerfil()
  const [lista, setLista] = useState<Agendamento[] | null>(null)
  const [erro, setErro] = useState('')
  const [atualizando, setAtualizando] = useState(false)
  const [cancelando, setCancelando] = useState<number | null>(null)
  const temTelefone = telefoneValido(perfil.telefone)

  const carregar = useCallback(async () => {
    if (!temTelefone) return
    setErro('')
    try {
      setLista(await meusAgendamentos(perfil.telefone))
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [perfil.telefone, temTelefone])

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
      await cancelarAgendamento(a.id, perfil.telefone)
      setLista((atual) => atual?.filter((x) => x.id !== a.id) ?? null)
    } catch (e) {
      avisar('Não deu para cancelar', (e as Error).message)
    } finally {
      setCancelando(null)
    }
  }

  if (!temTelefone) {
    return (
      <Vazio
        icone="person-add-outline"
        titulo="Quem é você?"
        texto="Faça seu primeiro agendamento ou preencha seu perfil para ver seus horários aqui."
        botao="Preencher perfil"
        onPress={() => router.navigate('/perfil')}
      />
    )
  }

  return (
    <FlatList
      data={lista ?? []}
      keyExtractor={(a) => String(a.id)}
      contentContainerStyle={estilos.lista}
      refreshControl={
        <RefreshControl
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
          <Vazio
            icone="calendar-clear-outline"
            titulo="Nenhum horário marcado"
            texto="Que tal deixar o carro brilhando essa semana?"
            botao="Agendar agora"
            onPress={() => router.push('/agendar')}
          />
        ) : undefined
      }
      renderItem={({ item, index }) => (
        <CartaoAgendamento agendamento={item} destaque={index === 0}>
          <View style={{ marginTop: 10 }}>
            <Botao
              texto="Cancelar"
              variante={index === 0 ? 'contornoClaro' : 'contorno'}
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

function Vazio(props: {
  icone: 'person-add-outline' | 'calendar-clear-outline'
  titulo: string
  texto: string
  botao: string
  onPress: () => void
}) {
  return (
    <View style={estilos.vazio}>
      <Ionicons name={props.icone} size={56} color={cores.dourado} />
      <Text style={estilos.vazioTitulo}>{props.titulo}</Text>
      <Text style={estilos.vazioTexto}>{props.texto}</Text>
      <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
        <Botao texto={props.botao} onPress={props.onPress} />
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  lista: { padding: espaco, gap: 12, flexGrow: 1 },
  vazio: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  vazioTitulo: { fontSize: 20, fontWeight: '800', color: cores.marinho },
  vazioTexto: { fontSize: 15, color: cores.textoSuave, textAlign: 'center' },
})
