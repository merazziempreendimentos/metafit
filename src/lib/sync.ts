import { acoes, aoMudarLocal, dadosDe, estadoAtual } from './store'
import { cabecalhoConta, sessaoExpirou } from './conta'
import type { CardapioCasa, PessoaSync, TreinoFeito } from './types'

/**
 * Sincroniza os perfis e o cardápio da casa entre os celulares do casal, usando o
 * servidor do MetaFit. Fotos não sobem: ficam só no celular de quem tirou.
 */
const enviados: Record<string, number> = {}
let cardapioEnviado = 0
let rodando = false

const cabecalho = cabecalhoConta

function paraEnviar(id: string): PessoaSync | undefined {
  const e = estadoAtual()
  const perfil = e.perfis.find((p) => p.id === id)
  if (!perfil) return
  const d = dadosDe(e, id)
  return {
    id,
    atualizadoEm: e.versoes?.[id] ?? 1,
    perfil: { ...perfil, fotos: perfil.fotos.map((f) => ({ data: f.data })) },
    dados: {
      ...d,
      refeicoes: d.refeicoes.slice(-150).map((r) => ({ ...r, foto: undefined })),
      treinos: d.treinos.slice(-200).map((t) => ({ ...t, foto: undefined })),
      chat: d.chat?.slice(-60).map((m) => ({ ...m, fotos: undefined })),
    },
    registros: (e.registros[id] ?? []).slice(-120),
  }
}

export async function sincronizar() {
  const cab = cabecalho()
  if (!cab || rodando || !navigator.onLine) return
  rodando = true
  try {
    const r = await fetch('/api/casa', { headers: cab, cache: 'no-store' })
    if (r.status === 401) return sessaoExpirou()
    if (!r.ok) return
    const remoto = (await r.json()) as { pessoas: PessoaSync[]; cardapio?: CardapioCasa; externos?: { pessoaId: string; treino: TreinoFeito }[] }
    acoes.aplicarRemoto(remoto.pessoas ?? [], remoto.cardapio ?? undefined)
    // Num aparelho novo, abre direto no perfil da própria conta.
    const eu = estadoAtual().sessao?.usuario.perfilId
    const atual = estadoAtual()
    if (eu && !atual.perfis.some((p) => p.id === atual.ativoId) && atual.perfis.some((p) => p.id === eu)) acoes.ativar(eu)
    // Treinos que chegaram do Apple Watch (Atalho do iPhone).
    for (const x of remoto.externos ?? []) {
      const atual = dadosDe(estadoAtual(), x.pessoaId)
      if (estadoAtual().perfis.some((p) => p.id === x.pessoaId) && !atual.treinos.some((t) => t.id === x.treino.id)) {
        acoes.atualizarDados(x.pessoaId, (d) => ({ ...d, treinos: [...d.treinos, x.treino] }))
      }
    }

    const e = estadoAtual()
    const noServidor = new Map((remoto.pessoas ?? []).map((p) => [p.id, p.atualizadoEm]))
    for (const p of e.perfis) {
      const versao = e.versoes?.[p.id] ?? 1 // perfis criados antes da sincronização
      if (!p.onboardingCompleto) continue
      if (versao > (noServidor.get(p.id) ?? 0) && versao !== enviados[p.id]) {
        const corpo = paraEnviar(p.id)
        if (!corpo) continue
        const ok = await fetch('/api/casa', { method: 'POST', headers: cab, body: JSON.stringify({ pessoa: corpo }) })
        if (ok.ok) enviados[p.id] = versao
      }
    }
    const c = e.cardapioCasa
    if (c && c.atualizadoEm > (remoto.cardapio?.atualizadoEm ?? 0) && c.atualizadoEm !== cardapioEnviado) {
      const ok = await fetch('/api/casa', { method: 'POST', headers: cab, body: JSON.stringify({ cardapio: c }) })
      if (ok.ok) cardapioEnviado = c.atualizadoEm
    }
  } catch {
    /* sem internet: tenta de novo depois */
  } finally {
    rodando = false
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
export function iniciarSincronizacao() {
  sincronizar()
  aoMudarLocal(() => {
    clearTimeout(timer)
    timer = setTimeout(sincronizar, 2500)
  })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar() })
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar() }, 60000)
}
