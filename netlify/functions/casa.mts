import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { autorizar } from '../lib/gemini.mts'

/**
 * Dados compartilhados da casa (casal): perfis, registros e cardápio da casa.
 * Cada pessoa fica numa chave própria ("pessoa/<id>"), então dois celulares
 * salvando ao mesmo tempo não apagam o que o outro mandou.
 */
const ID = /^[\w-]{8,64}$/

export default async (req: Request) => {
  const negado = autorizar(req)
  if (negado) return Response.json(negado.corpo, { status: negado.status })
  const store = getStore({ name: 'casa', consistency: 'strong' })

  if (req.method === 'GET') {
    const { blobs } = await store.list({ prefix: 'pessoa/' })
    const pessoas = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean)
    const cardapio = await store.get('cardapio', { type: 'json' })
    const ext = await store.list({ prefix: 'externo/' })
    const externos = (await Promise.all(ext.blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean)
    return Response.json({ pessoas, cardapio, externos }, { headers: { 'cache-control': 'no-store' } })
  }

  let corpo: { pessoa?: { id?: string; atualizadoEm?: number }; cardapio?: { atualizadoEm?: number } }
  try {
    corpo = await req.json()
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }
  if (corpo.pessoa) {
    const id = corpo.pessoa.id ?? ''
    if (!ID.test(id)) return Response.json({ erro: 'Pessoa inválida.' }, { status: 400 })
    const atual = (await store.get(`pessoa/${id}`, { type: 'json' })) as { atualizadoEm?: number } | null
    if (!atual || (atual.atualizadoEm ?? 0) <= (corpo.pessoa.atualizadoEm ?? 0)) await store.setJSON(`pessoa/${id}`, corpo.pessoa)
  }
  if (corpo.cardapio) {
    const atual = (await store.get('cardapio', { type: 'json' })) as { atualizadoEm?: number } | null
    if (!atual || (atual.atualizadoEm ?? 0) <= (corpo.cardapio.atualizadoEm ?? 0)) await store.setJSON('cardapio', corpo.cardapio)
  }
  return Response.json({ ok: true })
}

export const config: Config = { path: '/api/casa', method: ['GET', 'POST'] }
