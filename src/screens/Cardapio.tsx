import { useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { contextoPerfil, pedirIA } from '../lib/ia'
import { nomesUnicos } from '../lib/cardapio'
import type { CardapioCasa, Perfil } from '../lib/types'
import { Carregando, Erro, useIA } from './comum'

const hojeIdx = () => (new Date().getDay() + 6) % 7
const REFEICOES = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia']

export function Cardapio({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const c = e.cardapioCasa
  const prontos = e.perfis.filter((p) => p.onboardingCompleto)
  const nomes = nomesUnicos(prontos)
  const [dia, setDia] = useState(hojeIdx())
  const [pedido, setPedido] = useState('')
  const [incluidos, setIncluidos] = useState<string[]>(c?.pessoas.map((x) => x.id).filter((id) => nomes[id]) ?? prontos.map((p) => p.id))
  const [juntos, setJuntos] = useState<string[]>(c?.refeicoesJuntos ?? ['Almoço', 'Jantar'])
  const [verTodos, setVerTodos] = useState(false)
  const ia = useIA()
  const eu = c?.pessoas.find((x) => x.id === perfil.id)?.nome
  const alterna = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])

  async function gerar() {
    const pessoas = prontos.filter((p) => incluidos.includes(p.id))
    if (!pessoas.length) return
    const r = await ia.rodar(() =>
      pedirIA<Omit<CardapioCasa, 'geradoEm' | 'atualizadoEm' | 'pessoas' | 'refeicoesJuntos'>>('cardapioCasa', {
        pessoas: pessoas.map((p) => ({ ...contextoPerfil(p), nome: nomes[p.id] })),
        refeicoesJuntos: juntos,
        cardapioAnterior: c ? c.dias.map((x) => ({ dia: x.dia, refeicoes: x.refeicoes.map((y) => `${y.tipo}: ${Object.values(y.porPessoa)[0]?.itens.map((i) => i.nome).join(', ')}`) })) : undefined,
        ultimaCompra: pessoas.map((p) => dadosDe(e, p.id).compras.at(-1)).filter(Boolean).map((x) => ({ itens: x!.itens.map((i) => i.nome), faltaram: x!.faltaram }))[0],
        refeicoesForaDoPlanoRecentes: pessoas.flatMap((p) => dadosDe(e, p.id).refeicoes.filter((x) => !x.dentroDoPlano).slice(-5).map((x) => `${nomes[p.id]}: ${x.descricao}`)),
      }, { texto: pedido || undefined, longo: true }),
    )
    if (r) {
      acoes.salvarCardapioCasa({ ...r, geradoEm: hojeISO(), atualizadoEm: Date.now(), pessoas: pessoas.map((p) => ({ id: p.id, nome: nomes[p.id] })), refeicoesJuntos: juntos })
      setPedido('')
    }
  }

  const atual = c?.dias[dia]
  const outros = c?.pessoas.filter((x) => x.nome !== eu).map((x) => x.nome) ?? []

  return (
    <div className="tela">
      <h1>Cardápio da casa</h1>
      {!c && <p className="nota">A IA monta um cardápio da semana para vocês dois: nas refeições que fazem juntos, o prato é o mesmo e muda só a quantidade de cada um. A lista de mercado já soma tudo.</p>}
      {c && <p className="nota">Para {c.pessoas.map((x) => x.nome).join(' e ')} · gerado em {new Date(c.geradoEm + 'T12:00').toLocaleDateString('pt-BR')}. {c.resumo}</p>}
      {c && !eu && <p className="aviso">⚠️ {perfil.nome.split(' ')[0]} não está neste cardápio. Gere de novo incluindo essa pessoa.</p>}

      {c && atual && (
        <>
          <div className="dias">
            {c.dias.map((x, i) => <button key={x.dia} className={i === dia ? 'sel' : ''} onClick={() => setDia(i)}>{x.dia.slice(0, 3)}</button>)}
          </div>
          <div className="linha-entre">
            <p className="nota">{eu && atual.totais[eu] ? `${eu}: ${atual.totais[eu].kcal} kcal · P ${atual.totais[eu].proteina} g · C ${atual.totais[eu].carbo} g · G ${atual.totais[eu].gordura} g` : ''}</p>
            {outros.length > 0 && <label className="check pequeno-check"><input type="checkbox" checked={verTodos} onChange={(ev) => setVerTodos(ev.target.checked)} /> Ver de todos</label>}
          </div>
          {atual.refeicoes.map((r) => {
            const quem = verTodos || !eu ? Object.keys(r.porPessoa) : Object.keys(r.porPessoa).filter((n) => n === eu)
            if (!quem.length) return null
            return (
              <div key={r.tipo + r.horario} className={`cartao ${r.livre ? 'livre' : ''}`}>
                <div className="linha-entre"><h3>{r.livre ? '🎉 ' : ''}{r.tipo}</h3><span className="nota">{r.horario}</span></div>
                <div className="opcoes">{r.juntos && <span className="selo">👫 Juntos</span>}{r.livre && <span className="selo">Refeição livre</span>}</div>
                {quem.map((n) => (
                  <div key={n} className="porcao">
                    {(quem.length > 1 || n !== eu) && <h4>{n} · {r.porPessoa[n].kcal} kcal</h4>}
                    <ul>{r.porPessoa[n].itens.map((i) => <li key={i.nome}>{i.nome}: <b>{i.quantidade}</b> <span className="nota">({i.kcal} kcal)</span></li>)}</ul>
                    {quem.length === 1 && n === eu && <p className="nota">{r.porPessoa[n].kcal} kcal</p>}
                  </div>
                ))}
              </div>
            )
          })}
          {c.dicas.length > 0 && <div className="cartao"><h3>💡 Dicas da semana</h3><ul>{c.dicas.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        </>
      )}

      <div className="cartao">
        <h3>{c ? 'Gerar novo cardápio' : 'Gerar cardápio da casa'}</h3>
        <label>Quem entra no cardápio</label>
        <div className="opcoes">
          {prontos.map((p) => <button key={p.id} className={incluidos.includes(p.id) ? 'sel' : ''} onClick={() => setIncluidos(alterna(incluidos, p.id))}>{nomes[p.id]}</button>)}
        </div>
        {prontos.length < 2 && <p className="nota">Quando a outra pessoa fizer o cadastro no celular dela (com o mesmo código da IA), ela aparece aqui automaticamente.</p>}
        <label>Refeições que vocês fazem juntos (mesmo prato)</label>
        <div className="opcoes">
          {REFEICOES.map((x) => <button key={x} className={juntos.includes(x) ? 'sel' : ''} onClick={() => setJuntos(alterna(juntos, x))}>{x}</button>)}
        </div>
        <textarea placeholder="Opcional: algum pedido? (ex.: mais opções de marmita, sem peixe esta semana, refeição livre no domingo)" value={pedido} onChange={(ev) => setPedido(ev.target.value)} />
        <button disabled={ia.carregando || !incluidos.length} onClick={gerar}>{ia.carregando ? 'Montando…' : c ? 'Gerar de novo' : 'Gerar cardápio da semana'}</button>
        <Erro texto={ia.erro} />
      </div>
      {ia.carregando && <Carregando texto="A IA está montando o cardápio da casa e a lista de mercado (pode levar 2 a 3 minutos; mantenha o app aberto)…" />}
    </div>
  )
}
