import { useEffect, useState } from 'react'
import { acoes, dadosDe, hojeISO, lerEstado, useEstado } from '../lib/store'
import { avisoDe, contextoPerfil, pedirIA, registrarAplicador } from '../lib/ia'
import type { CardapioCasa, Compra, ItemMercado, Perfil } from '../lib/types'
import { planoDaPessoa } from '../lib/cardapio'
import { BotaoFoto, Carregando, Erro, useIA } from './comum'
import { despensaParaIA, estaNaDespensa, juntarDespensa, salvarCasa } from '../lib/despensa'

registrarAplicador<{ listaMercado: CardapioCasa['listaMercado'] }>('listaMercado', (r) => {
  const casa = lerEstado().cardapioCasa
  if (!casa || !Array.isArray(r.listaMercado) || !r.listaMercado.length) return
  acoes.salvarCardapioCasa({ ...casa, listaMercado: r.listaMercado.map((i) => ({ ...i, comprado: !!i.comprado && !i.temEmCasa, temEmCasa: !!i.temEmCasa })) })
  return `✅ Lista atualizada pelo cardápio desta semana (${r.listaMercado.length} itens).`
})
registrarAplicador<Omit<Compra, 'id' | 'data'>, { perfilId: string }>('nota', (r, d) => {
  acoes.atualizarDados(d.perfilId, (x) => ({ ...x, compras: [...x.compras, { ...r, id: crypto.randomUUID(), data: hojeISO() }].slice(-12) }))
  // O que foi comprado vai para a despensa e sai da lista de compras.
  const novos = Array.isArray(r.paraDespensa) ? r.paraDespensa : []
  if (!novos.length) return
  let saiu = 0
  salvarCasa((c) => {
    const despensa = juntarDespensa(c.despensa, novos)
    const listaMercado = c.listaMercado.filter((i) => { const tem = estaNaDespensa(i.item, novos.map((n) => ({ ...n, em: '' }))); if (tem) saiu++; return !tem })
    return { ...c, despensa, listaMercado }
  })
  return `✅ ${novos.length} itens foram para "Em casa"${saiu ? ` e ${saiu} saíram da lista de compras` : ''}.`
})

export function Mercado({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const plano = planoDaPessoa(e, perfil)
  const casa = e.cardapioCasa
  const lista = casa?.listaMercado ?? plano?.listaMercado ?? []
  const [nota, setNota] = useState<string>()
  const ia = useIA('nota', (d) => d?.perfilId === perfil.id)
  const iaLista = useIA('listaMercado')
  const [aviso, setAviso] = useState<string>()

  async function atualizarLista() {
    if (!casa) return
    const r = await iaLista.rodar(() => pedirIA<{ listaMercado: CardapioCasa['listaMercado'] }>('listaMercado', {
      pessoas: casa.pessoas.map((x) => x.nome),
      cardapio: casa.dias.map((d) => ({ dia: d.dia, refeicoes: d.refeicoes.filter((x) => !x.livre).map((x) => ({ tipo: x.tipo, porPessoa: Object.fromEntries(Object.entries(x.porPessoa).map(([n, v]) => [n, v.itens.map((i) => `${i.nome} ${i.quantidade}`)])) })) })),
      jaComprados: casa.listaMercado.filter((i) => i.comprado && !i.temEmCasa).map((i) => i.item),
      despensa: despensaParaIA(casa),
    }, { longo: true, aplicar: { nome: 'listaMercado' } }))
    if (r) setAviso(avisoDe(r))
  }
  const categorias = [...new Set(lista.map((i) => i.categoria))]
  const ultima = d.compras.at(-1)

  function mudarItem(idx: number, mudar: (i: ItemMercado) => ItemMercado) {
    if (casa) return acoes.salvarCardapioCasa({ ...casa, listaMercado: casa.listaMercado.map((i, j) => (j === idx ? mudar(i) : i)) })
    acoes.atualizarDados(perfil.id, (x) => x.cardapio ? ({
      ...x,
      cardapio: { ...x.cardapio, listaMercado: x.cardapio.listaMercado.map((i, j) => (j === idx ? mudar(i) : i)) },
    }) : x)
  }
  const marcar = (idx: number) => mudarItem(idx, (i) => ({ ...i, comprado: !i.comprado, temEmCasa: false }))
  const despensa = casa?.despensa ?? []
  const [verDespensa, setVerDespensa] = useState(false)
  const [novoItem, setNovoItem] = useState('')
  const aComprar = lista.filter((i) => !i.temEmCasa)
  // Itens marcados como "tenho em casa" na versão anterior passam para "Em casa".
  useEffect(() => {
    if (casa?.listaMercado.some((i) => i.temEmCasa)) salvarCasa((c) => ({ ...c, despensa: juntarDespensa(c.despensa, c.listaMercado.filter((i) => i.temEmCasa)), listaMercado: c.listaMercado.filter((i) => !i.temEmCasa) }))
  }, [casa])
  const prontos = lista.filter((i) => i.comprado || i.temEmCasa)

  /** 🏠 Já tenho: vai direto para "Em casa" e sai da compra. */
  function tenho(idx: number) {
    salvarCasa((c) => {
      const i = c.listaMercado[idx]
      return i ? { ...c, despensa: juntarDespensa(c.despensa, [i]), listaMercado: c.listaMercado.filter((_, j) => j !== idx) } : c
    })
  }
  /** Fim das compras: o que foi marcado vai para "Em casa"; a lista fica só com o que faltou. */
  function terminarCompras() {
    salvarCasa((c) => ({
      ...c,
      despensa: juntarDespensa(c.despensa, c.listaMercado.filter((i) => i.comprado || i.temEmCasa)),
      listaMercado: c.listaMercado.filter((i) => !i.comprado && !i.temEmCasa),
    }))
    setAviso(`✅ ${prontos.length} ${prontos.length === 1 ? 'item foi' : 'itens foram'} para "Em casa". Agora gere o cardápio da semana com o que vocês têm, na aba Cardápio.`)
  }
  const acabou = (nome: string) => salvarCasa((c) => ({ ...c, despensa: (c.despensa ?? []).filter((x) => x.item !== nome) }))
  function adicionar() {
    const t = novoItem.trim()
    if (!t) return
    salvarCasa((c) => ({ ...c, despensa: juntarDespensa(c.despensa, [{ item: t }]) }))
    setNovoItem('')
  }

  async function lerNota() {
    if (!nota) return
    const r = await ia.rodar(() =>
      pedirIA<Omit<Compra, 'id' | 'data'>>('nota', {
        pessoa: contextoPerfil(perfil),
        listaMercado: aComprar.map((i) => `${i.item} (${i.quantidade})`),
        cardapioDaSemana: plano?.dias.map((x) => ({ dia: x.dia, refeicoes: x.refeicoes.map((y) => `${y.tipo}: ${y.itens.map((i) => i.nome).join(', ')}`) })),
      }, { imagens: [nota], aplicar: { nome: 'nota', dados: { perfilId: perfil.id } } }),
    )
    if (r) setNota(undefined)
  }

  return (
    <div className="tela">
      <h1>Mercado</h1>
      {casa && <p className="nota">Lista da casa ({casa.pessoas.map((x) => x.nome).join(' + ')}), com as quantidades somadas.</p>}
      {casa && casa.dias.length > 0 && (
        <div className="opcoes">
          <button className="sec" disabled={iaLista.carregando} onClick={() => { setAviso(undefined); atualizarLista() }}>{iaLista.carregando ? 'Atualizando…' : '🔄 Atualizar pelo cardápio atual'}</button>
        </div>
      )}
      {aviso && <p className="nota">{aviso}</p>}
      <Erro texto={iaLista.erro} />
      {iaLista.carregando && <Carregando texto="A IA está refazendo a lista de mercado pelo cardápio atual (cerca de 1 minuto). Pode sair do app: você recebe uma notificação quando ficar pronta." />}
      {lista.length === 0 ? <p className="nota">Gere o cardápio da semana e a lista de mercado aparece aqui.</p> : (
        <>
          <p className="nota">{aComprar.filter((i) => i.comprado).length} de {aComprar.length} itens comprados. Marque o que comprar e toque em 🏠 no que já tem em casa.</p>
          {categorias.map((cat) => {
            const itens = lista.map((i, idx) => ({ i, idx })).filter(({ i }) => i.categoria === cat && !i.temEmCasa)
            if (!itens.length) return null
            return (
              <div key={cat} className="cartao">
                <h3>{cat}</h3>
                {itens.map(({ i, idx }) => (
                  <div key={idx} className="linha-item">
                    <label className={`check item-lista ${i.comprado ? 'riscado' : ''}`}>
                      <input type="checkbox" checked={!!i.comprado} onChange={() => marcar(idx)} /> <span>{i.item} <span className="nota">{i.quantidade}</span>{'detalhe' in i && i.detalhe ? <small className="detalhe">{String(i.detalhe)}</small> : null}</span>
                    </label>
                    <button className="sec pequeno" title="Já tenho em casa" onClick={() => tenho(idx)}>🏠</button>
                  </div>
                ))}
              </div>
            )
          })}
          {casa && prontos.length > 0 && (
            <button onClick={terminarCompras}>✅ Terminei as compras ({prontos.length} {prontos.length === 1 ? 'item vai' : 'itens vão'} para “Em casa”)</button>
          )}
        </>
      )}

      {casa && (
        <div className="cartao">
          <div className="linha-entre"><h3>🏠 Em casa ({despensa.length})</h3><button className="sec pequeno" onClick={() => setVerDespensa(!verDespensa)}>{verDespensa ? 'Esconder' : 'Ver'}</button></div>
          <p className="nota">O que vocês têm agora. Entra aqui ao terminar as compras, ao conferir a nota fiscal ou ao tocar em 🏠. O próximo cardápio é montado a partir disto, e a lista de mercado passa a ter só o que falta.</p>
          {verDespensa && despensa.map((x) => (
            <div key={x.item} className="linha-item">
              <span className="item-lista">{x.item} {x.quantidade && <span className="nota">{x.quantidade}</span>}</span>
              <button className="sec pequeno" onClick={() => acabou(x.item)}>Acabou</button>
            </div>
          ))}
          {verDespensa && (
            <div className="linha-item">
              <input placeholder="Adicionar (ex.: arroz 2 kg)" value={novoItem} onChange={(ev) => setNovoItem(ev.target.value)} onKeyDown={(ev) => ev.key === 'Enter' && adicionar()} />
              <button className="sec pequeno" onClick={adicionar}>Adicionar</button>
            </div>
          )}
        </div>
      )}

      <div className="cartao">
        <h3>🧾 Conferir pela nota fiscal</h3>
        <p className="nota">Depois das compras, fotografe o cupom inteiro, bem iluminado e reto. A IA vê o que faltou, coloca o que foi comprado em “Em casa” e orienta sobre as besteirinhas.</p>
        {nota && <img className="foto-prato" src={nota} alt="nota" />}
        <div className="opcoes"><BotaoFoto max={1600} rotulo={nota ? 'Trocar foto' : 'Fotografar nota fiscal'} aoEscolher={setNota} />{nota && <button className="sec" onClick={() => setNota(undefined)}>🗑️ Remover foto</button>}</div>
        {nota && <button disabled={ia.carregando} onClick={lerNota}>{ia.carregando ? 'Lendo…' : 'Analisar nota'}</button>}
        <Erro texto={ia.erro} />
      </div>
      {ia.carregando && <Carregando texto="A IA está lendo a nota fiscal…" />}

      {ultima && (
        <div className="cartao">
          <h3>Última compra · {new Date(ultima.data + 'T12:00').toLocaleDateString('pt-BR')}{ultima.loja ? ` · ${ultima.loja}` : ''}</h3>
          <p>{ultima.resumo}</p>
          {ultima.total ? <p className="nota">Total: R$ {ultima.total.toFixed(2).replace('.', ',')} · {ultima.itens.length} itens</p> : null}
          {ultima.faltaram.length > 0 && <><h4>Faltou comprar</h4><ul>{ultima.faltaram.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {ultima.foraDaLista.length > 0 && <><h4>Fora da lista</h4><ul>{ultima.foraDaLista.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {ultima.besteiras.length > 0 && <><h4>🍫 Besteirinhas: quando e quanto</h4><ul>{ultima.besteiras.map((b) => <li key={b.item}><b>{b.item}:</b> {b.orientacao}</li>)}</ul></>}
          {ultima.ajustesCardapio.length > 0 && <><h4>🔁 Ajustes no cardápio</h4><ul>{ultima.ajustesCardapio.map((x) => <li key={x}>{x}</li>)}</ul></>}
        </div>
      )}
    </div>
  )
}
