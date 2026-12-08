import type { Config } from '@netlify/functions'
import { autorizar, executarIA, type Pedido } from '../lib/gemini.mts'
import { avisarSeMarcado, tarefas } from '../lib/aviso-ia.mts'

/**
 * Pedidos à IA em segundo plano (até 15 min), porque muitas respostas passam do limite
 * de 30 s das funções normais. O resultado fica no Netlify Blobs e o app consulta em
 * /api/ia-status, mesmo depois de fechado e aberto de novo. Se a pessoa saiu do app
 * (/api/ia-avisar), manda uma notificação quando terminar.
 */
export default async (req: Request) => {
  const { id, ...pedido } = (await req.json().catch(() => ({}))) as Pedido & { id: string }
  if (!id || !/^[\w-]{8,64}$/.test(id)) return
  const store = tarefas()
  const a = await autorizar(req, true)
  if ('negado' in a) {
    await store.setJSON(id, { status: 'erro', erro: a.negado.corpo.erro, codigo: a.negado.status })
    return
  }
  const uid = a.usuario.id
  const acao = pedido.acao
  await store.setJSON(id, { status: 'pendente', inicio: Date.now(), uid, acao })
  let fim: { status: string; resultado?: unknown; erro?: string }
  try {
    const r = await executarIA(pedido)
    fim = r.status === 200 ? { status: 'ok', resultado: r.corpo.resultado } : { status: 'erro', erro: r.corpo.erro }
  } catch (e) {
    console.error(e)
    fim = { status: 'erro', erro: 'Falha inesperada ao falar com a IA. Tente de novo.' }
  }
  await store.setJSON(id, { ...fim, uid, acao })
  await avisarSeMarcado(id, uid, acao, fim).catch((e) => console.error('aviso', e))
}

export const config: Config = { path: '/api/ia-longo', method: 'POST', background: true }
