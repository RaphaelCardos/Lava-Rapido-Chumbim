// Pedaços de tela reaproveitados em mais de um lugar.
import Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'

import type { Agendamento, Servico } from './api'
import { dataCurta, hora, reais } from './formatar'
import { cores, raio } from './tema'

export type NomeIcone = ComponentProps<typeof Ionicons>['name']

// Textos e ícones extras de cada serviço (a API só guarda nome, preço e duração).
const DETALHES: Record<string, { icone: NomeIcone; descricao: string }> = {
  'Lavagem simples': { icone: 'water-outline', descricao: 'Lavagem externa, rodas e secagem.' },
  'Lavagem completa': { icone: 'car-sport-outline', descricao: 'Externa + aspiração e limpeza interna.' },
  'Completa + cera': { icone: 'sparkles-outline', descricao: 'Completa com enceramento e brilho.' },
}
export const detalhe = (s: Servico) => DETALHES[s.nome] ?? { icone: 'car-outline' as NomeIcone, descricao: '' }

/** Pergunta "tem certeza?". Alert com botões não funciona na web, então lá usamos window.confirm. */
export function confirmar(titulo: string, mensagem: string, textoOk: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${titulo}\n\n${mensagem}`))
  return new Promise((resolver) =>
    Alert.alert(titulo, mensagem, [
      { text: 'Voltar', style: 'cancel', onPress: () => resolver(false) },
      { text: textoOk, style: 'destructive', onPress: () => resolver(true) },
    ]),
  )
}

/** Mostra uma mensagem simples (funciona também na web). */
export function avisar(titulo: string, mensagem: string) {
  if (Platform.OS === 'web') window.alert(`${titulo}\n\n${mensagem}`)
  else Alert.alert(titulo, mensagem)
}

export function Botao(props: {
  texto: string
  onPress: () => void
  carregando?: boolean
  desativado?: boolean
  variante?: 'principal' | 'contorno' | 'contornoClaro' // contornoClaro: para usar sobre fundo escuro
  icone?: NomeIcone
}) {
  const contorno = props.variante === 'contorno' || props.variante === 'contornoClaro'
  const bloqueado = props.desativado || props.carregando
  const corTexto = props.variante === 'contornoClaro' ? cores.dourado : contorno ? cores.petroleo : cores.branco
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      disabled={bloqueado}
      style={({ pressed }) => [
        estilos.botao,
        contorno && [estilos.botaoContorno, { borderColor: corTexto }],
        bloqueado && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {props.carregando ? (
        <ActivityIndicator color={corTexto} />
      ) : (
        <>
          {props.icone && <Ionicons name={props.icone} size={18} color={corTexto} />}
          <Text style={[estilos.botaoTexto, { color: corTexto }]}>{props.texto}</Text>
        </>
      )}
    </Pressable>
  )
}

export function Campo({ rotulo, erro, ...props }: TextInputProps & { rotulo: string; erro?: string }) {
  return (
    <View style={estilos.campo}>
      <Text style={estilos.campoRotulo}>{rotulo}</Text>
      <TextInput
        placeholderTextColor={cores.textoSuave}
        style={[estilos.campoInput, !!erro && { borderColor: cores.erro }]}
        {...props}
      />
      {!!erro && <Text style={estilos.campoErro}>{erro}</Text>}
    </View>
  )
}

/** Cartão de um agendamento (usado no Início e em Meus horários). */
export function CartaoAgendamento({ agendamento: a, destaque, children }: {
  agendamento: Agendamento
  destaque?: boolean // versão escura, para o "próximo agendamento"
  children?: ReactNode
}) {
  const dia = a.inicio.slice(0, 10)
  const corTexto = destaque ? cores.creme : cores.texto
  const corSuave = destaque ? cores.dourado : cores.textoSuave
  return (
    <View style={[estilos.cartaoAg, destaque && estilos.cartaoAgDestaque]}>
      <View style={[estilos.dataBloco, destaque && { backgroundColor: cores.dourado }]}>
        <Text style={[estilos.dataHora, destaque && { color: cores.marinho }]}>{hora(a.inicio)}</Text>
        <Text style={[estilos.dataDia, destaque && { color: cores.marinho }]}>{dataCurta(dia)}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[estilos.cartaoTitulo, { color: corTexto }]}>{a.servico.nome}</Text>
        <Text style={{ color: corSuave, fontSize: 13 }}>
          {hora(a.inicio)} às {hora(a.fim)} · {reais(a.servico.preco_centavos)}
        </Text>
        <View style={estilos.linha}>
          <Text style={[estilos.placa, destaque && { backgroundColor: cores.creme }]}>{a.placa}</Text>
          <Text style={{ color: corSuave, fontSize: 12 }}>#{String(a.id).padStart(4, '0')}</Text>
        </View>
        {children}
      </View>
    </View>
  )
}

export function Carregando({ texto }: { texto: string }) {
  return (
    <View style={estilos.carregando}>
      <ActivityIndicator color={cores.petroleo} />
      <Text style={{ color: cores.textoSuave }}>{texto}</Text>
    </View>
  )
}

export function MensagemErro({ texto, onTentarDeNovo }: { texto: string; onTentarDeNovo?: () => void }) {
  return (
    <View style={estilos.erro}>
      <Ionicons name="cloud-offline-outline" size={20} color={cores.erro} />
      <Text style={{ color: cores.erro, flex: 1 }}>{texto}</Text>
      {onTentarDeNovo && (
        <Pressable onPress={onTentarDeNovo} hitSlop={8}>
          <Text style={{ color: cores.petroleo, fontWeight: '700' }}>Tentar de novo</Text>
        </Pressable>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  botao: {
    backgroundColor: cores.petroleo,
    borderRadius: raio.medio,
    paddingVertical: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
  },
  botaoContorno: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: cores.petroleo },
  botaoTexto: { fontSize: 16, fontWeight: '700' },
  campo: { gap: 6 },
  campoRotulo: { fontSize: 13, fontWeight: '600', color: cores.azul },
  campoInput: {
    backgroundColor: cores.branco,
    borderWidth: 1.5,
    borderColor: cores.cremeEscuro,
    borderRadius: raio.pequeno,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: cores.texto,
  },
  campoErro: { color: cores.erro, fontSize: 12 },
  cartaoAg: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: cores.branco,
    borderRadius: raio.medio,
    padding: 14,
    borderWidth: 1,
    borderColor: cores.cremeEscuro,
  },
  cartaoAgDestaque: { backgroundColor: cores.azul, borderColor: cores.azul },
  dataBloco: {
    width: 72,
    borderRadius: raio.pequeno,
    backgroundColor: cores.creme,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  dataHora: { fontSize: 20, fontWeight: '800', color: cores.azul },
  dataDia: { fontSize: 11, color: cores.azul, textAlign: 'center' },
  cartaoTitulo: { fontSize: 16, fontWeight: '700' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  placa: {
    backgroundColor: cores.creme,
    color: cores.marinho,
    fontWeight: '700',
    letterSpacing: 1,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  carregando: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12 },
  erro: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: '#f6e3dc',
    borderRadius: raio.pequeno,
    padding: 12,
  },
})
