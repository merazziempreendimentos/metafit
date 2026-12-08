import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { usuarioDaRequisicao } from '../lib/conta.mts'

/** Consulta o resultado de um pedido feito em /api/ia-longo (só quem pediu vê). */
export default async (req: Request) => {
  const u = await usuarioDaRequisicao(req)
  if (!u) return Response.json({ erro: 'Sua sessão expirou. Entre de novo na sua conta.' }, { status: 401 })
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!/^[\w-]{8,64}$/.test(id)) return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  const store = getStore('ia-tarefas')
  const tarefa = (await store.get(id, { type: 'json' })) as { status: string; uid?: string } | null
  if (!tarefa) return Response.json({ status: 'pendente' })
  if (tarefa.uid && tarefa.uid !== u.id) return Response.json({ erro: 'Pedido de outra conta.' }, { status: 403 })
  if (tarefa.status !== 'pendente') await store.delete(id)
  const { uid: _uid, ...resto } = tarefa
  return Response.json(resto, { headers: { 'cache-control': 'no-store' } })
}

export const config: Config = { path: '/api/ia-status', method: 'GET' }
