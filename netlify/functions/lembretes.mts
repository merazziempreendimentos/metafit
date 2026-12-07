import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import type { CardapioCasa, PessoaSync } from '../../src/lib/types'
import { agoraBrasil, lembretesDevidos } from '../lib/lembretes.mts'
import { enviarPush, type Assinatura } from '../lib/push.mts'

/** Roda a cada 15 minutos e manda as notificações devidas para cada pessoa. */
export default async () => {
  const push = getStore({ name: 'push', consistency: 'strong' })
  const casa = getStore({ name: 'casa', consistency: 'strong' })
  const { blobs } = await push.list({ prefix: 'sub/' })
  if (!blobs.length) return
  const cardapio = (await casa.get('cardapio', { type: 'json' })) as CardapioCasa | null
  const { data } = agoraBrasil()
  const pessoas = new Map<string, PessoaSync | null>()

  for (const b of blobs) {
    const a = (await push.get(b.key, { type: 'json' })) as Assinatura | null
    if (!a) continue
    if (!pessoas.has(a.pessoaId)) pessoas.set(a.pessoaId, (await casa.get(`pessoa/${a.pessoaId}`, { type: 'json' })) as PessoaSync | null)
    const p = pessoas.get(a.pessoaId)
    if (!p) continue
    const chaveEnviados = `enviado/${a.pessoaId}/${data}`
    const enviados = ((await push.get(chaveEnviados, { type: 'json' })) as string[] | null) ?? []
    const novos = lembretesDevidos(p, cardapio).filter((l) => !enviados.includes(`${b.key}:${l.chave}`))
    for (const l of novos) {
      const r = await enviarPush(a, l.titulo, l.corpo)
      if (r === 'expirada') { await push.delete(b.key); break }
      enviados.push(`${b.key}:${l.chave}`)
    }
    if (novos.length) await push.setJSON(chaveEnviados, enviados)
  }
}

// A cada 15 minutos (UTC). Os horários dos lembretes são calculados em horário de Brasília.
export const config: Config = { schedule: '*/15 * * * *' }
