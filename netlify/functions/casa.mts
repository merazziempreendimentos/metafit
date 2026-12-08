import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { contas, lerCasa, prefixoCasa, usuarioDaRequisicao } from '../lib/conta.mts'

/**
 * Dados da casa da conta logada: perfis, registros e cardápio da casa.
 * Cada pessoa fica numa chave própria ("<prefixo>pessoa/<id>"), então dois aparelhos
 * salvando ao mesmo tempo não apagam o que o outro mandou.
 */
const ID = /^[\w-]{8,64}$/

export default async (req: Request) => {
  const u = await usuarioDaRequisicao(req)
  if (!u) return Response.json({ erro: 'Sua sessão expirou. Entre de novo na sua conta.' }, { status: 401 })
  const store = getStore({ name: 'casa', consistency: 'strong' })
  const pre = prefixoCasa(u.casaId)

  if (req.method === 'GET') {
    const { blobs } = await store.list({ prefix: `${pre}pessoa/` })
    const pessoas = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean)
    const cardapio = await store.get(`${pre}cardapio`, { type: 'json' })
    const ext = await store.list({ prefix: `${pre}externo/` })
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
    // Um perfil que pertence a uma conta de outra casa não pode ser escrito aqui.
    const dono = (await contas().get(`perfil/${id}`, { type: 'text' })) as string | null
    if (dono && dono !== u.id && !(await lerCasa(u.casaId)).membros.includes(dono)) {
      return Response.json({ erro: 'Esse perfil é de outra conta.' }, { status: 403 })
    }
    const chave = `${pre}pessoa/${id}`
    const atual = (await store.get(chave, { type: 'json' })) as { atualizadoEm?: number } | null
    if (!atual || (atual.atualizadoEm ?? 0) <= (corpo.pessoa.atualizadoEm ?? 0)) await store.setJSON(chave, corpo.pessoa)
  }
  if (corpo.cardapio) {
    const atual = (await store.get(`${pre}cardapio`, { type: 'json' })) as { atualizadoEm?: number } | null
    if (!atual || (atual.atualizadoEm ?? 0) <= (corpo.cardapio.atualizadoEm ?? 0)) await store.setJSON(`${pre}cardapio`, corpo.cardapio)
  }
  return Response.json({ ok: true })
}

export const config: Config = { path: '/api/casa', method: ['GET', 'POST'] }
