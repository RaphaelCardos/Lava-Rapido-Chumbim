// Perfil: nome, telefone e placa, salvos no celular (AsyncStorage).
import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'

import { API_URL } from '@/api'
import { Botao, Campo } from '@/componentes'
import { limparPlaca, mascaraTelefone, nomeValido, placaValida, telefoneValido } from '@/formatar'
import { perfilCompleto, usePerfil, type Perfil } from '@/perfil'
import { cores, espaco, raio } from '@/tema'

export default function TelaPerfil() {
  const { perfil, salvar } = usePerfil()
  const [dados, setDados] = useState<Perfil>(perfil)
  const [tentou, setTentou] = useState(false)
  const [salvo, setSalvo] = useState(false)

  function mudar(novo: Partial<Perfil>) {
    setDados({ ...dados, ...novo })
    setSalvo(false)
  }

  async function enviar() {
    setTentou(true)
    if (!perfilCompleto(dados)) return
    await salvar(dados)
    setSalvo(true)
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        <View style={estilos.avatar}>
          <Text style={estilos.avatarLetra}>{dados.nome.trim().charAt(0).toUpperCase() || '?'}</Text>
        </View>

        <View style={estilos.cartao}>
          <Campo
            rotulo="Nome"
            placeholder="Como podemos te chamar?"
            autoComplete="name"
            value={dados.nome}
            onChangeText={(nome) => mudar({ nome })}
            erro={tentou && !nomeValido(dados.nome) ? 'Informe seu nome.' : ''}
          />
          <Campo
            rotulo="Telefone / WhatsApp"
            placeholder="(11) 98765-4321"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={dados.telefone}
            onChangeText={(t) => mudar({ telefone: mascaraTelefone(t) })}
            erro={tentou && !telefoneValido(dados.telefone) ? 'Ex.: (11) 98765-4321' : ''}
          />
          <Campo
            rotulo="Placa do carro"
            placeholder="ABC1D23"
            autoCapitalize="characters"
            autoCorrect={false}
            value={dados.placa}
            onChangeText={(p) => mudar({ placa: limparPlaca(p) })}
            erro={tentou && !placaValida(dados.placa) ? 'Use ABC1234 ou ABC1D23.' : ''}
          />
        </View>

        <Botao texto={salvo ? 'Salvo!' : 'Salvar'} icone={salvo ? 'checkmark' : 'save-outline'} onPress={enviar} />

        <View style={estilos.dica}>
          <Ionicons name="information-circle-outline" size={18} color={cores.textoSuave} />
          <Text style={estilos.dicaTexto}>
            O telefone é usado para encontrar seus agendamentos. Use o mesmo número sempre.
          </Text>
        </View>
        <Text style={estilos.servidor}>Servidor: {API_URL}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  conteudo: { padding: espaco, gap: 18 },
  avatar: {
    alignSelf: 'center',
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: cores.azul,
    borderWidth: 3,
    borderColor: cores.dourado,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  avatarLetra: { color: cores.dourado, fontSize: 36, fontWeight: '800' },
  cartao: {
    backgroundColor: cores.branco,
    borderRadius: raio.medio,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: cores.cremeEscuro,
  },
  dica: { flexDirection: 'row', gap: 8 },
  dicaTexto: { flex: 1, color: cores.textoSuave, fontSize: 13 },
  servidor: { color: cores.textoSuave, fontSize: 11, textAlign: 'center' },
})
