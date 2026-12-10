// Cores do app, tiradas do logo "Lava Jato do Chumbinho", em dois temas: escuro (padrão) e claro.
// A pessoa escolhe no Perfil: Escuro, Claro ou Automático (segue o tema do celular).
//
// Como usar numa tela:
//   const cores = useCores()                     -> cores do tema atual
//   const estilos = useEstilos(criarEstilos)     -> estilos montados com essas cores
//   const criarEstilos = (cores: Cores) => StyleSheet.create({ ... })
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'

export const escuro = {
  // Do logo
  preto: '#000000', // fundo do logo (a abertura usa sempre)
  azul: '#0c84e4', // faixas e contornos azuis
  ciano: '#18c3fa', // brilho da água: destaques, item escolhido, links
  gelo: '#99d1e6', // respingos de água: títulos de seção
  azulProfundo: '#055482', // sombra azul: bordas de destaque
  branco: '#f7fbfc',

  // Derivadas (para o app ficar legível)
  fundo: '#000000',
  superficie: '#0c1013', // cartões (o "quase preto" do logo)
  superficieAlta: '#141b22', // cartões em destaque / campos
  borda: '#1f2a35',
  botao: '#0b74c8', // azul do logo um pouco mais escuro: texto branco legível (contraste 4,8)
  texto: '#f7fbfc',
  textoSuave: '#8b9bab',
  erro: '#ff6b5e',

  // Papéis que mudam entre os temas
  rotulo: '#c5cdd3', // rótulos de campos e horários (o prata do letreiro)
  sobreCiano: '#000000', // texto em cima do ciano (dia escolhido, selo de horário)
  placaFundo: '#c5cdd3',
  placaTexto: '#000000',
  erroFundo: '#2a1210',
  ok: '#34d17a', // desconto / cupom aplicado
  okFundo: '#0e2a1b',
}

export type Cores = typeof escuro

// Mesmos azuis do logo, mais fechados onde viram texto, para ficarem legíveis no branco.
export const claro: Cores = {
  ...escuro,
  ciano: '#0a6cbd', // o ciano do logo fica ilegível no branco
  gelo: '#055482',
  azulProfundo: '#a9cfe9',
  fundo: '#f3f7fa',
  superficie: '#ffffff',
  superficieAlta: '#eaf2f8',
  borda: '#d3e0ea',
  texto: '#0c1013',
  textoSuave: '#4e5d6a',
  erro: '#c0392b',
  rotulo: '#33424f',
  sobreCiano: '#ffffff',
  placaFundo: '#0c1013',
  placaTexto: '#ffffff',
  erroFundo: '#fdecea',
  ok: '#1b7a43',
  okFundo: '#e3f5ea',
}

export const raio = { pequeno: 10, medio: 16, grande: 24 }
export const espaco = 16

// ---------------------------------------------------------------------------
// Escolha do tema
// ---------------------------------------------------------------------------
export type PreferenciaTema = 'escuro' | 'claro' | 'sistema'
type Tema = 'escuro' | 'claro'

const CHAVE = 'lavajato.tema'

interface ValorDoContexto {
  cores: Cores
  tema: Tema // o que está valendo agora ("sistema" já resolvido)
  preferencia: PreferenciaTema // o que a pessoa escolheu
  escolherTema: (p: PreferenciaTema) => void
}

const ContextoTema = createContext<ValorDoContexto>({
  cores: escuro,
  tema: 'escuro',
  preferencia: 'escuro',
  escolherTema: () => {},
})

export function TemaProvider({ children }: { children: ReactNode }) {
  const doSistema = useColorScheme() // 'light' | 'dark' | null, conforme o celular
  const [preferencia, setPreferencia] = useState<PreferenciaTema>('escuro')

  // Lê a escolha guardada no celular ao abrir o app.
  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((valor) => {
        if (valor === 'claro' || valor === 'sistema') setPreferencia(valor)
      })
      .catch(() => {})
  }, [])

  const valor = useMemo<ValorDoContexto>(() => {
    const tema: Tema = preferencia === 'sistema' ? (doSistema === 'light' ? 'claro' : 'escuro') : preferencia
    return {
      cores: tema === 'claro' ? claro : escuro,
      tema,
      preferencia,
      escolherTema: (p) => {
        setPreferencia(p)
        AsyncStorage.setItem(CHAVE, p).catch(() => {})
      },
    }
  }, [preferencia, doSistema])

  return <ContextoTema.Provider value={valor}>{children}</ContextoTema.Provider>
}

export const useTema = () => useContext(ContextoTema)
export const useCores = () => useContext(ContextoTema).cores

/** Monta os estilos de uma tela com as cores do tema atual (e só remonta quando o tema muda). */
export function useEstilos<T>(criar: (cores: Cores) => T): T {
  const cores = useCores()
  return useMemo(() => criar(cores), [criar, cores])
}
