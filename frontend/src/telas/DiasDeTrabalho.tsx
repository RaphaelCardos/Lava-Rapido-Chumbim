// Só para o administrador (aparece em Meus horários): marcar um dia de trabalho extra, com o horário,
// para os clientes poderem agendar nele, ou dar folga num dia que normalmente abre.
// Fora desses dias vale o horário normal da semana (HORARIO_POR_DIA em backend/app/config.py).
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { admin, type DiaEspecial } from '../api'
import { Botao, Campo, Carregando, MensagemErro } from '../componentes'
import { dataPorExtenso, isoDoDia } from '../formatar'

/** "08:00:00" -> "8h", "18:30:00" -> "18h30" (igual ao resto do site). */
const horaCurta = (t: string) => {
  const [h, m] = t.split(':')
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`
}

export function DiasDeTrabalho() {
  const [lista, setLista] = useState<DiaEspecial[] | null>(null)
  const [erro, setErro] = useState('')
  const [criando, setCriando] = useState(false)
  const [removendo, setRemovendo] = useState<string | null>(null)

  const buscar = useCallback(
    () =>
      admin
        .dias()
        .then(setLista)
        .catch((e: Error) => setErro(e.message)),
    [],
  )

  useEffect(() => {
    void buscar()
  }, [buscar])

  async function remover(d: DiaEspecial) {
    if (!window.confirm(`Desmarcar ${dataPorExtenso(d.dia)}?\n\nO dia volta ao horário normal (${d.normal}).`)) return
    setRemovendo(d.dia)
    try {
      await admin.desmarcarDia(d.dia)
      setLista((l) => l?.filter((x) => x.dia !== d.dia) ?? null)
    } catch (e) {
      window.alert(`Não deu para desmarcar.\n\n${(e as Error).message}`)
    } finally {
      setRemovendo(null)
    }
  }

  return (
    <section className="pilha">
      <h2>Meus dias de trabalho</h2>
      <p className="suave">
        Vai trabalhar num dia que normalmente não abre? Marque o dia e o horário: ele aparece na hora para os
        clientes agendarem. Também dá para marcar folga num dia que normalmente abre.
      </p>
      {!criando && <Botao texto="Marcar um dia" icone="add-circle-outline" variante="contorno" onClick={() => setCriando(true)} />}
      {criando && (
        <FormDia
          onSalvar={async (dia, horario) => {
            const salvo = await admin.marcarDia(dia, horario)
            setLista((l) => [...(l ?? []).filter((x) => x.dia !== salvo.dia), salvo].sort((a, b) => a.dia.localeCompare(b.dia)))
            setCriando(false)
          }}
          onCancelar={() => setCriando(false)}
        />
      )}

      {erro && (
        <MensagemErro
          texto={erro}
          onTentarDeNovo={() => {
            setErro('')
            void buscar()
          }}
        />
      )}
      {!lista && !erro && <Carregando texto="Buscando seus dias…" />}
      {lista?.length === 0 && !criando && (
        <p className="vazio-pequeno suave">Nenhum dia marcado. Vale o horário normal da semana.</p>
      )}

      <div className="grade-clientes">
        {lista?.map((d) => {
          const folga = !d.abre || !d.fecha
          return (
            <article key={d.dia} className="cartao pilha-pequena">
              <div className="item-agenda-linha">
                <b>{dataPorExtenso(d.dia)}</b>
                <span className={`selo ${folga ? 'selo-faltou' : 'selo-concluido'}`}>{folga ? 'Folga' : 'Trabalho'}</span>
              </div>
              <p>{folga ? 'Fechado o dia todo' : `Das ${horaCurta(d.abre!)} às ${horaCurta(d.fecha!)}`}</p>
              <p className="suave">Normalmente: {d.normal}</p>
              <Botao
                texto="Desmarcar"
                variante="perigo"
                icone="close-circle-outline"
                carregando={removendo === d.dia}
                onClick={() => remover(d)}
              />
            </article>
          )
        })}
      </div>
    </section>
  )
}

function FormDia({ onSalvar, onCancelar }: {
  onSalvar: (dia: string, horario: { abre: string; fecha: string } | null) => Promise<void>
  onCancelar: () => void
}) {
  const [hoje] = useState(() => isoDoDia(new Date()))
  const [dia, setDia] = useState('')
  const [folga, setFolga] = useState(false)
  const [abre, setAbre] = useState('08:00')
  const [fecha, setFecha] = useState('17:00')
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const erros = {
    dia: !dia ? 'Escolha o dia.' : dia < hoje ? 'Esse dia já passou.' : '',
    horario: !folga && (!abre || !fecha || fecha <= abre) ? 'O horário de fechar precisa ser depois do de abrir.' : '',
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (erros.dia || erros.horario) return
    setSalvando(true)
    setErro('')
    try {
      await onSalvar(dia, folga ? null : { abre, fecha })
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <form className="cartao pilha servico-form encaixe" onSubmit={salvar} noValidate>
      <h3>Marcar um dia</h3>
      {erro && <MensagemErro texto={erro} />}
      <Campo rotulo="Dia" type="date" min={hoje} value={dia} onChange={(e) => setDia(e.target.value)} erro={tentou ? erros.dia : ''} />
      <div className="escolhas" role="radiogroup" aria-label="O que vai ser nesse dia">
        {(
          [
            [false, 'Vou trabalhar'],
            [true, 'Folga (fechado)'],
          ] as const
        ).map(([valor, texto]) => (
          <button key={texto} type="button" role="radio" className="escolha" aria-checked={folga === valor} onClick={() => setFolga(valor)}>
            {texto}
          </button>
        ))}
      </div>
      {!folga && (
        <div className="dois-campos">
          <Campo rotulo="Abre às" type="time" step={1800} value={abre} onChange={(e) => setAbre(e.target.value)} />
          <Campo
            rotulo="Fecha às"
            type="time"
            step={1800}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            erro={tentou ? erros.horario : ''}
          />
        </div>
      )}
      <div className="servico-form-acoes">
        <Botao tipo="submit" texto="Salvar dia" icone="save-outline" carregando={salvando} />
        <Botao texto="Cancelar" variante="contorno" onClick={onCancelar} />
      </div>
    </form>
  )
}
