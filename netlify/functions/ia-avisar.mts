import type { Config } from '@netlify/functions'
import { usuarioDaRequisicao } from '../lib/conta.mts'
import { avisarPronto, tarefas } from '../lib/aviso-ia.mts'

/**
 * O app avisa que a pessoa saiu (ou voltou) com pedidos à IA em andamento.
 * Saiu: marca para notificar quando terminar (ou notifica já, se já terminou).
 * Voltou (cancelar): tira a marca, porque o próprio app mostra o resultado.
 */
export default async (req: Request) => {
  const u = await usuarioDaRequisicao(req)
  if (!u) return Response.json({ erro: 'Sua sessão expirou.' }, { status: 401 })
  const corpo = (await req.json().catch(() => ({}))) as { ids?: unknown; cancelar?: boolean }
  const ids = (Array.isArray(corpo.ids) ? corpo.ids : []).filter((x): x is string => typeof x === 'string' && /^[\w-]{8,64}$/.test(x)).slice(0, 10)
  const store = tarefas()
  for (const id of ids) {
    if (corpo.cancelar) { await store.delete(`avisar/${id}`); continue }
    const t = (await store.get(id, { type: 'json' })) as { status: string; uid?: string; acao?: string; resultado?: unknown; erro?: string } | null
    if (t?.uid && t.uid !== u.id) continue
    if (t && t.status !== 'pendente') {
      await avisarPronto(u.id, t.acao, t, id).catch((e) => console.error('aviso', e))
      continue
    }
    await store.setJSON(`avisar/${id}`, { uid: u.id, em: Date.now() })
    // Se terminou enquanto marcava, avisa agora (a tag da notificação evita aviso duplicado).
    const depois = (await store.get(id, { type: 'json' })) as { status: string; acao?: string } | null
    if (depois && depois.status !== 'pendente') {
      await store.delete(`avisar/${id}`)
      await avisarPronto(u.id, depois.acao, depois, id).catch((e) => console.error('aviso', e))
    }
  }
  return Response.json({ ok: true })
}

export const config: Config = { path: '/api/ia-avisar', method: 'POST' }
