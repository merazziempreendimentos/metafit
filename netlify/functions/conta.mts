import type { Config, Context } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import {
  CASA_ORIGINAL, contas, criarSessao, emailValido, hashSenha, json, lerCasa, lerUsuario, normEmail, novoToken,
  prefixoCasa, publico, salvarCasa, salvarUsuario, senhaConfere, sha, usuarioDaRequisicao, usuarioPorEmail, type Usuario,
} from '../lib/conta.mts'

/**
 * Contas do MetaFit: /api/conta/<ação>
 *   cadastrar, entrar, sair, eu, convite, entrar-casa, trocar-senha, atalho,
 *   admin-usuarios, admin-senha (só administradores)
 */
const ID = /^[\w-]{8,64}$/
type Corpo = Record<string, string | undefined>

async function perfilLivre(perfilId: string) {
  return !(await contas().get(`perfil/${perfilId}`, { type: 'text' }))
}

/** Nomes das pessoas da casa (para mostrar quem está nela). */
async function resumoCasa(casaId: string) {
  const casa = await lerCasa(casaId)
  const membros = (await Promise.all(casa.membros.map(lerUsuario))).filter(Boolean) as Usuario[]
  return { id: casa.id, convite: casa.convite, membros: membros.map((m) => ({ nome: m.nome, perfilId: m.perfilId })) }
}

/** Leva os dados de uma pessoa de uma casa para outra (ao aceitar um convite). */
async function moverPessoa(perfilId: string, de: string, para: string) {
  if (de === para) return
  const store = getStore({ name: 'casa', consistency: 'strong' })
  const dado = await store.get(`${prefixoCasa(de)}pessoa/${perfilId}`, { type: 'json' })
  if (dado) {
    await store.setJSON(`${prefixoCasa(para)}pessoa/${perfilId}`, dado)
    await store.delete(`${prefixoCasa(de)}pessoa/${perfilId}`)
  }
}

export default async (req: Request, context: Context) => {
  const acao = context.params.acao
  const corpo: Corpo = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as Corpo) : {}

  if (acao === 'cadastrar') {
    const nome = (corpo.nome ?? '').trim().slice(0, 60)
    const email = normEmail(corpo.email ?? '')
    const senha = corpo.senha ?? ''
    if (!nome) return json({ erro: 'Digite seu nome.' }, 400)
    if (!emailValido(email)) return json({ erro: 'E-mail inválido.' }, 400)
    if (senha.length < 6) return json({ erro: 'A senha precisa ter pelo menos 6 caracteres.' }, 400)
    if (await usuarioPorEmail(email)) return json({ erro: 'Já existe uma conta com esse e-mail. Toque em "Entrar".' }, 409)

    const perfilId: string = corpo.perfilId && ID.test(corpo.perfilId) && (await perfilLivre(corpo.perfilId)) ? corpo.perfilId : crypto.randomUUID()
    const codigoAntigo = Netlify.env.get('METAFIT_CODIGO')
    let casaId: string = crypto.randomUUID()
    if (codigoAntigo && corpo.codigoAntigo === codigoAntigo) casaId = CASA_ORIGINAL
    else if (corpo.convite) {
      const c = (await contas().get(`convite/${corpo.convite.trim().toUpperCase()}`, { type: 'text' })) as string | null
      if (!c) return json({ erro: 'Código de convite não encontrado.' }, 404)
      casaId = c
    }
    const { blobs } = await contas().list({ prefix: 'u/' })
    const u: Usuario = {
      id: crypto.randomUUID(), email, nome, perfilId, casaId,
      admin: blobs.length === 0 || undefined, // a primeira conta criada administra o app
      criadoEm: Date.now(), senha: await hashSenha(senha),
    }
    await salvarUsuario(u)
    await contas().set(`perfil/${perfilId}`, u.id)
    const casa = await lerCasa(casaId)
    await salvarCasa({ ...casa, membros: [...new Set([...casa.membros, u.id])] })
    return json({ token: await criarSessao(u.id), usuario: publico(u), casa: await resumoCasa(casaId) })
  }

  if (acao === 'entrar') {
    const u = await usuarioPorEmail(corpo.email ?? '')
    if (!u || !(await senhaConfere(corpo.senha ?? '', u.senha))) return json({ erro: 'E-mail ou senha incorretos.' }, 401)
    return json({ token: await criarSessao(u.id), usuario: publico(u), casa: await resumoCasa(u.casaId) })
  }

  const u = await usuarioDaRequisicao(req)
  if (!u) return json({ erro: 'Sua sessão expirou. Entre de novo.' }, 401)

  if (acao === 'eu') return json({ usuario: publico(u), casa: await resumoCasa(u.casaId) })

  if (acao === 'sair') {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
    await contas().delete(`sessao/${sha(token)}`)
    return json({ ok: true })
  }

  if (acao === 'convite') {
    const casa = await lerCasa(u.casaId)
    if (!casa.convite) {
      const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const bytes = crypto.getRandomValues(new Uint8Array(6))
      casa.convite = [...bytes].map((b) => letras[b % letras.length]).join('')
      await contas().set(`convite/${casa.convite}`, casa.id)
      await salvarCasa(casa)
    }
    return json({ convite: casa.convite, casa: await resumoCasa(casa.id) })
  }

  if (acao === 'entrar-casa') {
    const novaId = (await contas().get(`convite/${(corpo.codigo ?? '').trim().toUpperCase()}`, { type: 'text' })) as string | null
    if (!novaId) return json({ erro: 'Código de convite não encontrado.' }, 404)
    if (novaId !== u.casaId) {
      const velha = await lerCasa(u.casaId)
      await salvarCasa({ ...velha, membros: velha.membros.filter((m) => m !== u.id) })
      const nova = await lerCasa(novaId)
      await salvarCasa({ ...nova, membros: [...new Set([...nova.membros, u.id])] })
      await moverPessoa(u.perfilId, u.casaId, novaId)
      await salvarUsuario({ ...u, casaId: novaId })
    }
    return json({ usuario: publico({ ...u, casaId: novaId }), casa: await resumoCasa(novaId) })
  }

  if (acao === 'vincular-perfil') {
    // "Este perfil sou eu": assume um perfil da casa que ainda não tem dono.
    const perfilId = corpo.perfilId ?? ''
    if (!ID.test(perfilId)) return json({ erro: 'Perfil inválido.' }, 400)
    const dono = (await contas().get(`perfil/${perfilId}`, { type: 'text' })) as string | null
    if (dono && dono !== u.id) return json({ erro: 'Esse perfil já pertence a outra conta.' }, 409)
    const store = getStore({ name: 'casa', consistency: 'strong' })
    if (!(await store.get(`${prefixoCasa(u.casaId)}pessoa/${perfilId}`, { type: 'text' }))) return json({ erro: 'Esse perfil não está na sua casa.' }, 404)
    if ((await contas().get(`perfil/${u.perfilId}`, { type: 'text' })) === u.id) await contas().delete(`perfil/${u.perfilId}`)
    await contas().set(`perfil/${perfilId}`, u.id)
    const novo = { ...u, perfilId }
    await salvarUsuario(novo)
    return json({ usuario: publico(novo), casa: await resumoCasa(u.casaId) })
  }

  if (acao === 'excluir') {
    // Apaga a conta e os dados da pessoa no servidor (pede a senha de novo).
    if (!(await senhaConfere(corpo.senha ?? '', u.senha))) return json({ erro: 'Senha incorreta.' }, 401)
    const casa = await lerCasa(u.casaId)
    await salvarCasa({ ...casa, membros: casa.membros.filter((m) => m !== u.id) })
    const store = getStore({ name: 'casa', consistency: 'strong' })
    await store.delete(`${prefixoCasa(u.casaId)}pessoa/${u.perfilId}`)
    const push = getStore({ name: 'push', consistency: 'strong' })
    for (const b of (await push.list({ prefix: `sub/${u.perfilId}/` })).blobs) await push.delete(b.key)
    if (u.atalho) await contas().delete(`atalho/${u.atalho}`)
    for (const b of (await contas().list({ prefix: 'sessao/' })).blobs) {
      const x = (await contas().get(b.key, { type: 'json' })) as { uid: string } | null
      if (x?.uid === u.id) await contas().delete(b.key)
    }
    await contas().delete(`perfil/${u.perfilId}`)
    await contas().delete(`email/${normEmail(u.email)}`)
    await contas().delete(`u/${u.id}`)
    return json({ ok: true })
  }

  if (acao === 'trocar-senha') {
    if (!(await senhaConfere(corpo.atual ?? '', u.senha))) return json({ erro: 'Senha atual incorreta.' }, 401)
    if ((corpo.nova ?? '').length < 6) return json({ erro: 'A nova senha precisa ter pelo menos 6 caracteres.' }, 400)
    await salvarUsuario({ ...u, senha: await hashSenha(corpo.nova!) })
    return json({ ok: true })
  }

  if (acao === 'atalho') {
    // Chave pessoal para o Atalho do iPhone (Apple Watch). Gerar outra invalida a anterior.
    if (u.atalho) await contas().delete(`atalho/${u.atalho}`)
    const chave = novoToken()
    await contas().setJSON(`atalho/${sha(chave)}`, { uid: u.id })
    await salvarUsuario({ ...u, atalho: sha(chave) })
    return json({ chave })
  }

  if (acao === 'admin-usuarios' || acao === 'admin-senha') {
    if (!u.admin) return json({ erro: 'Só o administrador pode fazer isso.' }, 403)
    if (acao === 'admin-usuarios') {
      const { blobs } = await contas().list({ prefix: 'u/' })
      const todos = (await Promise.all(blobs.map((b) => lerUsuario(b.key.slice(2))))).filter(Boolean) as Usuario[]
      return json({ usuarios: todos.map((x) => ({ nome: x.nome, email: x.email, criadoEm: x.criadoEm, admin: !!x.admin })).sort((a, b) => a.criadoEm - b.criadoEm) })
    }
    const alvo = await usuarioPorEmail(corpo.email ?? '')
    if (!alvo) return json({ erro: 'Conta não encontrada.' }, 404)
    if ((corpo.nova ?? '').length < 6) return json({ erro: 'A nova senha precisa ter pelo menos 6 caracteres.' }, 400)
    await salvarUsuario({ ...alvo, senha: await hashSenha(corpo.nova!) })
    return json({ ok: true })
  }

  return json({ erro: 'Ação desconhecida.' }, 404)
}

export const config: Config = {
  path: '/api/conta/:acao',
  method: ['GET', 'POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 },
}
