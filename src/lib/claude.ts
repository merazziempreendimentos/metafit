/**
 * Versão do MetaFit que roda DENTRO do Claude (artefato): a IA usa o plano do Claude
 * de quem abre o app e os dados ficam guardados no banco do próprio artefato.
 */
export const NO_CLAUDE = import.meta.env.VITE_CLAUDE === '1'

type Sample = ((input: string, opts?: Record<string, unknown>) => Promise<{ text: string; truncated?: boolean }>) & {
  json: (input: string, opts?: Record<string, unknown>) => Promise<unknown>
  limits: () => Promise<{ images?: boolean | number }>
}
type User = { id: () => Promise<string> }
type ClaudeRuntime = { use: (nome: string) => Promise<unknown> }

const rt = () => (window as unknown as { claude?: ClaudeRuntime }).claude

let sampleP: Promise<Sample | null> | undefined
export function usarSample(): Promise<Sample | null> {
  sampleP ??= rt()?.use('sample').then((s) => (s as Sample) ?? null).catch(() => null) ?? Promise.resolve(null)
  return sampleP
}

/** Converte "data:image/jpeg;base64,..." em Blob para mandar ao Claude. */
export function paraBlob(url: string): Blob {
  const [cab, dados] = url.split(',', 2)
  const mime = cab.slice(5, cab.indexOf(';'))
  const bin = atob(dados)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/* ---------- Guardar os dados no banco do artefato ---------- */

type Ref = { get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>; set: (v: Record<string, unknown>) => Promise<void> }
type Colecao = { doc: (id: string) => Ref }

let colecaoP: Promise<Colecao | null> | undefined
/** Coleção privada da pessoa (data/users/<id>): nem o dono do artefato lê. */
export function colecaoPessoal(): Promise<Colecao | null> {
  colecaoP ??= (async () => {
    const r = rt()
    if (!r) return null
    const [db, user] = (await Promise.all([r.use('db'), r.use('user')])) as [{ collection: (p: string) => Colecao } | null, User | null]
    if (!db || !user) return null
    const id = await user.id()
    if (!id) return null
    return db.collection(`data/users/${id}`)
  })().catch(() => null)
  return colecaoP
}

const LIMITE = 240_000
/** Corta listas antigas até o documento caber no limite do banco (256 KB). */
export function caber<T extends Record<string, unknown>>(doc: T, listas: string[]): T {
  let d = doc
  for (let i = 0; i < 12 && JSON.stringify(d).length > LIMITE; i++) {
    d = { ...d }
    for (const k of listas) {
      const l = d[k] as unknown[] | undefined
      if (Array.isArray(l) && l.length > 10) (d as Record<string, unknown>)[k] = l.slice(Math.floor(l.length / 4))
    }
  }
  return d
}
