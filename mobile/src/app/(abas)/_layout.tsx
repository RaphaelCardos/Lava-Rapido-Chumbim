// As abas da parte de baixo da tela: Início, Meus horários e Perfil.
// O nome da pasta entre parênteses, "(abas)", não aparece no endereço da tela.
import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import type { ColorValue } from 'react-native'

import type { NomeIcone } from '@/componentes'
import { useCores } from '@/tema'

const icone = (nome: NomeIcone) =>
  function Icone({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={nome} color={color as string} size={size} />
  }

export default function LayoutAbas() {
  const cores = useCores()
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: cores.fundo },
        headerTintColor: cores.texto,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: cores.fundo, borderTopColor: cores.borda },
        tabBarActiveTintColor: cores.ciano,
        tabBarInactiveTintColor: cores.textoSuave,
        sceneStyle: { backgroundColor: cores.fundo },
      }}
    >
      <Tabs.Screen name="inicio" options={{ title: 'Início', headerShown: false, tabBarIcon: icone('home') }} />
      <Tabs.Screen name="agendamentos" options={{ title: 'Meus horários', tabBarIcon: icone('calendar') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('person-circle') }} />
    </Tabs>
  )
}
