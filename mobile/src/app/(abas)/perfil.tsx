// Perfil: nome e placa ficam salvos na conta (no servidor). O telefone é o login, então não muda aqui.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'

import { API_URL } from '@/api'
import { Botao, Campo, MensagemErro, SeletorDeTema, TituloSecao, confirmar } from '@/componentes'
import { limparPlaca, mascaraTelefone, nomeValido, placaValida } from '@/formatar'
import { useSessao } from '@/sessao'
import { type Cores, espaco, raio, useEstilos } from '@/tema'

export default function TelaPerfil() {
  const estilos = useEstilos(criarEstilos)
  const { cliente, atualizarPerfil, sair } = useSessao()
  const [nome, setNome] = useState(cliente?.nome ?? '')
  const [placa, setPlaca] = useState(cliente?.placa ?? '')
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar() {
    setTentou(true)
    if (!nomeValido(nome) || !placaValida(placa)) return
    setErro('')
    setSalvando(true)
    try {
      await atualizarPerfil({ nome: nome.trim(), placa })
      setSalvo(true)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function sairDaConta() {
    if (await confirmar('Sair da conta?', 'Você vai precisar entrar de novo com telefone e senha.', 'Sair')) {
      await sair() // o Stack.Protected leva para a tela de entrar
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        <View style={estilos.avatar}>
          <Text style={estilos.avatarLetra}>{nome.trim().charAt(0).toUpperCase() || '?'}</Text>
        </View>
        <Text style={estilos.telefone}>
          <Ionicons name="call-outline" size={14} /> {mascaraTelefone(cliente?.telefone ?? '')}
        </Text>

        {!!erro && <MensagemErro texto={erro} />}

        <View style={estilos.cartao}>
          <Campo
            rotulo="Nome"
            icone="person-outline"
            value={nome}
            onChangeText={(t) => {
              setNome(t)
              setSalvo(false)
            }}
            erro={tentou && !nomeValido(nome) ? 'Informe seu nome.' : ''}
          />
          <Campo
            rotulo="Placa do carro"
            icone="car-outline"
            autoCapitalize="characters"
            autoCorrect={false}
            value={placa}
            onChangeText={(p) => {
              setPlaca(limparPlaca(p))
              setSalvo(false)
            }}
            erro={tentou && !placaValida(placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
          />
        </View>

        <Botao
          texto={salvo ? 'Salvo!' : 'Salvar'}
          icone={salvo ? 'checkmark' : 'save-outline'}
          onPress={salvar}
          carregando={salvando}
        />
        <View style={{ gap: 10, marginTop: 8 }}>
          <TituloSecao>Aparência</TituloSecao>
          <SeletorDeTema />
          <Text style={estilos.dica}>{`"Automático" segue o tema claro/escuro do seu celular.`}</Text>
        </View>

        <Botao texto="Sair da conta" variante="perigo" icone="log-out-outline" onPress={sairDaConta} />

        <Text style={estilos.servidor}>Servidor: {API_URL}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    conteudo: { padding: espaco, gap: 16 },
    avatar: {
      alignSelf: 'center',
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: cores.superficieAlta,
      borderWidth: 2,
      borderColor: cores.ciano,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    avatarLetra: { color: cores.ciano, fontSize: 36, fontWeight: '800' },
    telefone: { color: cores.textoSuave, textAlign: 'center', marginBottom: 4 },
    cartao: {
      backgroundColor: cores.superficie,
      borderRadius: raio.medio,
      padding: 16,
      gap: 14,
      borderWidth: 1,
      borderColor: cores.borda,
    },
    dica: { color: cores.textoSuave, fontSize: 13 },
    servidor: { color: cores.textoSuave, fontSize: 11, textAlign: 'center' },
  })
