import type { Config } from '@netlify/functions'
import { autorizar, executarIA, type Pedido } from '../lib/gemini.mts'

/** Pedidos rápidos à IA, só para contas logadas e dentro do limite diário. */
export default async (req: Request) => {
  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }
  const a = await autorizar(req, true)
  if ('negado' in a) return Response.json(a.negado.corpo, { status: a.negado.status })
  const r = await executarIA(pedido)
  return Response.json(r.corpo, { status: r.status })
}

export const config: Config = {
  path: '/api/ia',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}
