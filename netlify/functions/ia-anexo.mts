import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { usuarioDaRequisicao } from '../lib/conta.mts'

/**
 * Recebe as fotos de um pedido à IA grande demais para a fila em segundo plano
 * (que aceita ~250 KB). Guarda por pouco tempo; /api/ia-longo lê e apaga.
 */
export default async (req: Request) => {
  const u = await usuarioDaRequisicao(req)
  if (!u) return Response.json({ erro: 'Sua sessão expirou. Entre de novo na sua conta.' }, { status: 401 })
  const corpo = (await req.json().catch(() => ({}))) as { imagens?: unknown }
  const imagens = (Array.isArray(corpo.imagens) ? corpo.imagens : []).filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 4)
  if (!imagens.length) return Response.json({ erro: 'Nenhuma foto enviada.' }, { status: 400 })
  const id = crypto.randomUUID()
  await getStore({ name: 'ia-anexos', consistency: 'strong' }).setJSON(id, { uid: u.id, imagens, em: Date.now() })
  return Response.json({ id })
}

export const config: Config = { path: '/api/ia-anexo', method: 'POST' }
