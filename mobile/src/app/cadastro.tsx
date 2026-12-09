// Criar conta: nome, telefone, placa e senha.
// Ao terminar, a pessoa já fica logada e o Stack.Protected leva para o Início.
import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { AVISO_SERVIDOR_ACORDANDO, Botao, Campo, MensagemErro, useDemorando } from '@/componentes'
import { limparPlaca, mascaraTelefone, nomeValido, placaValida, senhaValida, telefoneValido } from '@/formatar'
import { useSessao } from '@/sessao'
import { type Cores, espaco, useCores, useEstilos } from '@/tema'

export default function Cadastro() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const { cadastrar } = useSessao()
  const [dados, setDados] = useState({ nome: '', telefone: '', placa: '', senha: '' })
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const demorando = useDemorando(enviando)

  const erros = {
    nome: tentou && !nomeValido(dados.nome) ? 'Informe seu nome.' : '',
    telefone: tentou && !telefoneValido(dados.telefone) ? 'Ex.: (11) 98765-4321' : '',
    placa: tentou && !placaValida(dados.placa) ? 'Use ABC1234 ou ABC1D23.' : '',
    senha: tentou && !senhaValida(dados.senha) ? 'Use pelo menos 6 caracteres.' : '',
  }

  async function enviar() {
    setTentou(true)
    if (!nomeValido(dados.nome) || !telefoneValido(dados.telefone) || !placaValida(dados.placa) || !senhaValida(dados.senha)) {
      return
    }
    setErro('')
    setEnviando(true)
    try {
      await cadastrar({ ...dados, nome: dados.nome.trim() })
    } catch (e) {
      setErro((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        <Text style={estilos.subtitulo}>Leva menos de um minuto. Depois é só escolher o horário.</Text>

        {!!erro && <MensagemErro texto={erro} />}

        <View style={{ gap: 14 }}>
          <Campo
            rotulo="Nome"
            icone="person-outline"
            placeholder="Como podemos te chamar?"
            autoComplete="name"
            textContentType="name"
            value={dados.nome}
            onChangeText={(nome) => setDados({ ...dados, nome })}
            erro={erros.nome}
          />
          <Campo
            rotulo="Telefone / WhatsApp"
            icone="call-outline"
            placeholder="(11) 98765-4321"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={dados.telefone}
            onChangeText={(t) => setDados({ ...dados, telefone: mascaraTelefone(t) })}
            erro={erros.telefone}
          />
          <Campo
            rotulo="Placa do carro"
            icone="car-outline"
            placeholder="ABC1D23"
            autoCapitalize="characters"
            autoCorrect={false}
            value={dados.placa}
            onChangeText={(p) => setDados({ ...dados, placa: limparPlaca(p) })}
            erro={erros.placa}
          />
          <Campo
            rotulo="Senha"
            icone="lock-closed-outline"
            placeholder="Mínimo de 6 caracteres"
            senha
            autoComplete="new-password"
            textContentType="newPassword"
            value={dados.senha}
            onChangeText={(senha) => setDados({ ...dados, senha })}
            onSubmitEditing={enviar}
            returnKeyType="go"
            erro={erros.senha}
          />
        </View>

        <Botao texto="Criar conta" icone="checkmark-circle-outline" onPress={enviar} carregando={enviando} />
        {demorando && <Text style={estilos.aviso}>{AVISO_SERVIDOR_ACORDANDO}</Text>}

        <Pressable onPress={() => router.back()} style={estilos.link} hitSlop={8}>
          <Text style={estilos.linkTexto}>
            Já tem conta? <Text style={{ color: cores.ciano, fontWeight: '800' }}>Entrar</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    conteudo: { padding: espaco + 8, gap: 22, paddingBottom: 48, maxWidth: 520, width: '100%', alignSelf: 'center' },
    subtitulo: { fontSize: 15, color: cores.textoSuave },
    aviso: { color: cores.gelo, textAlign: 'center', fontSize: 13, marginTop: -8 },
    link: { alignItems: 'center', paddingVertical: 8 },
    linkTexto: { color: cores.textoSuave, fontSize: 15 },
  })
