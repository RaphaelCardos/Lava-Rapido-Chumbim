// Aviso de "servidor acordando".
// No plano grátis do Render, a API "dorme" depois de 15 min parada e leva ~1 min para acordar.
import { useEffect, useState } from 'react'

export const AVISO_SERVIDOR_ACORDANDO = 'O servidor está acordando. Na primeira vez do dia pode levar até 1 minuto…'

/** Fica true quando algo demora mais que alguns segundos. */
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
