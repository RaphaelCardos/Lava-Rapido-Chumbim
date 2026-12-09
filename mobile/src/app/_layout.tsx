// Layout raiz: envolve o app todo.
// - SessaoProvider: sabe quem está logado e deixa isso disponível para todas as telas.
// - Stack: uma "pilha" de telas.
// - Stack.Protected: separa o que cada pessoa pode ver.
//     sem login -> só "entrar" e "cadastro"
//     com login -> as abas e "agendar"
//   Quando a pessoa entra ou sai, o Expo Router troca de tela sozinho (redirectTo).
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'

import { SessaoProvider, useSessao } from '@/sessao'
import { TemaProvider, useCores, useTema } from '@/tema'

export default function LayoutRaiz() {
  return (
    <TemaProvider>
      <SessaoProvider>
        <Navegacao />
      </SessaoProvider>
    </TemaProvider>
  )
}

function Navegacao() {
  const cores = useCores()
  const { tema } = useTema()
  const { carregado, cliente } = useSessao()

  // Enquanto lê o login guardado (milissegundos), mostra só o fundo preto, igual à abertura.
  if (!carregado) return <View style={{ flex: 1, backgroundColor: cores.preto }} />

  return (
    <>
    {/* Ícones da barra de status (hora, bateria): claros no tema escuro e escuros no claro */}
    <StatusBar style={tema === 'claro' ? 'dark' : 'light'} />
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: cores.fundo },
        headerTintColor: cores.texto,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: cores.fundo },
      }}
    >
      {/* Abertura com o logo (sempre a primeira tela) */}
      <Stack.Screen name="index" options={{ headerShown: false, animation: 'fade' }} />

      <Stack.Protected guard={!cliente} redirectTo="/inicio">
        <Stack.Screen name="entrar" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="cadastro" options={{ title: 'Criar conta', headerBackTitle: 'Voltar' }} />
      </Stack.Protected>

      <Stack.Protected guard={!!cliente} redirectTo="/entrar">
        <Stack.Screen name="(abas)" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="agendar" options={{ title: 'Agendar', headerBackTitle: 'Voltar' }} />
      </Stack.Protected>
    </Stack>
    </>
  )
}
