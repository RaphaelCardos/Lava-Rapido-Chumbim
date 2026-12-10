// Pedaços de tela reaproveitados em mais de um lugar.
import Ionicons from '@expo/vector-icons/Ionicons'
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
} from 'react-native'

import type { Agendamento } from './api'
import { dataCurta, hora, reais } from './formatar'
import { useLoja } from './loja'
import { type Cores, type PreferenciaTema, raio, useCores, useEstilos, useTema } from './tema'

export type NomeIcone = ComponentProps<typeof Ionicons>['name']

/** O ícone de cada serviço vem do banco. Se o nome não existir no Ionicons, usa um carro. */
export const iconeDoServico = (nome: string): NomeIcone =>
  nome in Ionicons.glyphMap ? (nome as NomeIcone) : 'car-outline'

/** Ícone de um serviço. "moto" não existe no Ionicons: vem do MaterialCommunityIcons (mesmo pacote). */
export function IconeServico({ nome, size, color }: { nome: string; size: number; color: string }) {
  if (nome === 'moto') return <MaterialCommunityIcons name="motorbike" size={size + 2} color={color} />
  return <Ionicons name={iconeDoServico(nome)} size={size} color={color} />
}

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

// ---------------------------------------------------------------------------
// WhatsApp
// ---------------------------------------------------------------------------
const VERDE_WHATSAPP = '#25D366'

/** Link que abre a conversa com a loja no WhatsApp, já com a mensagem escrita. */
export const linkWhatsApp = (numero: string, mensagem: string) =>
  `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`

/**
 * Botão "Falar no WhatsApp". O número vem da API (WHATSAPP em backend/app/config.py).
 * Se a loja não tiver número, o botão não aparece.
 * discreto = só um link pequeno (para telas onde o botão grande chamaria atenção demais).
 */
export function BotaoWhatsApp(props: { mensagem: string; texto?: string; discreto?: boolean }) {
  const estilos = useEstilos(criarEstilos)
  const loja = useLoja()
  if (!loja?.whatsapp) return null
  const texto = props.texto ?? 'Falar no WhatsApp'
  const abrir = () =>
    Linking.openURL(linkWhatsApp(loja.whatsapp, props.mensagem)).catch(() =>
      avisar('Não consegui abrir o WhatsApp', 'Confira se o WhatsApp está instalado no seu celular.'),
    )
  if (props.discreto)
    return (
      <Pressable accessibilityRole="link" onPress={abrir} style={estilos.whatsDiscreto} hitSlop={8}>
        <Ionicons name="logo-whatsapp" size={18} color={VERDE_WHATSAPP} />
        <Text style={estilos.whatsDiscretoTexto}>{texto}</Text>
      </Pressable>
    )
  return (
    <Pressable
      accessibilityRole="link"
      onPress={abrir}
      style={({ pressed }) => [estilos.botao, estilos.whats, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
    >
      <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
      <Text style={[estilos.botaoTexto, { color: '#FFFFFF' }]}>{texto}</Text>
    </Pressable>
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
  variante?: 'principal' | 'contorno' | 'perigo'
  icone?: NomeIcone
}) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const variante = props.variante ?? 'principal'
  const bloqueado = props.desativado || props.carregando
  const corTexto = variante === 'principal' ? cores.branco : variante === 'perigo' ? cores.erro : cores.ciano
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      disabled={bloqueado}
      style={({ pressed }) => [
        estilos.botao,
        variante !== 'principal' && [estilos.botaoContorno, { borderColor: corTexto }],
        bloqueado && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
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

export function Campo({
  rotulo,
  erro,
  icone,
  senha,
  ...props
}: TextInputProps & { rotulo: string; erro?: string; icone?: NomeIcone; senha?: boolean }) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const [focado, setFocado] = useState(false)
  const [mostrarSenha, setMostrarSenha] = useState(false)
  return (
    <View style={estilos.campo}>
      <Text style={estilos.campoRotulo}>{rotulo}</Text>
      <View style={[estilos.campoCaixa, focado && { borderColor: cores.ciano }, !!erro && { borderColor: cores.erro }]}>
        {icone && <Ionicons name={icone} size={18} color={focado ? cores.ciano : cores.textoSuave} />}
        <TextInput
          placeholderTextColor={cores.textoSuave}
          style={estilos.campoInput}
          secureTextEntry={senha && !mostrarSenha}
          onFocus={() => setFocado(true)}
          onBlur={() => setFocado(false)}
          {...props}
        />
        {senha && (
          <Pressable
            onPress={() => setMostrarSenha(!mostrarSenha)}
            hitSlop={10}
            accessibilityLabel={mostrarSenha ? 'Esconder senha' : 'Mostrar senha'}
          >
            <Ionicons name={mostrarSenha ? 'eye-off-outline' : 'eye-outline'} size={20} color={cores.textoSuave} />
          </Pressable>
        )}
      </View>
      {!!erro && <Text style={estilos.campoErro}>{erro}</Text>}
    </View>
  )
}

/** Cartão de um agendamento (usado no Início e em Meus horários). */
export function CartaoAgendamento({ agendamento: a, destaque, children }: {
  agendamento: Agendamento
  destaque?: boolean // versão com brilho azul, para o "próximo agendamento"
  children?: ReactNode
}) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const dia = a.inicio.slice(0, 10)
  return (
    <View style={[estilos.cartaoAg, destaque && estilos.cartaoAgDestaque]}>
      <View style={[estilos.dataBloco, destaque && { backgroundColor: cores.ciano }]}>
        <Text style={[estilos.dataHora, destaque && { color: cores.sobreCiano }]}>{hora(a.inicio)}</Text>
        <Text style={[estilos.dataDia, destaque && { color: cores.sobreCiano }]}>{dataCurta(dia)}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.cartaoTitulo}>{a.servico.nome}</Text>
        <Text style={estilos.cartaoInfo}>
          {hora(a.inicio)} às {hora(a.fim)} · {reais(a.preco_centavos)}
          {a.cupom_codigo ? ` (cupom ${a.cupom_codigo})` : ''}
        </Text>
        <View style={estilos.linha}>
          <Text style={estilos.placa}>{a.placa}</Text>
          <Text style={estilos.cartaoInfo}>#{String(a.id).padStart(4, '0')}</Text>
        </View>
        {children}
      </View>
    </View>
  )
}

/**
 * Fica true quando algo demora mais que alguns segundos.
 * No plano grátis do Render, a API "dorme" depois de 15 min parada e leva ~1 min para acordar;
 * usamos isso para avisar a pessoa em vez de deixar a tela girando sem explicação.
 */
export function useDemorando(ativo: boolean, segundos = 6) {
  const [demorando, setDemorando] = useState(false)
  useEffect(() => {
    if (!ativo) return
    const timer = setTimeout(() => setDemorando(true), segundos * 1000)
    return () => {
      clearTimeout(timer)
      setDemorando(false)
    }
  }, [ativo, segundos])
  return demorando
}

export const AVISO_SERVIDOR_ACORDANDO = 'O servidor está acordando. Na primeira vez do dia pode levar até 1 minuto…'

export function Carregando({ texto }: { texto: string }) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const demorando = useDemorando(true)
  return (
    <View style={estilos.carregando}>
      <ActivityIndicator color={cores.ciano} />
      <Text style={{ color: cores.textoSuave, flex: 1 }}>{demorando ? AVISO_SERVIDOR_ACORDANDO : texto}</Text>
    </View>
  )
}

export function MensagemErro({ texto, onTentarDeNovo }: { texto: string; onTentarDeNovo?: () => void }) {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  return (
    <View style={estilos.erro} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={20} color={cores.erro} />
      <Text style={{ color: cores.erro, flex: 1 }}>{texto}</Text>
      {onTentarDeNovo && (
        <Pressable onPress={onTentarDeNovo} hitSlop={8}>
          <Text style={{ color: cores.ciano, fontWeight: '700' }}>Tentar de novo</Text>
        </Pressable>
      )}
    </View>
  )
}

const IMAGEM_DO_LOGO = require('../assets/logo-principal.jpg')
export const PROPORCAO_DO_LOGO = 1200 / 684 // largura / altura da imagem

/**
 * O logo da loja. Calculamos largura e altura em números (e não com "100%"), porque
 * assim o tamanho sai igual no iPhone, no Android e na web.
 */
export function Logo({ larguraMaxima = 420, margem = 48 }: { larguraMaxima?: number; margem?: number }) {
  const { width } = useWindowDimensions()
  const { tema } = useTema()
  const largura = Math.min(width - margem, larguraMaxima)
  const imagem = (
    <Image
      source={IMAGEM_DO_LOGO}
      style={{ width: largura, height: largura / PROPORCAO_DO_LOGO, alignSelf: 'center' }}
      resizeMode="contain"
      accessibilityLabel="Lava Jato do Chumbinho"
    />
  )
  // O logo tem fundo preto: no tema claro ele ganha uma "moldura" preta arredondada.
  if (tema === 'escuro') return imagem
  return (
    <View style={{ alignSelf: 'center', backgroundColor: '#000', borderRadius: raio.medio, overflow: 'hidden', padding: 8 }}>
      {imagem}
    </View>
  )
}

const OPCOES_DE_TEMA: { valor: PreferenciaTema; texto: string; icone: NomeIcone }[] = [
  { valor: 'escuro', texto: 'Escuro', icone: 'moon-outline' },
  { valor: 'claro', texto: 'Claro', icone: 'sunny-outline' },
  { valor: 'sistema', texto: 'Automático', icone: 'phone-portrait-outline' },
]

/** As três opções de tema lado a lado (usado no Perfil). */
export function SeletorDeTema() {
  const cores = useCores()
  const estilos = useEstilos(criarEstilos)
  const { preferencia, escolherTema } = useTema()
  return (
    <View style={estilos.seletorTema} accessibilityRole="radiogroup">
      {OPCOES_DE_TEMA.map((opcao) => {
        const ativo = preferencia === opcao.valor
        return (
          <Pressable
            key={opcao.valor}
            onPress={() => escolherTema(opcao.valor)}
            style={[estilos.opcaoTema, ativo && estilos.opcaoTemaAtiva]}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativo }}
          >
            <Ionicons name={opcao.icone} size={20} color={ativo ? cores.ciano : cores.textoSuave} />
            <Text style={[estilos.opcaoTemaTexto, ativo && { color: cores.ciano }]}>{opcao.texto}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Título pequeno em maiúsculas que separa as partes de uma tela. */
export function TituloSecao({ children }: { children: ReactNode }) {
  const estilos = useEstilos(criarEstilos)
  return <Text style={estilos.secao}>{children}</Text>
}

const criarEstilos = (cores: Cores) =>
  StyleSheet.create({
    botao: {
      backgroundColor: cores.botao,
      borderRadius: raio.medio,
      paddingVertical: 15,
      paddingHorizontal: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      minHeight: 52,
    },
    botaoContorno: { backgroundColor: 'transparent', borderWidth: 1.5 },
    // Verde escuro do WhatsApp no fundo: o branco fica legível (o verde claro #25D366 fica no ícone discreto).
    whats: { backgroundColor: '#128C4A' },
    whatsDiscreto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
    whatsDiscretoTexto: { color: cores.texto, fontSize: 14, fontWeight: '600' },
    botaoTexto: { fontSize: 16, fontWeight: '700' },
    campo: { gap: 6 },
    campoRotulo: { fontSize: 13, fontWeight: '600', color: cores.rotulo },
    campoCaixa: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: cores.superficieAlta,
      borderWidth: 1.5,
      borderColor: cores.borda,
      borderRadius: raio.pequeno,
      paddingHorizontal: 14,
    },
    campoInput: { flex: 1, paddingVertical: 13, fontSize: 16, color: cores.texto },
    campoErro: { color: cores.erro, fontSize: 12 },
    cartaoAg: {
      flexDirection: 'row',
      gap: 14,
      backgroundColor: cores.superficie,
      borderRadius: raio.medio,
      padding: 14,
      borderWidth: 1,
      borderColor: cores.borda,
    },
    cartaoAgDestaque: {
      backgroundColor: cores.superficieAlta,
      borderColor: cores.azul,
      shadowColor: cores.azul,
      shadowOpacity: 0.5,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 0 },
      elevation: 8,
    },
    dataBloco: {
      width: 72,
      borderRadius: raio.pequeno,
      backgroundColor: cores.superficieAlta,
      borderWidth: 1,
      borderColor: cores.borda,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
    },
    dataHora: { fontSize: 20, fontWeight: '800', color: cores.texto },
    dataDia: { fontSize: 11, color: cores.gelo, textAlign: 'center' },
    cartaoTitulo: { fontSize: 16, fontWeight: '700', color: cores.texto },
    cartaoInfo: { color: cores.textoSuave, fontSize: 13 },
    linha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    placa: {
      backgroundColor: cores.placaFundo,
      color: cores.placaTexto,
      fontWeight: '800',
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
      backgroundColor: cores.erroFundo,
      borderRadius: raio.pequeno,
      padding: 12,
    },
    seletorTema: {
      flexDirection: 'row',
      gap: 4,
      padding: 4,
      backgroundColor: cores.superficie,
      borderWidth: 1,
      borderColor: cores.borda,
      borderRadius: raio.medio,
    },
    opcaoTema: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: raio.pequeno },
    opcaoTemaAtiva: { backgroundColor: cores.superficieAlta, borderWidth: 1.5, borderColor: cores.ciano },
    opcaoTemaTexto: { fontSize: 13, fontWeight: '600', color: cores.textoSuave },
    secao: { fontSize: 13, fontWeight: '800', color: cores.gelo, textTransform: 'uppercase', letterSpacing: 1.5 },
  })
