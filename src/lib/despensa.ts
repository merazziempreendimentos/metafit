import { acoes, hojeISO, lerEstado } from './store'
import type { CardapioCasa, ItemDespensa } from './types'

const chave = (s: string) => s.trim().toLowerCase()

/** Junta itens novos à despensa (mesmo nome = atualiza a quantidade). */
export function juntarDespensa(atual: ItemDespensa[] | undefined, novos: { item: string; quantidade?: string; categoria?: string }[]): ItemDespensa[] {
  const mapa = new Map((atual ?? []).map((i) => [chave(i.item), i]))
  for (const n of novos) {
    if (!n.item?.trim()) continue
    mapa.set(chave(n.item), { item: n.item.trim(), quantidade: n.quantidade || undefined, categoria: n.categoria || mapa.get(chave(n.item))?.categoria, em: hojeISO() })
  }
  return [...mapa.values()]
}

/** O item da lista é o mesmo alimento de algum da despensa? (nome igual ou um contém o outro) */
export function estaNaDespensa(nome: string, despensa: ItemDespensa[] | undefined) {
  const n = chave(nome)
  return (despensa ?? []).some((d) => { const x = chave(d.item); return x === n || (x.length > 3 && n.includes(x)) || (n.length > 3 && x.includes(n)) })
}

export function salvarCasa(mudar: (c: CardapioCasa) => CardapioCasa) {
  const c = lerEstado().cardapioCasa
  if (c) acoes.salvarCardapioCasa(mudar(c))
}

/** Para mandar à IA: o que a casa tem agora. */
export const despensaParaIA = (c?: CardapioCasa) => (c?.despensa ?? []).map((i) => (i.quantidade ? `${i.item} (${i.quantidade})` : i.item))
