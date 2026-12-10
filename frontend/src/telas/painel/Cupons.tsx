// Cupons de desconto: criar, mudar e desativar. O cliente digita o código ao agendar
// (no site ou no app) e o desconto já sai no valor a pagar.
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { admin, type Cupom, type CupomIn } from '../../api'
import { Botao, Campo, Carregando, MensagemErro } from '../../componentes'
import { paraCentavos, paraData, reais } from '../../formatar'
import { Icone } from '../../icones'

const NOVO: CupomIn = {
  codigo: '', tipo: 'porcentagem', valor: 10, validade: null, limite_usos: null, uma_vez_por_cliente: true, ativo: true,
}

const dataBR = (dia: string) => paraData(dia).toLocaleDateString('pt-BR')

export function PainelCupons() {
  const [lista, setLista] = useState<Cupom[] | null>(null)
  const [erro, setErro] = useState('')
  const [criando, setCriando] = useState(false)
  const [editando, setEditando] = useState<number | null>(null)

  const buscar = useCallback(
    () =>
      admin
        .cupons()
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
        O cliente digita o código na hora de agendar e o desconto já sai no valor a pagar. Para parar um
        cupom, desmarque "Ativo" (o histórico continua no financeiro).
      </p>
      {!criando && <Botao texto="Novo cupom" icone="add-circle-outline" variante="contorno" onClick={() => setCriando(true)} />}
      {criando && (
        <FormCupom
          inicial={NOVO}
          onSalvar={async (dados) => {
            const novo = await admin.criarCupom(dados)
            setLista((l) => [novo, ...(l ?? [])])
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
      {!lista && !erro && <Carregando texto="Buscando cupons…" />}
      {lista?.length === 0 && !criando && <p className="vazio-pequeno suave">Nenhum cupom criado ainda.</p>}

      <div className="grade-clientes">
        {lista?.map((c) =>
          editando === c.id ? (
            <FormCupom
              key={c.id}
              inicial={c}
              usado={c.usos > 0}
              onSalvar={async (dados) => {
                const salvo = await admin.salvarCupom(c.id, dados)
                setLista((l) => l?.map((x) => (x.id === c.id ? salvo : x)) ?? null)
                setEditando(null)
              }}
              onCancelar={() => setEditando(null)}
            />
          ) : (
            <CartaoCupom key={c.id} cupom={c} onEditar={() => setEditando(c.id)} />
          ),
        )}
      </div>
    </section>
  )
}

function CartaoCupom({ cupom: c, onEditar }: { cupom: Cupom; onEditar: () => void }) {
  const regras = [
    c.validade ? `vale até ${dataBR(c.validade)}` : 'sem validade',
    c.limite_usos ? `${c.usos} de ${c.limite_usos} usos` : `${c.usos} uso${c.usos === 1 ? '' : 's'}`,
    c.uma_vez_por_cliente ? 'uma vez por cliente' : 'cliente pode repetir',
  ]
  return (
    <article className={`cartao cupom ${c.ativo ? '' : 'desativado'}`}>
      <div className="item-agenda-linha">
        <span className="cupom-codigo">
          <Icone nome="pricetag-outline" tamanho={18} /> {c.codigo}
        </span>
        <span className={`selo ${c.ativo ? 'selo-concluido' : 'selo-faltou'}`}>{c.ativo ? 'Ativo' : 'Desativado'}</span>
      </div>
      <b className="cupom-desconto">{c.descricao}</b>
      <p className="suave">{regras.join(' · ')}</p>
      <button type="button" className="link" onClick={onEditar}>
        Editar
      </button>
    </article>
  )
}

function FormCupom({ inicial, usado, onSalvar, onCancelar }: {
  inicial: CupomIn
  usado?: boolean // já usado: o código não pode mudar
  onSalvar: (dados: CupomIn) => Promise<void>
  onCancelar: () => void
}) {
  const [codigo, setCodigo] = useState(inicial.codigo)
  const [tipo, setTipo] = useState(inicial.tipo)
  const [valor, setValor] = useState(
    inicial.tipo === 'valor' ? (inicial.valor / 100).toFixed(2).replace('.', ',') : String(inicial.valor),
  )
  const [validade, setValidade] = useState(inicial.validade ?? '')
  const [limite, setLimite] = useState(inicial.limite_usos ? String(inicial.limite_usos) : '')
  const [umaVez, setUmaVez] = useState(inicial.uma_vez_por_cliente)
  const [ativo, setAtivo] = useState(inicial.ativo)
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const codigoLimpo = codigo.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const numero = tipo === 'porcentagem' ? Number(valor) : paraCentavos(valor)
  const erros = {
    codigo: codigoLimpo.length < 3 ? 'Pelo menos 3 letras ou números.' : '',
    valor:
      tipo === 'porcentagem'
        ? Number.isInteger(numero) && numero! >= 1 && numero! <= 100 ? '' : 'De 1 a 100.'
        : numero && numero > 0 ? '' : 'Ex.: 10,00',
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (erros.codigo || erros.valor || !numero) return
    setSalvando(true)
    setErro('')
    try {
      await onSalvar({
        codigo: codigoLimpo,
        tipo,
        valor: numero,
        validade: validade || null,
        limite_usos: limite ? Number(limite) : null,
        uma_vez_por_cliente: umaVez,
        ativo,
      })
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <form className="cartao pilha servico-form encaixe" onSubmit={salvar} noValidate>
      <h3>{inicial.codigo ? `Editar ${inicial.codigo}` : 'Novo cupom'}</h3>
      {erro && <MensagemErro texto={erro} />}
      <Campo
        rotulo="Código que o cliente digita"
        icone="pricetag-outline"
        placeholder="BEMVINDO10"
        className="cupom-input"
        value={codigo}
        disabled={usado}
        onChange={(e) => setCodigo(e.target.value.toUpperCase())}
        erro={tentou ? erros.codigo : usado ? 'Já foi usado: o código não muda.' : ''}
      />
      <div className="pilha-pequena">
        <span className="campo-rotulo">Tipo de desconto</span>
        <div className="escolhas" role="radiogroup" aria-label="Tipo de desconto">
          {(
            [
              ['porcentagem', 'Porcentagem (%)'],
              ['valor', 'Valor (R$)'],
            ] as const
          ).map(([t, texto]) => (
            <button
              key={t}
              type="button"
              role="radio"
              className="escolha"
              aria-checked={tipo === t}
              onClick={() => {
                setTipo(t)
                setValor(t === 'porcentagem' ? '10' : '10,00')
              }}
            >
              {texto}
            </button>
          ))}
        </div>
      </div>
      <div className="dois-campos">
        <Campo
          rotulo={tipo === 'porcentagem' ? 'Desconto (%)' : 'Desconto (R$)'}
          inputMode={tipo === 'porcentagem' ? 'numeric' : 'decimal'}
          value={valor}
          onChange={(e) => setValor(tipo === 'porcentagem' ? e.target.value.replace(/\D/g, '') : e.target.value)}
          erro={tentou ? erros.valor : ''}
        />
        <Campo
          rotulo="Limite de usos"
          inputMode="numeric"
          placeholder="Sem limite"
          value={limite}
          onChange={(e) => setLimite(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      <Campo rotulo="Vale até (opcional)" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
      {tipo === 'valor' && numero ? (
        <p className="suave">Num serviço de R$ 40,00, o cliente paga {reais(Math.max(0, 4000 - numero))}.</p>
      ) : null}
      <label className="marcar">
        <input type="checkbox" checked={umaVez} onChange={(e) => setUmaVez(e.target.checked)} />
        Cada cliente usa uma vez só (pelo telefone)
      </label>
      <label className="marcar">
        <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
        Ativo
      </label>
      <div className="servico-form-acoes">
        <Botao tipo="submit" texto="Salvar cupom" icone="save-outline" carregando={salvando} />
        <Botao texto="Cancelar" variante="contorno" onClick={onCancelar} />
      </div>
    </form>
  )
}
