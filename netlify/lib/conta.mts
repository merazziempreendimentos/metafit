import { getStore } from '@netlify/blobs'
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'

/**
 * Contas do MetaFit: e-mail + senha (scrypt), sessões por token aleatório.
 * Tudo no Netlify Blobs, loja "contas":
 *   u/<id>            → Usuario
 *   email/<email>     → id do usuário
 *   sessao/<sha256>   → { uid, criadoEm }   (o token em si nunca é guardado)
 *   atalho/<sha256>   → { uid }             (chave pessoal do Atalho do Apple Watch)
 *   casa/<casaId>     → { id, membros: string[], convite?: string }
 *   convite/<codigo>  → casaId
 * A casa "original" é a do Wesley e da Julia, cujos dados já estavam no servidor
 * antes das contas existirem (chaves sem prefixo na loja "casa").
 */
const scrypt = promisify(scryptCb) as (s: string, salt: Buffer, n: number) => Promise<Buffer>

export type Usuario = {
  id: string
  email: string
  nome: string
  perfilId: string
  casaId: string
  admin?: boolean
  /** hash da chave do Atalho do iPhone */
  atalho?: string
  criadoEm: number
  senha: { salt: string; hash: string }
}
export type UsuarioPublico = Omit<Usuario, 'senha'>
export type Casa = { id: string; membros: string[]; convite?: string }

export const CASA_ORIGINAL = 'original'
const DIAS_SESSAO = 180

export const contas = () => getStore({ name: 'contas', consistency: 'strong' })
export const sha = (t: string) => createHash('sha256').update(t).digest('hex')
export const novoToken = () => randomBytes(32).toString('base64url')
export const publico = ({ senha: _s, ...u }: Usuario): UsuarioPublico => u
export const normEmail = (e: string) => e.trim().toLowerCase()
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120

/** Prefixo das chaves da casa na loja "casa" (a original usa as chaves antigas, sem prefixo). */
export const prefixoCasa = (casaId: string) => (casaId === CASA_ORIGINAL ? '' : `c/${casaId}/`)

export async function hashSenha(senha: string, salt = randomBytes(16)) {
  const h = await scrypt(senha, salt, 64)
  return { salt: salt.toString('hex'), hash: h.toString('hex') }
}

export async function senhaConfere(senha: string, s: Usuario['senha']) {
  const h = await scrypt(senha, Buffer.from(s.salt, 'hex'), 64)
  return timingSafeEqual(h, Buffer.from(s.hash, 'hex'))
}

export async function lerUsuario(id: string) {
  return (await contas().get(`u/${id}`, { type: 'json' })) as Usuario | null
}
export async function usuarioPorEmail(email: string) {
  const id = (await contas().get(`email/${normEmail(email)}`, { type: 'text' })) as string | null
  return id ? lerUsuario(id) : null
}
export async function salvarUsuario(u: Usuario) {
  await contas().setJSON(`u/${u.id}`, u)
  await contas().set(`email/${normEmail(u.email)}`, u.id)
}

export async function criarSessao(uid: string) {
  const token = novoToken()
  await contas().setJSON(`sessao/${sha(token)}`, { uid, criadoEm: Date.now() })
  return token
}

/** Usuário dono do token "Authorization: Bearer ..." (ou null). */
export async function usuarioDaRequisicao(req: Request): Promise<Usuario | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (token.length < 20) return null
  const s = (await contas().get(`sessao/${sha(token)}`, { type: 'json' })) as { uid: string; criadoEm: number } | null
  if (!s || Date.now() - s.criadoEm > DIAS_SESSAO * 864e5) return null
  return lerUsuario(s.uid)
}

export async function lerCasa(id: string): Promise<Casa> {
  return ((await contas().get(`casa/${id}`, { type: 'json' })) as Casa | null) ?? { id, membros: [] }
}
export const salvarCasa = (c: Casa) => contas().setJSON(`casa/${c.id}`, c)

/** Ids das pessoas (perfis) que a conta pode ver e editar: os perfis da casa dela. */
export async function perfisDaCasa(casaId: string): Promise<string[]> {
  const store = getStore({ name: 'casa', consistency: 'strong' })
  const { blobs } = await store.list({ prefix: `${prefixoCasa(casaId)}pessoa/` })
  return blobs.map((b) => b.key.split('/').pop()!)
}

const LIMITE_PADRAO = 30
/** Conta um uso de IA no dia (horário de Brasília). Devolve false se passou do limite. */
export async function gastarUsoIA(u: Usuario): Promise<{ ok: boolean; limite: number; usados: number }> {
  const limite = u.admin ? 200 : Number(Netlify.env.get('METAFIT_LIMITE_IA')) || LIMITE_PADRAO
  const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)
  const store = getStore({ name: 'uso-ia', consistency: 'strong' })
  const chave = `${dia}/${u.id}`
  const usados = Number(await store.get(chave, { type: 'text' })) || 0
  if (usados >= limite) return { ok: false, limite, usados }
  await store.set(chave, String(usados + 1))
  return { ok: true, limite, usados: usados + 1 }
}

export const json = (corpo: unknown, status = 200) =>
  Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } })
