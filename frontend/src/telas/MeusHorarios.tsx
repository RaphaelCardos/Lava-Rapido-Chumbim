// Meus horários: próximos agendamentos da conta, com opção de cancelar.
// Para o administrador, também os dias de trabalho extra e folgas (DiasDeTrabalho.tsx).
import { useCallback, useEffect, useState } from 'react'

import { cancelarAgendamento, meusAgendamentos, type Agendamento } from '../api'
import { Botao, CartaoAgendamento, Carregando, MensagemErro } from '../componentes'
import { dataCurta, hora } from '../formatar'
import { Icone } from '../icones'
import { navegar } from '../rotas'
import { useSessao } from '../sessao'
import { DiasDeTrabalho } from './DiasDeTrabalho'

export function MeusHorarios() {
  const { cliente } = useSessao()
  const [lista, setLista] = useState<Agendamento[] | null>(null)
  const [erro, setErro] = useState('')
  const [cancelando, setCancelando] = useState<number | null>(null)

  // Busca os agendamentos (ao abrir a tela e no "Tentar de novo").
  const buscar = useCallback(
    () =>
      meusAgendamentos()
        .then(setLista)
        .catch((e: Error) => setErro(e.message)),
    [],
  )

  useEffect(() => {
    void buscar()
  }, [buscar])

  function carregar() {
    setErro('')
    void buscar()
  }

  async function cancelar(a: Agendamento) {
    const quando = `${dataCurta(a.inicio.slice(0, 10))} às ${hora(a.inicio)}`
    if (!window.confirm(`Cancelar agendamento?\n\n${a.servico.nome}\n${quando}`)) return
    setCancelando(a.id)
    try {
      await cancelarAgendamento(a.id)
      setLista((atual) => atual?.filter((x) => x.id !== a.id) ?? null)
    } catch (e) {
      window.alert(`Não deu para cancelar.\n\n${(e as Error).message}`)
    } finally {
      setCancelando(null)
    }
  }

  return (
    <main className="conteudo pilha-grande estreito">
      <h1>Meus horários</h1>
      {cliente?.admin && <DiasDeTrabalho />}
      {erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}
      {lista === null && !erro && <Carregando texto="Buscando seus horários…" />}

      {lista?.length === 0 && (
        <div className="vazio">
          <Icone nome="calendar-clear-outline" tamanho={56} />
          <h2>Nenhum horário marcado</h2>
          <p className="suave">Que tal deixar o carro brilhando essa semana?</p>
          <Botao texto="Agendar agora" onClick={() => navegar('/agendar')} />
        </div>
      )}

      <div className="pilha">
        {lista?.map((a, i) => (
          <CartaoAgendamento key={a.id} agendamento={a} destaque={i === 0}>
            <Botao
              texto="Cancelar"
              variante="perigo"
              icone="close-circle-outline"
              carregando={cancelando === a.id}
              onClick={() => cancelar(a)}
            />
          </CartaoAgendamento>
        ))}
      </div>
    </main>
  )
}
