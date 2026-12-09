// Tela de login: telefone + senha.
// Ao entrar, o Stack.Protected (em _layout.tsx) leva sozinho para o Início.
import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AVISO_SERVIDOR_ACORDANDO, Botao, BotaoWhatsApp, Campo, Logo, MensagemErro, useDemorando } from '@/componentes'
import { mascaraTelefone, senhaValida, telefoneValido } from '@/formatar'
import { useLoja } from '@/loja'
import { useSessao } from '@/sessao'
import { type Cores, espaco, useCores, useEstilos } from '@/tema'

export default function Entrar() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const { entrar } = useSessao()
  const loja = useLoja()
  const insets = useSafeAreaInsets()
  const [telefone, setTelefone] = useState('')
  const [senha, setSenha] = useState('')
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const demorando = useDemorando(enviando)

  async function enviar() {
    setTentou(true)
    if (!telefoneValido(telefone) || !senhaValida(senha)) return
    setErro('')
    setEnviando(true)
    try {
      await entrar(telefone, senha)
    } catch (e) {
      setErro((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[estilos.conteudo, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Logo larguraMaxima={440} />
        {!!loja && <Text style={estilos.slogan}>{loja.funcionamento}</Text>}

        <View style={{ gap: 4 }}>
          <Text style={estilos.titulo}>Entrar</Text>
          <Text style={estilos.subtitulo}>Agende sua lavagem em poucos toques.</Text>
        </View>

        <View style={{ gap: 14 }}>
          {!!erro && <MensagemErro texto={erro} />}
          <Campo
            rotulo="Telefone / WhatsApp"
            icone="call-outline"
            placeholder="(11) 98765-4321"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={telefone}
            onChangeText={(t) => setTelefone(mascaraTelefone(t))}
            erro={tentou && !telefoneValido(telefone) ? 'Ex.: (11) 98765-4321' : ''}
          />
          <Campo
            rotulo="Senha"
            icone="lock-closed-outline"
            placeholder="Sua senha"
            senha
            autoComplete="current-password"
            textContentType="password"
            value={senha}
            onChangeText={setSenha}
            onSubmitEditing={enviar}
            returnKeyType="go"
            erro={tentou && !senhaValida(senha) ? 'A senha tem pelo menos 6 caracteres.' : ''}
          />
        </View>

        <Botao texto="Entrar" icone="log-in-outline" onPress={enviar} carregando={enviando} />
        {demorando && <Text style={estilos.aviso}>{AVISO_SERVIDOR_ACORDANDO}</Text>}

        <Pressable onPress={() => router.push('/cadastro')} style={estilos.link} hitSlop={8}>
          <Text style={estilos.linkTexto}>
            Ainda não tem conta? <Text style={{ color: cores.ciano, fontWeight: '800' }}>Criar conta</Text>
          </Text>
        </Pressable>
        <BotaoWhatsApp discreto texto="Dúvidas? Fale com a gente no WhatsApp" mensagem="Olá! Tenho uma dúvida sobre o lava jato." />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    conteudo: { flexGrow: 1, justifyContent: 'center', padding: espaco + 8, gap: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
    slogan: { color: cores.gelo, textAlign: 'center', marginTop: -12, fontSize: 13 },
    titulo: { fontSize: 28, fontWeight: '800', color: cores.texto },
    subtitulo: { fontSize: 15, color: cores.textoSuave },
    aviso: { color: cores.gelo, textAlign: 'center', fontSize: 13, marginTop: -8 },
    link: { alignItems: 'center', paddingVertical: 8 },
    linkTexto: { color: cores.textoSuave, fontSize: 15 },
  })
