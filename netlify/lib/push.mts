import { getStore } from '@netlify/blobs'
import * as wp from 'web-push'

// web-push é CommonJS: no Node ESM o objeto vem em .default.
const webpush = ((wp as unknown as { default?: typeof wp }).default ?? wp) as typeof wp

/** Chaves VAPID das notificações: geradas no próprio servidor na primeira vez e guardadas no Blobs. */
export async function chavesVapid(): Promise<{ publicKey: string; privateKey: string }> {
  const store = getStore({ name: 'push', consistency: 'strong' })
  const salvas = (await store.get('vapid', { type: 'json' })) as { publicKey: string; privateKey: string } | null
  if (salvas) return salvas
  const novas = webpush.generateVAPIDKeys()
  await store.setJSON('vapid', novas)
  return novas
}

export type Assinatura = { pessoaId: string; casaId?: string; subscription: wp.PushSubscription; criadaEm: number }

export async function enviarPush(a: Assinatura, titulo: string, corpo: string, url = '/', tag?: string): Promise<'ok' | 'expirada' | 'erro'> {
  const { publicKey, privateKey } = await chavesVapid()
  try {
    await webpush.sendNotification(a.subscription, JSON.stringify({ titulo, corpo, url, tag }), {
      vapidDetails: { subject: 'https://parfitapp.netlify.app', publicKey, privateKey },
      TTL: 60 * 60,
    })
    return 'ok'
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    console.error('push', status, (e as Error).message)
    return status === 404 || status === 410 ? 'expirada' : 'erro'
  }
}
