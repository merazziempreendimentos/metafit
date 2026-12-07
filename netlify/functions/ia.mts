import type { Config } from '@netlify/functions'
import { autorizar, executarIA, type Pedido } from '../lib/gemini.mts'

/** Pedidos rápidos à IA (foto do prato, nota fiscal, fotos do corpo, coach). */
export default async (req: Request) => {
  const negado = autorizar(req)
  if (negado) return Response.json(negado.corpo, { status: negado.status })
  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }
  const r = await executarIA(pedido)
  return Response.json(r.corpo, { status: r.status })
}

export const config: Config = {
  path: '/api/ia',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}
