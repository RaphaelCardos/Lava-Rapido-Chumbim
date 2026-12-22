// Tema do site: escuro (padrão), claro ou automático (segue o sistema do celular/computador).
// A escolha fica no localStorage. O tema é aplicado colocando data-tema="claro" ou "escuro" no <html>;
// as cores de cada tema estão no index.css.
// (O index.html tem um script pequeno que aplica o tema antes da página aparecer, para não "piscar".)
import { useSyncExternalStore } from 'react'

export type PreferenciaTema = 'escuro' | 'claro' | 'sistema'
export type Tema = 'escuro' | 'claro'

const CHAVE = 'lavajato.tema'
const sistemaClaro = window.matchMedia('(prefers-color-scheme: light)')
const avisos = new Set<() => void>()

function lerPreferencia(): PreferenciaTema {
  const valor = localStorage.getItem(CHAVE)
  return valor === 'claro' || valor === 'sistema' ? valor : 'escuro'
}

function temaDe(preferencia: PreferenciaTema): Tema {
  if (preferencia === 'sistema') return sistemaClaro.matches ? 'claro' : 'escuro'
  return preferencia
}

function aplicar() {
  const tema = temaDe(lerPreferencia())
  document.documentElement.dataset.tema = tema
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'claro' ? '#f2f1ee' : '#0e0f12')
  avisos.forEach((avisar) => avisar())
}

// Se a pessoa escolheu "automático" e troca o tema do sistema com o site aberto, acompanha na hora.
sistemaClaro.addEventListener('change', aplicar)
aplicar()

export function escolherTema(preferencia: PreferenciaTema) {
  localStorage.setItem(CHAVE, preferencia)
  // Durante a troca, as cores mudam suavemente (classe "trocando-tema" no index.css).
  const html = document.documentElement
  html.classList.add('trocando-tema')
  setTimeout(() => html.classList.remove('trocando-tema'), 450)
  aplicar()
}

function assinar(avisar: () => void) {
  avisos.add(avisar)
  return () => avisos.delete(avisar)
}

/** A escolha da pessoa e o tema que está valendo agora (o "automático" vira claro ou escuro). */
export function useTema(): { preferencia: PreferenciaTema; tema: Tema } {
  const preferencia = useSyncExternalStore(assinar, lerPreferencia)
  const tema = useSyncExternalStore(assinar, () => temaDe(lerPreferencia()))
  return { preferencia, tema }
}
