// Abertura animada, no estilo da Netflix:
//   tela preta -> o logo surge crescendo -> um brilho passa por cima -> o logo "voa" para a
//   câmera e some -> abre a tela de entrar (ou o início, se já estiver logado).
// Tocar na tela pula a animação.
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'

import { useLoja } from '@/loja'
import { useSessao } from '@/sessao'
import { escuro as cores } from '@/tema' // a abertura é sempre preta, nos dois temas

const LOGO = require('../../assets/logo-principal.jpg')
const PROPORCAO_DO_LOGO = 1200 / 684 // largura / altura da imagem

// Na web o "driver nativo" de animação não existe; lá o JavaScript anima.
const nativo = Platform.OS !== 'web'

export default function Abertura() {
  const { cliente } = useSessao()
  // Já pede os dados da loja durante a animação: além de deixar tudo pronto para a próxima tela,
  // isso "acorda" a API no Render (no plano grátis ela dorme quando ninguém usa).
  useLoja()
  const { width } = useWindowDimensions()
  const largura = Math.min(width * 0.9, 520)
  const altura = largura / PROPORCAO_DO_LOGO

  // Valores que a animação vai mudando de 0 até 1 (criados uma vez só).
  const [aparecer] = useState(() => new Animated.Value(0)) // logo surge
  const [brilho] = useState(() => new Animated.Value(0)) // faixa de luz atravessa
  const [linha] = useState(() => new Animated.Value(0)) // linha azul embaixo se abre
  const [zoom] = useState(() => new Animated.Value(0)) // logo voa para a câmera
  const [terminou, setTerminou] = useState(false)

  useEffect(() => {
    const animacao = Animated.sequence([
      Animated.parallel([
        Animated.timing(aparecer, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }),
        Animated.timing(linha, { toValue: 1, duration: 900, delay: 300, easing: Easing.out(Easing.exp), useNativeDriver: nativo }),
      ]),
      Animated.timing(brilho, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: nativo }),
      Animated.delay(350),
      Animated.timing(zoom, { toValue: 1, duration: 650, easing: Easing.in(Easing.cubic), useNativeDriver: nativo }),
    ])
    animacao.start(() => setTerminou(true))
    return () => animacao.stop()
  }, [aparecer, brilho, linha, zoom])

  // Quando a animação acaba, vai para a tela certa.
  useEffect(() => {
    if (terminou) router.replace(cliente ? '/inicio' : '/entrar')
  }, [terminou, cliente])

  const escala = Animated.add(
    aparecer.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
    zoom.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }), // cresce até 7x
  )
  const opacidade = Animated.multiply(aparecer, zoom.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.6, 0] }))
  const posicaoDoBrilho = brilho.interpolate({ inputRange: [0, 1], outputRange: [-largura * 0.6, largura * 1.2] })

  return (
    <Pressable style={estilos.tela} onPress={() => setTerminou(true)} accessibilityLabel="Pular abertura">
      <Animated.View style={{ opacity: opacidade, transform: [{ scale: escala }], alignItems: 'center' }}>
        {/* Caixa do tamanho do logo; "overflow: hidden" corta a faixa de brilho nas bordas */}
        <View style={{ width: largura, height: altura, overflow: 'hidden' }}>
          <Image source={LOGO} style={{ width: largura, height: altura }} resizeMode="contain" accessibilityLabel="Lava Jato do Chumbinho" />
          <Animated.View
            pointerEvents="none"
            style={[estilos.brilho, { height: altura * 1.6, transform: [{ translateX: posicaoDoBrilho }, { rotate: '20deg' }] }]}
          />
        </View>
        <Animated.View style={[estilos.linha, { width: largura * 0.7, transform: [{ scaleX: linha }] }]} />
      </Animated.View>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo, alignItems: 'center', justifyContent: 'center' },
  brilho: {
    position: 'absolute',
    top: '-30%',
    left: 0,
    width: 70,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  linha: {
    height: 3,
    marginTop: 18,
    borderRadius: 2,
    backgroundColor: cores.ciano,
    shadowColor: cores.ciano,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
})
