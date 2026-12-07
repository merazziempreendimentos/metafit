import { useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { contextoPerfil, pedirIA } from '../lib/ia'
import type { Cardapio as TCardapio, Perfil } from '../lib/types'
import { Carregando, Erro, useIA } from './comum'

const hojeIdx = () => (new Date().getDay() + 6) % 7

export function Cardapio({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const c = d.cardapio
  const [dia, setDia] = useState(hojeIdx())
  const [pedido, setPedido] = useState('')
  const ia = useIA()

  async function gerar() {
    const ultimaCompra = d.compras.at(-1)
    const r = await ia.rodar(() =>
      pedirIA<Omit<TCardapio, 'geradoEm'>>('cardapio', {
        pessoa: contextoPerfil(perfil),
        cardapioAnterior: c ? c.dias.map((x) => ({ dia: x.dia, refeicoes: x.refeicoes.map((y) => y.itens.map((i) => i.nome).join(', ')) })) : undefined,
        ultimaCompra: ultimaCompra ? { itens: ultimaCompra.itens.map((i) => i.nome), faltaram: ultimaCompra.faltaram } : undefined,
        refeicoesForaDoPlanoRecentes: d.refeicoes.filter((x) => !x.dentroDoPlano).slice(-10).map((x) => x.descricao),
      }, { texto: pedido || undefined, longo: true }),
    )
    if (r) {
      acoes.atualizarDados(perfil.id, (x) => ({ ...x, cardapio: { ...r, geradoEm: hojeISO() } }))
      setPedido('')
    }
  }

  const atual = c?.dias[dia]

  return (
    <div className="tela">
      <h1>Cardápio</h1>
      {!c && <p className="nota">A IA monta um cardápio da semana com base no seu perfil, metas, gostos e rotina, com uma refeição livre e a lista de mercado.</p>}
      {c && <p className="nota">Gerado em {new Date(c.geradoEm + 'T12:00').toLocaleDateString('pt-BR')}. {c.resumo}</p>}

      {c && (
        <>
          <div className="dias">
            {c.dias.map((x, i) => <button key={x.dia} className={i === dia ? 'sel' : ''} onClick={() => setDia(i)}>{x.dia.slice(0, 3)}</button>)}
          </div>
          {atual && (
            <>
              <p className="nota">{atual.kcal} kcal · P {atual.proteina} g · C {atual.carbo} g · G {atual.gordura} g</p>
              {atual.refeicoes.map((r) => (
                <div key={r.tipo + r.horario} className={`cartao ${r.livre ? 'livre' : ''}`}>
                  <div className="linha-entre"><h3>{r.livre ? '🎉 ' : ''}{r.tipo}</h3><span className="nota">{r.horario} · {r.kcal} kcal</span></div>
                  {r.livre && <p className="selo">Refeição livre</p>}
                  <ul>{r.itens.map((i) => <li key={i.nome}>{i.nome}: <b>{i.quantidade}</b> <span className="nota">({i.kcal} kcal)</span></li>)}</ul>
                </div>
              ))}
            </>
          )}
          {c.dicas.length > 0 && (
            <div className="cartao"><h3>💡 Dicas da semana</h3><ul>{c.dicas.map((x) => <li key={x}>{x}</li>)}</ul></div>
          )}
        </>
      )}

      <div className="cartao">
        <h3>{c ? 'Gerar novo cardápio' : 'Gerar meu cardápio'}</h3>
        <textarea placeholder="Opcional: algum pedido? (ex.: mais opções de marmita, sem peixe esta semana, refeição livre no domingo)" value={pedido} onChange={(ev) => setPedido(ev.target.value)} />
        <button disabled={ia.carregando} onClick={gerar}>{ia.carregando ? 'Montando…' : c ? 'Gerar de novo' : 'Gerar cardápio da semana'}</button>
        <Erro texto={ia.erro} />
      </div>
      {ia.carregando && <Carregando texto="A IA está montando seu cardápio e a lista de mercado (pode levar 1 a 2 minutos; mantenha o app aberto)…" />}
    </div>
  )
}
