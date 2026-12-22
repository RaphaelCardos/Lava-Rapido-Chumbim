// Ajudas para mostrar os serviços no visual "pit stop" (cartões com nível e barra de tempo).
import { useEffect, useState } from 'react'

import { listarServicos, type Servico } from './api'

/** "Externa + aspiração e limpeza interna." -> ["Externa", "Aspiração", "Limpeza interna"] */
export function itensDaDescricao(descricao: string): string[] {
  return descricao
    .split(/\s*[+,;•]\s*|\.\s+|\s+e\s+/i)
    .map((t) => t.trim().replace(/\.$/, ''))
    .filter(Boolean)
    .slice(0, 4)
    .map((t) => t[0].toUpperCase() + t.slice(1))
}

/** Nível de 1 a 3 (as barrinhas do cartão), pela posição do preço entre os serviços. */
export function nivelDoServico(servico: Servico, todos: Servico[]): number {
  const ordem = [...todos].sort((a, b) => a.preco_centavos - b.preco_centavos)
  const posicao = ordem.findIndex((s) => s.id === servico.id)
  return Math.max(1, Math.ceil(((posicao + 1) / ordem.length) * 3))
}

let guardados: Servico[] | null = null

/** Serviços para os números do topo (buscados uma vez por visita). */
export function useServicos() {
  const [lista, setLista] = useState<Servico[] | null>(guardados)
  useEffect(() => {
    if (guardados) return
    listarServicos()
      .then((l) => {
        guardados = l
        setLista(l)
      })
      .catch(() => {})
  }, [])
  return lista
}

/** Links do Google Maps para o endereço da loja. */
export const linkDoMapa = (nome: string, endereco: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nome}, ${endereco}`)}`
export const linkComoChegar = (endereco: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(endereco)}`
