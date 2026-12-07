import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'

/**
 * Recebe treinos enviados por um Atalho do iPhone (Apple Watch → Saúde → Atalho → MetaFit).
 * Corpo JSON: { "pessoa": "Julia", "esporte": "Funcional", "minutos": 50, "kcal": 420 }
 * O código da casa vai no cabeçalho x-metafit-codigo ou em ?codigo= na URL.
 */
export default async (req: Request) => {
  const codigo = Netlify.env.get('METAFIT_CODIGO')
  const enviado = req.headers.get('x-metafit-codigo') ?? new URL(req.url).searchParams.get('codigo')
  if (!codigo || enviado !== codigo) return Response.json({ erro: 'Código inválido.' }, { status: 401 })
  const corpo = (await req.json().catch(() => ({}))) as { pessoa?: string; esporte?: string; minutos?: unknown; kcal?: unknown; data?: string }
  const num = (v: unknown) => Math.round(Number(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, '')) || 0)
  const minutos = num(corpo.minutos)
  if (!corpo.pessoa || !minutos) return Response.json({ erro: 'Envie pessoa e minutos.' }, { status: 400 })

  const casa = getStore({ name: 'casa', consistency: 'strong' })
  const { blobs } = await casa.list({ prefix: 'pessoa/' })
  const alvo = corpo.pessoa.trim().toLowerCase()
  let pessoaId: string | undefined
  for (const b of blobs) {
    const p = (await casa.get(b.key, { type: 'json' })) as { id: string; perfil: { nome: string } } | null
    if (p && p.perfil.nome.trim().toLowerCase().split(' ')[0] === alvo.split(' ')[0]) pessoaId = p.id
  }
  if (!pessoaId) return Response.json({ erro: `Pessoa "${corpo.pessoa}" não encontrada na casa.` }, { status: 404 })

  const data = /^\d{4}-\d{2}-\d{2}$/.test(corpo.data ?? '') ? corpo.data! : new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)
  const id = crypto.randomUUID()
  const treino = { id, data, modalidade: (corpo.esporte || 'Treino Apple Watch').slice(0, 40), minutos, intensidade: 'moderada', kcal: num(corpo.kcal), obs: 'Apple Watch' }
  await casa.setJSON(`externo/${pessoaId}/${id}`, { pessoaId, treino, criadoEm: Date.now() })
  return Response.json({ ok: true, mensagem: `Treino registrado: ${treino.modalidade}, ${minutos} min, ${treino.kcal} kcal.` })
}

export const config: Config = { path: '/api/treino-externo', method: 'POST' }
