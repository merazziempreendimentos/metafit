import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { autorizar, executarIA, type Pedido } from '../lib/gemini.mts'

/**
 * Pedidos à IA em segundo plano (até 15 min), porque muitas respostas passam do limite
 * de 30 s das funções normais. O resultado fica no Netlify Blobs e o app consulta em
 * /api/ia-status. Erros de conta e de limite diário também ficam lá.
 */
export default async (req: Request) => {
  const { id, ...pedido } = (await req.json().catch(() => ({}))) as Pedido & { id: string }
  if (!id || !/^[\w-]{8,64}$/.test(id)) return
  const store = getStore('ia-tarefas')
  const a = await autorizar(req, true)
  if ('negado' in a) {
    await store.setJSON(id, { status: 'erro', erro: a.negado.corpo.erro, codigo: a.negado.status })
    return
  }
  const uid = a.usuario.id
  await store.setJSON(id, { status: 'pendente', inicio: Date.now(), uid })
  try {
    const r = await executarIA(pedido)
    await store.setJSON(id, r.status === 200 ? { status: 'ok', resultado: r.corpo.resultado, uid } : { status: 'erro', erro: r.corpo.erro, uid })
  } catch (e) {
    console.error(e)
    await store.setJSON(id, { status: 'erro', erro: 'Falha inesperada ao falar com a IA. Tente de novo.', uid })
  }
}

export const config: Config = { path: '/api/ia-longo', method: 'POST', background: true }
