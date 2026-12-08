import { acoes, estadoAtual } from './store'
import type { CasaResumo, Sessao, UsuarioApp } from './types'

/** Cabeçalhos com a conta logada (para /api/...). */
export function cabecalhoConta(): Record<string, string> | undefined {
  const t = estadoAtual().sessao?.token
  return t ? { 'content-type': 'application/json', authorization: `Bearer ${t}` } : undefined
}

export class ErroConta extends Error {}

/** Chama /api/conta/<acao>. Se a sessão expirou, desloga. */
export async function api<T>(acao: string, corpo?: Record<string, unknown>): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/conta/${acao}`, {
      method: corpo ? 'POST' : 'GET',
      headers: cabecalhoConta() ?? { 'content-type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined,
      cache: 'no-store',
    })
  } catch {
    throw new ErroConta('Sem conexão com a internet.')
  }
  const j = await r.json().catch(() => ({}))
  if (r.status === 401 && estadoAtual().sessao && !['entrar', 'cadastrar', 'trocar-senha'].includes(acao)) sessaoExpirou()
  if (r.status === 429) throw new ErroConta('Muitas tentativas. Espere um minuto.')
  if (!r.ok) throw new ErroConta(j.erro ?? `Erro ${r.status}`)
  return j as T
}

type RespostaLogin = { token: string; usuario: UsuarioApp; casa: CasaResumo }

export async function entrar(email: string, senha: string) {
  const r = await api<RespostaLogin>('entrar', { email, senha })
  acoes.setSessao(r)
}

export async function cadastrar(dados: { nome: string; email: string; senha: string; perfilId?: string; convite?: string }) {
  const e = estadoAtual()
  const r = await api<RespostaLogin>('cadastrar', { ...dados, codigoAntigo: e.codigoIA })
  acoes.setSessao(r)
}

/** Atualiza os dados da conta e da casa (nomes, convite). */
export async function atualizarConta() {
  const s = estadoAtual().sessao
  if (!s) return
  const r = await api<{ usuario: UsuarioApp; casa: CasaResumo }>('eu')
  acoes.setSessao({ ...s, ...r })
}

export async function sair() {
  await api('sair', {}).catch(() => undefined)
  acoes.limparTudo()
}

export function sessaoExpirou() {
  const s = estadoAtual().sessao
  if (s) acoes.setSessao(undefined)
}

export async function gerarConvite() {
  const r = await api<{ convite: string; casa: CasaResumo }>('convite', {})
  const s = estadoAtual().sessao as Sessao
  acoes.setSessao({ ...s, casa: r.casa })
  return r.convite
}

export async function entrarNaCasa(codigo: string) {
  const r = await api<{ usuario: UsuarioApp; casa: CasaResumo }>('entrar-casa', { codigo })
  const s = estadoAtual().sessao as Sessao
  acoes.setSessao({ ...s, ...r })
}

export async function vincularPerfil(perfilId: string) {
  const r = await api<{ usuario: UsuarioApp; casa: CasaResumo }>('vincular-perfil', { perfilId })
  const s = estadoAtual().sessao as Sessao
  acoes.setSessao({ ...s, ...r })
  acoes.ativar(perfilId)
}

export const trocarSenha = (atual: string, nova: string) => api('trocar-senha', { atual, nova })
export const chaveAtalho = () => api<{ chave: string }>('atalho', {}).then((r) => r.chave)
export const adminUsuarios = () => api<{ usuarios: { nome: string; email: string; criadoEm: number; admin: boolean }[] }>('admin-usuarios').then((r) => r.usuarios)
export const adminSenha = (email: string, nova: string) => api('admin-senha', { email, nova })

export async function excluirConta(senha: string) {
  await api('excluir', { senha })
  acoes.limparTudo()
}
