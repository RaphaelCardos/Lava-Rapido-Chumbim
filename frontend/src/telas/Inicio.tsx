// Início: herói com saudação, próximo agendamento, serviços e onde estamos (tudo vindo da API).
import { useCallback, useEffect, useState } from 'react'

import { listarServicos, meusAgendamentos, type Agendamento, type Servico } from '../api'
import { BotaoWhatsApp, CartaoAgendamento, Carregando, MensagemErro } from '../componentes'
import { saudacao } from '../formatar'
import { Icone } from '../icones'
import { useLoja } from '../loja'
import { navegar } from '../rotas'
import { nivelDoServico } from '../servicos'
import { useSessao } from '../sessao'
import { CartaoServico, Heroi, OndeEstamos, TituloEtapa } from '../vitrine'

export function Inicio() {
  const { cliente } = useSessao()
  const loja = useLoja()
  const [servicos, setServicos] = useState<Servico[] | null>(null)
  const [proximo, setProximo] = useState<Agendamento | null>(null)
  const [erro, setErro] = useState('')

  // Busca serviços e o próximo agendamento (ao abrir a tela e no "Tentar de novo").
  const buscar = useCallback(
    () =>
      Promise.all([listarServicos(), meusAgendamentos()])
        .then(([lista, meus]) => {
          setServicos(lista)
          setProximo(meus[0] ?? null)
        })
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

  const agendar = (s?: Servico) => navegar(s ? `/agendar?servico=${s.id}` : '/agendar')

  const duracaoMaxima = Math.max(1, ...(servicos ?? []).map((s) => s.duracao_minutos))
  return (
    <>
      <Heroi etiqueta={`${saudacao()}, ${cliente?.nome.split(' ')[0]}!`} subtitulo={loja ? `${loja.slogan}. Reserve o box e chegue na hora, sem fila.` : undefined}>
        <button type="button" className="botao-pista heroi-acao" onClick={() => agendar()}>
          Reservar box <Icone nome="arrow-forward" tamanho={18} />
        </button>
      </Heroi>
      <main className="conteudo pilha-grande">
        {erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}

        {proximo && (
          <section className="pilha revelar">
            <TituloEtapa numero={1}>Seu próximo horário</TituloEtapa>
            <button type="button" className="sem-estilo" onClick={() => navegar('/horarios')}>
              <CartaoAgendamento agendamento={proximo} destaque />
            </button>
          </section>
        )}

        <section className="pilha revelar">
          <TituloEtapa numero={proximo ? 2 : 1}>Serviços</TituloEtapa>
          {servicos === null && !erro && <Carregando texto="Carregando serviços…" />}
          <div className="grade-cartoes">
            {servicos?.map((s) => (
              <CartaoServico
                key={s.id}
                servico={s}
                nivel={nivelDoServico(s, servicos)}
                duracaoMaxima={duracaoMaxima}
                rotuloAcao="Agendar"
                onClick={() => agendar(s)}
              />
            ))}
          </div>
        </section>

        <OndeEstamos />

        {/* WhatsApp: some sozinho se a loja não tiver número */}
        {loja?.whatsapp && (
          <section className="pilha revelar">
            <TituloEtapa numero={proximo ? 3 : 2}>Dúvidas?</TituloEtapa>
            <BotaoWhatsApp mensagem={`Olá! Sou ${cliente?.nome ?? 'cliente'} e tenho uma dúvida.`} />
          </section>
        )}
      </main>
    </>
  )
}
