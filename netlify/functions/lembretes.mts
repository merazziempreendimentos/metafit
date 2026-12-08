import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import type { CardapioCasa, PessoaSync } from '../../src/lib/types'
import { agoraBrasil, lembretesDevidos } from '../lib/lembretes.mts'
import { enviarPush, type Assinatura } from '../lib/push.mts'
import { CASA_ORIGINAL, prefixoCasa } from '../lib/conta.mts'

/** Roda a cada 15 minutos e manda as notificações devidas para cada pessoa. */
export default async () => {
  const push = getStore({ name: 'push', consistency: 'strong' })
  const casa = getStore({ name: 'casa', consistency: 'strong' })
  const { blobs } = await push.list({ prefix: 'sub/' })
  if (!blobs.length) return
  const { data } = agoraBrasil()
  const pessoas = new Map<string, PessoaSync | null>()
  const cardapios = new Map<string, CardapioCasa | null>()

  for (const b of blobs) {
    const a = (await push.get(b.key, { type: 'json' })) as Assinatura | null
    if (!a) continue
    const pre = prefixoCasa(a.casaId ?? CASA_ORIGINAL)
    if (!pessoas.has(pre + a.pessoaId)) pessoas.set(pre + a.pessoaId, (await casa.get(`${pre}pessoa/${a.pessoaId}`, { type: 'json' })) as PessoaSync | null)
    if (!cardapios.has(pre)) cardapios.set(pre, (await casa.get(`${pre}cardapio`, { type: 'json' })) as CardapioCasa | null)
    const p = pessoas.get(pre + a.pessoaId)
    const cardapio = cardapios.get(pre) ?? null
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
