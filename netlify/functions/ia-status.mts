import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { autorizar } from '../lib/gemini.mts'

/** Consulta o resultado de um pedido feito em /api/ia-longo. */
export default async (req: Request) => {
  const negado = autorizar(req)
  if (negado) return Response.json(negado.corpo, { status: negado.status })
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!/^[\w-]{8,64}$/.test(id)) return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  const store = getStore('ia-tarefas')
  const tarefa = await store.get(id, { type: 'json' })
  if (!tarefa) return Response.json({ status: 'pendente' })
  if (tarefa.status !== 'pendente') await store.delete(id)
  return Response.json(tarefa, { headers: { 'cache-control': 'no-store' } })
}

export const config: Config = { path: '/api/ia-status', method: 'GET' }
