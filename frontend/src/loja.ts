// Dados da loja (nome, slogan, horário) vindos da API, buscados uma vez só.
import { useEffect, useState } from 'react'

import { buscarLoja, type Loja } from './api'

let guardada: Loja | null = null

export function useLoja() {
  const [loja, setLoja] = useState<Loja | null>(guardada)
  useEffect(() => {
    if (guardada) return
    buscarLoja()
      .then((l) => {
        guardada = l
        setLoja(l)
      })
      .catch(() => {}) // sem a loja, as telas só escondem essas informações
  }, [])
  return loja
}
