import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { autorizar } from '../lib/gemini.mts'
import { chavesVapid, enviarPush, type Assinatura } from '../lib/push.mts'

/** GET: chave pública para o app assinar. POST: salva a assinatura de notificações de uma pessoa. */
export default async (req: Request) => {
  const negado = autorizar(req)
  if (negado) return Response.json(negado.corpo, { status: negado.status })
  if (req.method === 'GET') return Response.json({ publicKey: (await chavesVapid()).publicKey })

  const corpo = (await req.json().catch(() => ({}))) as { pessoaId?: string; subscription?: Assinatura['subscription']; teste?: boolean }
  if (!corpo.pessoaId || !/^[\w-]{8,64}$/.test(corpo.pessoaId) || !corpo.subscription?.endpoint) return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  const store = getStore({ name: 'push', consistency: 'strong' })
  const chave = `sub/${corpo.pessoaId}/${btoa(corpo.subscription.endpoint).replace(/[^\w]/g, '').slice(-40)}`
  const a: Assinatura = { pessoaId: corpo.pessoaId, subscription: corpo.subscription, criadaEm: Date.now() }
  await store.setJSON(chave, a)
  if (corpo.teste) await enviarPush(a, 'MetaFit 💪', 'Notificações ligadas! Vou lembrar de água, refeições, treinos e medidas.')
  return Response.json({ ok: true })
}

export const config: Config = { path: '/api/push', method: ['GET', 'POST'] }
