import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { autorizar, executarIA, type Pedido } from '../lib/gemini.mts'

/**
 * Pedidos demorados à IA (cardápio da semana). Roda em segundo plano (até 15 min),
 * porque a resposta passa do limite de 30 s das funções normais. O resultado fica
 * guardado no Netlify Blobs e o app consulta em /api/ia-status.
 */
export default async (req: Request) => {
  if (autorizar(req)) return
  const { id, ...pedido } = (await req.json()) as Pedido & { id: string }
  if (!id || !/^[\w-]{8,64}$/.test(id)) return
  const store = getStore('ia-tarefas')
  await store.setJSON(id, { status: 'pendente', inicio: Date.now() })
  try {
    const r = await executarIA(pedido)
    await store.setJSON(id, r.status === 200 ? { status: 'ok', resultado: r.corpo.resultado } : { status: 'erro', erro: r.corpo.erro })
  } catch (e) {
    console.error(e)
    await store.setJSON(id, { status: 'erro', erro: 'Falha inesperada ao falar com a IA. Tente de novo.' })
  }
}

export const config: Config = { path: '/api/ia-longo', method: 'POST', background: true }
