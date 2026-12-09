// Início: saudação, próximo agendamento e serviços (tudo vindo da API).
import { useCallback, useEffect, useState } from 'react'

import { listarServicos, meusAgendamentos, type Agendamento, type Servico } from '../api'
import { BotaoWhatsApp, CartaoAgendamento, Carregando, MensagemErro, TituloSecao } from '../componentes'
import { reais, saudacao } from '../formatar'
import { Icone } from '../icones'
import { useLoja } from '../loja'
import { navegar } from '../rotas'
import { useSessao } from '../sessao'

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

  return (
    <main className="conteudo pilha-grande">
      <section className="boas-vindas">
        <div>
          <h1>
            {saudacao()}, {cliente?.nome.split(' ')[0]}!
          </h1>
          {loja && <p className="gelo">{loja.slogan}.</p>}
        </div>
        <button type="button" className="botao-agendar" onClick={() => agendar()}>
          <Icone nome="calendar-outline" />
          <span>Agendar horário</span>
          <Icone nome="arrow-forward" />
        </button>
      </section>

      {erro && <MensagemErro texto={erro} onTentarDeNovo={carregar} />}

      {proximo && (
        <section className="pilha">
          <TituloSecao>Seu próximo horário</TituloSecao>
          <button type="button" className="sem-estilo" onClick={() => navegar('/horarios')}>
            <CartaoAgendamento agendamento={proximo} destaque />
          </button>
        </section>
      )}

      <section className="pilha">
        <TituloSecao>Serviços</TituloSecao>
        {servicos === null && !erro && <Carregando texto="Carregando serviços…" />}
        <div className="grade-servicos">
          {servicos?.map((s) => (
            <button key={s.id} type="button" className="servico" onClick={() => agendar(s)}>
              <span className="servico-icone">
                <Icone nome={s.icone} tamanho={26} />
              </span>
              <span className="servico-textos">
                <b>{s.nome}</b>
                {s.descricao && <span className="suave">{s.descricao}</span>}
                <span className="servico-duracao">
                  <Icone nome="time-outline" tamanho={13} /> {s.duracao_minutos} min
                </span>
              </span>
              <span className="servico-preco">
                <b>{reais(s.preco_centavos)}</b>
                <span className="link">Agendar</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {loja && (
        <section className="info-loja">
          <Icone nome="time-outline" tamanho={22} />
          <div>
            <b>{loja.funcionamento}</b>
            <p className="suave">{loja.pagamento}</p>
          </div>
        </section>
      )}

      {/* WhatsApp: some sozinho se a loja não tiver número */}
      {loja?.whatsapp && (
        <section className="pilha">
          <TituloSecao>Dúvidas?</TituloSecao>
          <BotaoWhatsApp mensagem={`Olá! Sou ${cliente?.nome ?? 'cliente'} e tenho uma dúvida.`} />
        </section>
      )}
    </main>
  )
}
