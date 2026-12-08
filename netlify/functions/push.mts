import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { usuarioDaRequisicao } from '../lib/conta.mts'
import { chavesVapid, enviarPush, type Assinatura } from '../lib/push.mts'

/** GET: chave pública para o app assinar. POST: salva a assinatura de notificações da conta. */
export default async (req: Request) => {
  const u = await usuarioDaRequisicao(req)
  if (!u) return Response.json({ erro: 'Sua sessão expirou. Entre de novo na sua conta.' }, { status: 401 })
  if (req.method === 'GET') return Response.json({ publicKey: (await chavesVapid()).publicKey })

  const corpo = (await req.json().catch(() => ({}))) as { subscription?: Assinatura['subscription']; teste?: boolean }
  if (!corpo.subscription?.endpoint) return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  const store = getStore({ name: 'push', consistency: 'strong' })
  const chave = `sub/${u.perfilId}/${btoa(corpo.subscription.endpoint).replace(/[^\w]/g, '').slice(-40)}`
  const a: Assinatura = { pessoaId: u.perfilId, casaId: u.casaId, subscription: corpo.subscription, criadaEm: Date.now() }
  await store.setJSON(chave, a)
  if (corpo.teste) await enviarPush(a, 'MetaFit 💪', 'Notificações ligadas! Vou lembrar de água, refeições, treinos e medidas.')
  return Response.json({ ok: true })
}

export const config: Config = { path: '/api/push', method: ['GET', 'POST'] }
