import { useState } from 'react'
import { acoes, dadosDe, hojeISO, lerEstado, useEstado } from '../lib/store'
import { avisoDe, contextoPerfil, pedirIA, registrarAplicador } from '../lib/ia'
import { despensaParaIA } from '../lib/despensa'
import { metaBase } from '../lib/calc'
import { nomesUnicos } from '../lib/cardapio'
import type { CardapioCasa, Perfil, Receitas, RefeicaoCasa } from '../lib/types'
import { Carregando, Erro, useIA } from './comum'

type NovoCardapio = Omit<CardapioCasa, 'geradoEm' | 'atualizadoEm' | 'pessoas' | 'refeicoesJuntos'>
type Ajuste = Omit<CardapioCasa, 'geradoEm' | 'atualizadoEm' | 'pessoas' | 'refeicoesJuntos' | 'receitas'> & { resumoAjuste?: string; novaMetaKcal?: Record<string, number> }

/** Mantém marcado o que a casa já tem, quando a lista é refeita. */
function manterTenho(nova: CardapioCasa['listaMercado'] | undefined): CardapioCasa['listaMercado'] {
  const tenho = new Set((lerEstado().cardapioCasa?.listaMercado ?? []).filter((i) => i.temEmCasa).map((i) => i.item.toLowerCase()))
  return (nova ?? []).map((i) => (tenho.has(i.item.toLowerCase()) ? { ...i, temEmCasa: true } : i))
}

// O que fazer com cada resposta da IA, mesmo se ela chegar com o app reaberto.
registrarAplicador<NovoCardapio, { pessoas: CardapioCasa['pessoas']; refeicoesJuntos: string[] }>('cardapioCasa', (r, d) => {
  acoes.salvarCardapioCasa({ ...r, listaMercado: manterTenho(r.listaMercado), despensa: lerEstado().cardapioCasa?.despensa, geradoEm: hojeISO(), atualizadoEm: Date.now(), pessoas: d.pessoas, refeicoesJuntos: d.refeicoesJuntos })
})
registrarAplicador<Ajuste, { pessoas: { id: string; nome: string }[] }>('ajustarCardapio', (r, d) => {
  const c = lerEstado().cardapioCasa
  if (!c || !Array.isArray(r.dias) || !r.dias.length) return
  const { resumoAjuste, novaMetaKcal, ...novo } = r
  acoes.salvarCardapioCasa({ ...c, ...novo, listaMercado: novo.listaMercado?.length ? manterTenho(novo.listaMercado) : c.listaMercado, dicas: novo.dicas ?? c.dicas, receitas: undefined })
  const metasMudadas: string[] = []
  for (const x of d.pessoas) {
    const p = lerEstado().perfis.find((y) => y.id === x.id)
    const alvo = novaMetaKcal?.[x.nome]
    if (p && typeof alvo === 'number' && alvo > 0) {
      acoes.ajustarMeta(p.id, Math.round(alvo - metaBase(p).kcal))
      metasMudadas.push(`${x.nome}: ${Math.round(alvo)} kcal/dia`)
    }
  }
  return `✅ Cardápio ajustado. ${resumoAjuste ?? ''}${metasMudadas.length ? ` Nova meta: ${metasMudadas.join(', ')}.` : ''}`
})
registrarAplicador<RefeicaoCasa & { comprarExtra?: string[] }, { dia: number; idx: number; tipo: string; horario: string }>('trocarRefeicao', (r, d) => {
  const c = lerEstado().cardapioCasa
  if (!c) return
  const { comprarExtra, ...nova } = r
  const dias = c.dias.map((x, i) => (i === d.dia ? { ...x, refeicoes: x.refeicoes.map((y, j) => (j === d.idx ? { ...nova, tipo: d.tipo, horario: d.horario } : y)) } : x))
  const extras = (comprarExtra ?? []).filter((x) => !c.listaMercado.some((i) => i.item.toLowerCase() === x.toLowerCase()))
  acoes.salvarCardapioCasa({ ...c, dias, listaMercado: [...c.listaMercado, ...extras.map((x) => ({ categoria: 'Extras (trocas)', item: x, quantidade: '' }))] })
  return extras.length ? `Refeição trocada. Adicionei à lista de mercado: ${extras.join(', ')}.` : 'Refeição trocada.'
})
registrarAplicador<Receitas>('receitas', (r) => {
  const c = lerEstado().cardapioCasa
  if (c) acoes.salvarCardapioCasa({ ...c, receitas: r })
})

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
  const [usarDespensa, setUsarDespensa] = useState(true)
  const [juntos, setJuntos] = useState<string[]>(c?.refeicoesJuntos ?? ['Almoço', 'Jantar'])
  const [verTodos, setVerTodos] = useState(false)
  const [trocando, setTrocando] = useState<{ idx: number; motivo: string }>()
  const [aviso, setAviso] = useState<string>()
  const ia = useIA('cardapioCasa')
  const iaTroca = useIA('trocarRefeicao')
  const iaRec = useIA('receitas')
  const iaAjuste = useIA('ajustarCardapio')
  const [ajuste, setAjuste] = useState('')

  async function ajustar(textoPedido: string) {
    if (!c || !textoPedido.trim()) return
    const pessoas = prontos.filter((p) => c.pessoas.some((x) => x.id === p.id))
    const r = await iaAjuste.rodar(() => pedirIA<Ajuste>('ajustarCardapio', {
      pessoas: pessoas.map((p) => ({ ...contextoPerfil(p), nome: nomes[p.id] })),
      refeicoesJuntos: c.refeicoesJuntos,
      cardapioAtual: { resumo: c.resumo, dias: c.dias },
      despensa: despensaParaIA(c),
    }, { texto: textoPedido, longo: true, aplicar: { nome: 'ajustarCardapio', dados: { pessoas: pessoas.map((p) => ({ id: p.id, nome: nomes[p.id] })) } } }))
    if (!r) return
    setAjuste('')
    setAviso(avisoDe(r))
  }

  function contextoDe(nomesNaRefeicao: string[]) {
    return prontos.filter((p) => nomesNaRefeicao.includes(nomes[p.id])).map((p) => ({ ...contextoPerfil(p), nome: nomes[p.id] }))
  }

  async function trocar(idx: number, motivo: string) {
    if (!c) return
    const ref = c.dias[dia].refeicoes[idx]
    const r = await iaTroca.rodar(() => pedirIA<RefeicaoCasa & { comprarExtra?: string[] }>('trocarRefeicao', {
      pessoas: contextoDe(Object.keys(ref.porPessoa)), dia: c.dias[dia].dia, refeicaoAtual: ref,
      listaMercado: c.listaMercado.map((i) => i.item),
    }, { texto: motivo || 'Quero outra opção', aplicar: { nome: 'trocarRefeicao', dados: { dia, idx, tipo: ref.tipo, horario: ref.horario } } }))
    if (!r) return
    setTrocando(undefined)
    setAviso(avisoDe(r))
  }

  async function gerarReceitas() {
    if (!c) return
    await iaRec.rodar(() => pedirIA<Receitas>('receitas', {
      pessoas: c.pessoas.map((x) => x.nome),
      cardapio: c.dias.map((d) => ({ dia: d.dia, refeicoes: d.refeicoes.map((x) => ({ tipo: x.tipo, juntos: x.juntos, porPessoa: Object.fromEntries(Object.entries(x.porPessoa).map(([n, v]) => [n, v.itens.map((i) => `${i.nome} ${i.quantidade}`)])) })) })),
    }, { longo: true, aplicar: { nome: 'receitas' } }))
  }
  const eu = c?.pessoas.find((x) => x.id === perfil.id)?.nome
  const alterna = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])

  async function gerar() {
    const pessoas = prontos.filter((p) => incluidos.includes(p.id))
    if (!pessoas.length) return
    const r = await ia.rodar(() =>
      pedirIA<NovoCardapio>('cardapioCasa', {
        pessoas: pessoas.map((p) => ({ ...contextoPerfil(p), nome: nomes[p.id] })),
        refeicoesJuntos: juntos,
        despensa: despensaParaIA(c),
        priorizarDespensa: usarDespensa && !!c?.despensa?.length,
        cardapioAnterior: c ? c.dias.map((x) => ({ dia: x.dia, refeicoes: x.refeicoes.map((y) => `${y.tipo}: ${Object.values(y.porPessoa)[0]?.itens.map((i) => i.nome).join(', ')}`) })) : undefined,
        ultimaCompra: pessoas.map((p) => dadosDe(e, p.id).compras.at(-1)).filter(Boolean).map((x) => ({ itens: x!.itens.map((i) => i.nome), faltaram: x!.faltaram }))[0],
        refeicoesForaDoPlanoRecentes: pessoas.flatMap((p) => dadosDe(e, p.id).refeicoes.filter((x) => !x.dentroDoPlano).slice(-5).map((x) => `${nomes[p.id]}: ${x.descricao}`)),
      }, { texto: pedido || undefined, longo: true, aplicar: { nome: 'cardapioCasa', dados: { pessoas: pessoas.map((p) => ({ id: p.id, nome: nomes[p.id] })), refeicoesJuntos: juntos } } }),
    )
    if (r) setPedido('')
  }

  const atual = c?.dias[dia]
  const ajusteHoje = dadosDe(e, perfil.id).ajusteDia?.data === hojeISO() ? dadosDe(e, perfil.id).ajusteDia : undefined
  const outros = c?.pessoas.filter((x) => x.nome !== eu).map((x) => x.nome) ?? []

  return (
    <div className="tela">
      <h1>Cardápio da casa</h1>
      {!c && <p className="nota">A IA monta um cardápio da semana para vocês dois: nas refeições que fazem juntos, o prato é o mesmo e muda só a quantidade de cada um. A lista de mercado já soma tudo.</p>}
      {c && <p className="nota">Para {c.pessoas.map((x) => x.nome).join(' e ')} · gerado em {new Date(c.geradoEm + 'T12:00').toLocaleDateString('pt-BR')}. {c.resumo}</p>}
      {c && (
        <div className="cartao">
          <h3>✏️ Ajustar o cardápio com a IA</h3>
          <p className="nota">Escreva o que quer mudar. A IA reescreve a semana, recalcula a lista de mercado e, se for o caso, a sua meta diária.</p>
          <div className="opcoes">
            {['Achei muita comida: reduza as quantidades em todos os dias', 'Mais proteína e menos carboidrato à noite', 'Marmitas mais fáceis de preparar'].map((x) => (
              <button key={x} className="pequeno" onClick={() => setAjuste(x)}>{x}</button>
            ))}
          </div>
          <textarea placeholder="Ex.: estou ficando estufado, reduza uns 15% da comida todos os dias; troque o café da manhã por algo sem pão" value={ajuste} onChange={(ev) => setAjuste(ev.target.value)} />
          <button disabled={iaAjuste.carregando || !ajuste.trim()} onClick={() => ajustar(ajuste)}>{iaAjuste.carregando ? 'Ajustando…' : 'Ajustar cardápio'}</button>
          <Erro texto={iaAjuste.erro} />
        </div>
      )}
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
          {aviso && <p className="dica-box">{aviso}</p>}
          {ajusteHoje && dia === hojeIdx() && (
            <div className="cartao destaque">
              <h3>🔁 Resto de hoje ajustado pelo coach</h3>
              <p className="nota">{ajusteHoje.motivo}</p>
              {ajusteHoje.refeicoes.map((r) => (
                <div key={r.tipo + r.horario} className="porcao"><h4>{r.tipo} · {r.horario} · {r.kcal} kcal</h4><ul>{r.itens.map((i) => <li key={i.nome}>{i.nome}: <b>{i.quantidade}</b></li>)}</ul></div>
              ))}
              <p className="nota">As refeições abaixo são o plano original da semana.</p>
            </div>
          )}
          {atual.refeicoes.map((r, idx) => {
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
                {trocando?.idx === idx ? (
                  <div className="troca">
                    <input placeholder="Por quê? (ex.: sem frango hoje, algo mais rápido)" value={trocando.motivo} onChange={(ev) => setTrocando({ idx, motivo: ev.target.value })} />
                    <div className="linha"><button className="sec" onClick={() => setTrocando(undefined)}>Cancelar</button><button disabled={iaTroca.carregando} onClick={() => trocar(idx, trocando.motivo)}>{iaTroca.carregando ? 'Trocando…' : 'Trocar'}</button></div>
                    <Erro texto={iaTroca.erro} />
                  </div>
                ) : <button className="sec pequeno" onClick={() => { setAviso(undefined); setTrocando({ idx, motivo: '' }) }}>🔄 Não quero isso hoje</button>}
              </div>
            )
          })}
          <div className="cartao">
            <h3>📖 Receitas e marmitas</h3>
            {!c.receitas ? (
              <>
                <p className="nota">Modo de preparo dos pratos da semana e um plano para cozinhar em lote no domingo.</p>
                <button disabled={iaRec.carregando} onClick={gerarReceitas}>{iaRec.carregando ? 'Escrevendo receitas…' : 'Gerar receitas e plano de marmitas'}</button>
              </>
            ) : (
              <>
                <h4>🍱 Preparo em lote</h4>
                {c.receitas.marmitas.map((m) => (
                  <details key={m.nome} className="receita"><summary><b>{m.nome}</b> <span className="nota">· {m.quando} · {m.rendimento}</span></summary>
                    <p className="nota">Ingredientes</p><ul>{m.ingredientes.map((x) => <li key={x}>{x}</li>)}</ul>
                    <p className="nota">Preparo</p><ol>{m.passos.map((x) => <li key={x}>{x}</li>)}</ol>
                    <p className="nota">🧊 {m.armazenamento}</p>
                  </details>
                ))}
                <h4>👩‍🍳 Receitas da semana</h4>
                {c.receitas.receitas.map((r) => (
                  <details key={r.prato} className="receita"><summary><b>{r.prato}</b> <span className="nota">· {r.tempo}</span></summary>
                    <p className="nota">Ingredientes</p><ul>{r.ingredientes.map((x) => <li key={x}>{x}</li>)}</ul>
                    <p className="nota">Preparo</p><ol>{r.passos.map((x) => <li key={x}>{x}</li>)}</ol>
                    {r.dica && <p className="nota">💡 {r.dica}</p>}
                  </details>
                ))}
                <button className="sec pequeno" disabled={iaRec.carregando} onClick={gerarReceitas}>{iaRec.carregando ? 'Escrevendo…' : 'Gerar de novo'}</button>
              </>
            )}
            <Erro texto={iaRec.erro} />
          </div>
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
        {!!c?.despensa?.length && (
          <label className="check"><input type="checkbox" checked={usarDespensa} onChange={(ev) => setUsarDespensa(ev.target.checked)} /> Montar com o que tenho em casa ({c.despensa.length} itens na aba Mercado) e pôr na lista só o que falta</label>
        )}
        <button disabled={ia.carregando || !incluidos.length} onClick={gerar}>{ia.carregando ? 'Montando…' : usarDespensa && c?.despensa?.length ? 'Gerar cardápio com o que tenho em casa' : c ? 'Gerar de novo' : 'Gerar cardápio da semana'}</button>
        <Erro texto={ia.erro} />
      </div>
      {iaAjuste.carregando && <Carregando texto="A IA está ajustando o cardápio da semana (cerca de 1 minuto)…" />}
      {iaRec.carregando && <Carregando texto="A IA está escrevendo as receitas e o plano de marmitas (1 a 2 minutos)…" />}
      {ia.carregando && <Carregando texto="A IA está montando o cardápio da casa e a lista de mercado (2 a 3 minutos). Pode sair do app: o pedido continua e você recebe uma notificação quando ficar pronto." />}
    </div>
  )
}
