// Serviços: mudar preço, duração e descrição, criar serviço novo, tirar do ar ou excluir.
// O preço novo vale só para os próximos agendamentos (os antigos guardam o preço da época).
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { admin, type ServicoAdmin, type ServicoAdminIn } from '../../api'
import { Botao, Campo, Carregando, MensagemErro } from '../../componentes'
import { paraCentavos, reais } from '../../formatar'
import { Icone } from '../../icones'

// Ícones que existem no app e no site.
const ICONES = [
  'water-outline', 'car-outline', 'car-sport-outline', 'sparkles-outline', 'brush-outline', 'color-wand-outline',
  'diamond-outline', 'leaf-outline', 'snow-outline', 'shield-checkmark-outline', 'star-outline', 'flash-outline',
  'moto',
]

const NOVO: ServicoAdminIn = {
  nome: '', preco_centavos: 0, duracao_minutos: 30, descricao: '', icone: 'car-outline', ativo: true,
}

export function PainelServicos() {
  const [lista, setLista] = useState<ServicoAdmin[] | null>(null)
  const [erro, setErro] = useState('')
  const [criando, setCriando] = useState(false)
  const [editando, setEditando] = useState<number | null>(null)

  const buscar = useCallback(
    () =>
      admin
        .servicos()
        .then(setLista)
        .catch((e: Error) => setErro(e.message)),
    [],
  )

  useEffect(() => {
    void buscar()
  }, [buscar])

  return (
    <section className="pilha">
      <p className="suave">
        Mudou o preço? Vale para os próximos agendamentos. Para esconder um serviço por um tempo,
        desmarque "Aparece para os clientes". Para tirar de vez, use "Excluir serviço" (os agendamentos
        antigos e o financeiro continuam com o nome dele).
      </p>
      {!criando && <Botao texto="Novo serviço" icone="add-circle-outline" variante="contorno" onClick={() => setCriando(true)} />}
      {criando && (
        <FormServico
          inicial={NOVO}
          titulo="Novo serviço"
          onSalvar={async (dados) => {
            const novo = await admin.criarServico(dados)
            setLista((l) => [...(l ?? []), novo])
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
      {!lista && !erro && <Carregando texto="Buscando serviços…" />}
      <div className="grade-clientes">
        {lista?.map((s) =>
          editando === s.id ? (
            <FormServico
              key={s.id}
              inicial={s}
              titulo={s.nome}
              onSalvar={async (dados) => {
                const salvo = await admin.salvarServico(s.id, dados)
                setLista((l) => l?.map((x) => (x.id === s.id ? salvo : x)) ?? null)
                setEditando(null)
              }}
              onCancelar={() => setEditando(null)}
              onExcluir={async () => {
                await admin.excluirServico(s.id)
                setLista((l) => l?.filter((x) => x.id !== s.id) ?? null)
                setEditando(null)
              }}
            />
          ) : (
            <CartaoServico key={s.id} servico={s} onEditar={() => setEditando(s.id)} />
          ),
        )}
      </div>
    </section>
  )
}

/** Resumo do serviço; o formulário só abre ao tocar em "Editar" (no celular fica bem mais organizado). */
function CartaoServico({ servico: s, onEditar }: { servico: ServicoAdmin; onEditar: () => void }) {
  return (
    <article className={`cartao servico-cartao ${s.ativo ? '' : 'desativado'}`}>
      <span className="servico-icone">
        <Icone nome={s.icone} tamanho={24} />
      </span>
      <div className="servico-cartao-textos">
        <div className="item-agenda-linha">
          <h3>{s.nome}</h3>
          {!s.ativo && <span className="selo selo-faltou">fora do ar</span>}
        </div>
        {s.descricao && <p className="suave">{s.descricao}</p>}
        <p className="servico-cartao-numeros">
          <b>{reais(s.preco_centavos)}</b>
          <span className="suave">
            <Icone nome="time-outline" tamanho={14} /> {s.duracao_minutos} min
          </span>
        </p>
        <button type="button" className="link" onClick={onEditar}>
          Editar
        </button>
      </div>
    </article>
  )
}

function FormServico({ inicial, titulo, onSalvar, onCancelar, onExcluir }: {
  inicial: ServicoAdminIn
  titulo: string
  onSalvar: (dados: ServicoAdminIn) => Promise<void>
  onCancelar?: () => void
  onExcluir?: () => Promise<void>
}) {
  const [nome, setNome] = useState(inicial.nome)
  const [preco, setPreco] = useState(inicial.preco_centavos ? (inicial.preco_centavos / 100).toFixed(2).replace('.', ',') : '')
  const [duracao, setDuracao] = useState(String(inicial.duracao_minutos))
  const [descricao, setDescricao] = useState(inicial.descricao)
  const [icone, setIcone] = useState(inicial.icone)
  const [ativo, setAtivo] = useState(inicial.ativo)
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [excluindo, setExcluindo] = useState(false)

  async function excluir() {
    if (!onExcluir) return
    const texto = `Excluir o serviço "${inicial.nome}"?\n\nEle some do site, do app e do Painel. Os agendamentos antigos e o financeiro continuam com o nome dele. Não dá para desfazer.`
    if (!window.confirm(texto)) return
    setExcluindo(true)
    setErro('')
    try {
      await onExcluir()
    } catch (e) {
      setErro((e as Error).message)
      setExcluindo(false)
    }
  }

  const centavos = paraCentavos(preco)
  const minutos = Number(duracao)
  const erros = {
    nome: nome.trim().length < 2 ? 'Escreva o nome.' : '',
    preco: centavos === null ? 'Ex.: 45,00' : '',
    duracao: Number.isInteger(minutos) && minutos >= 10 && minutos <= 480 ? '' : 'Entre 10 e 480 minutos.',
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (erros.nome || erros.preco || erros.duracao || centavos === null) return
    setSalvando(true)
    setErro('')
    try {
      await onSalvar({ nome: nome.trim(), preco_centavos: centavos, duracao_minutos: minutos, descricao: descricao.trim(), icone, ativo })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className={`cartao pilha servico-form ${ativo ? '' : 'desativado'}`} onSubmit={salvar} noValidate>
      <div className="item-agenda-linha">
        <h3>
          <Icone nome={icone} tamanho={20} /> {titulo || 'Novo serviço'}
        </h3>
        {!inicial.ativo && <span className="selo selo-faltou">fora do ar</span>}
      </div>
      {erro && <MensagemErro texto={erro} />}
      <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={tentou ? erros.nome : ''} />
      <div className="dois-campos">
        <Campo
          rotulo="Preço (R$)"
          inputMode="decimal"
          placeholder="45,00"
          value={preco}
          onChange={(e) => setPreco(e.target.value)}
          erro={tentou ? erros.preco : ''}
        />
        <Campo
          rotulo="Duração (min)"
          inputMode="numeric"
          value={duracao}
          onChange={(e) => setDuracao(e.target.value.replace(/\D/g, ''))}
          erro={tentou ? erros.duracao : ''}
        />
      </div>
      <Campo rotulo="Descrição" value={descricao} maxLength={200} onChange={(e) => setDescricao(e.target.value)} />
      <div className="pilha-pequena">
        <span className="campo-rotulo">Ícone</span>
        <div className="escolhas icones">
          {ICONES.map((n) => (
            <button key={n} type="button" className="escolha" aria-pressed={icone === n} aria-label={n} onClick={() => setIcone(n)}>
              <Icone nome={n} tamanho={20} />
            </button>
          ))}
        </div>
      </div>
      <label className="marcar">
        <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
        Aparece para os clientes
      </label>
      <div className="servico-form-acoes">
        <Botao tipo="submit" texto="Salvar" icone="save-outline" carregando={salvando} />
        {onCancelar && <Botao texto="Cancelar" variante="contorno" onClick={onCancelar} />}
      </div>
      {onExcluir && (
        <Botao texto="Excluir serviço" icone="trash-outline" variante="perigo" carregando={excluindo} onClick={excluir} />
      )}
    </form>
  )
}
