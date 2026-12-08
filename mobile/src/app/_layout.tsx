// Layout raiz: envolve o app todo.
// - PerfilProvider: deixa os dados do cliente disponíveis para todas as telas.
// - Stack: uma "pilha" de telas. As abas ficam embaixo; "agendar" abre por cima delas.
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

import { PerfilProvider } from '@/perfil'
import { cores } from '@/tema'

export default function LayoutRaiz() {
  return (
    <PerfilProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: cores.marinho },
          headerTintColor: cores.creme,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: cores.creme },
        }}
      >
        <Stack.Screen name="(abas)" options={{ headerShown: false }} />
        <Stack.Screen name="agendar" options={{ title: 'Agendar', headerBackTitle: 'Voltar' }} />
      </Stack>
    </PerfilProvider>
  )
}
