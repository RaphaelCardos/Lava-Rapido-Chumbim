// As abas da parte de baixo da tela: Início, Meus horários e Perfil.
// O nome da pasta entre parênteses, "(abas)", não aparece no endereço da tela.
import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import type { ColorValue } from 'react-native'

import type { NomeIcone } from '@/componentes'
import { cores } from '@/tema'

const icone = (nome: NomeIcone) =>
  function Icone({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={nome} color={color as string} size={size} />
  }

export default function LayoutAbas() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: cores.marinho },
        headerTintColor: cores.creme,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: cores.marinho, borderTopColor: cores.azul },
        tabBarActiveTintColor: cores.dourado,
        tabBarInactiveTintColor: '#8d98a6',
        sceneStyle: { backgroundColor: cores.creme },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', headerShown: false, tabBarIcon: icone('home') }} />
      <Tabs.Screen name="agendamentos" options={{ title: 'Meus horários', tabBarIcon: icone('calendar') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('person-circle') }} />
    </Tabs>
  )
}
