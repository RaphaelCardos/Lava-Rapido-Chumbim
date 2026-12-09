// Navegação simples pelo endereço depois do "#": #/inicio, #/agendar?servico=2, #/horarios...
// Usar o "#" faz o botão voltar do navegador funcionar e não exige configuração no Render
// (o servidor sempre entrega o mesmo index.html).
import { useSyncExternalStore } from 'react'

export interface Rota {
  caminho: string // ex.: "/agendar"
  params: URLSearchParams // ex.: servico=2
}

const lerHash = () => window.location.hash.slice(1) || '/'

function assinar(avisar: () => void) {
  window.addEventListener('hashchange', avisar)
  return () => window.removeEventListener('hashchange', avisar)
}

/** A rota atual; a tela é redesenhada sempre que o endereço muda. */
export function useRota(): Rota {
  const hash = useSyncExternalStore(assinar, lerHash)
  const [caminho, busca = ''] = hash.split('?')
  return { caminho, params: new URLSearchParams(busca) }
}

/** Vai para outra tela. "substituir" não deixa a tela atual no histórico do botão voltar. */
export function navegar(destino: string, substituir = false) {
  if (substituir) window.location.replace(`#${destino}`)
  else window.location.hash = destino
  window.scrollTo(0, 0)
}
