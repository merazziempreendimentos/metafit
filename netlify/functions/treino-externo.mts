import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { contas, lerUsuario, prefixoCasa, sha } from '../lib/conta.mts'

/**
 * Recebe treinos enviados por um Atalho do iPhone (Apple Watch → Saúde → Atalho → MetaFit).
 * Corpo JSON: { "esporte": "Funcional", "minutos": 50, "kcal": 420 }
 * A chave pessoal do Atalho (gerada em Treinos, no app) vai em ?chave= na URL.
 */
export default async (req: Request) => {
  const chave = new URL(req.url).searchParams.get('chave') ?? ''
  const reg = chave.length >= 20 ? ((await contas().get(`atalho/${sha(chave)}`, { type: 'json' })) as { uid: string } | null) : null
  const u = reg ? await lerUsuario(reg.uid) : null
  if (!u) return Response.json({ erro: 'Chave do Atalho inválida. Gere outra no app, em Treinos.' }, { status: 401 })
  const corpo = (await req.json().catch(() => ({}))) as { esporte?: string; minutos?: unknown; kcal?: unknown; data?: string }
  const num = (v: unknown) => Math.round(Number(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, '')) || 0)
  const minutos = num(corpo.minutos)
  if (!minutos) return Response.json({ erro: 'Envie os minutos do treino.' }, { status: 400 })

  const data = /^\d{4}-\d{2}-\d{2}$/.test(corpo.data ?? '') ? corpo.data! : new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)
  const id = crypto.randomUUID()
  const treino = { id, data, modalidade: (corpo.esporte || 'Treino Apple Watch').slice(0, 40), minutos, intensidade: 'moderada', kcal: num(corpo.kcal), obs: 'Apple Watch' }
  const casa = getStore({ name: 'casa', consistency: 'strong' })
  await casa.setJSON(`${prefixoCasa(u.casaId)}externo/${u.perfilId}/${id}`, { pessoaId: u.perfilId, treino, criadoEm: Date.now() })
  return Response.json({ ok: true, mensagem: `Treino registrado: ${treino.modalidade}, ${minutos} min, ${treino.kcal} kcal.` })
}

export const config: Config = { path: '/api/treino-externo', method: 'POST' }
