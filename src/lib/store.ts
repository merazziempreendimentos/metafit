import { useEffect, useState } from 'react'
import type { CardapioCasa, DadosPessoa, Estado, Perfil, PessoaSync, RegistroDia, Sessao } from './types'

const CHAVE = 'metafit:v1'

function carregar(): Estado {
  try {
    const raw = localStorage.getItem(CHAVE)
    if (raw) return JSON.parse(raw) as Estado
  } catch {
    /* ignora */
  }
  return { perfis: [], registros: {} }
}

let estado: Estado = carregar()

export const dadosVazios = (): DadosPessoa => ({ refeicoes: [], treinos: [], compras: [], avaliacoes: [] })
const ouvintes = new Set<() => void>()
const ouvintesMudancaLocal = new Set<() => void>()
export const aoMudarLocal = (f: () => void) => ouvintesMudancaLocal.add(f)
/** Avisa a cada alteração do estado (usado para guardar na nuvem do Claude). */
export const aoSalvar = (f: () => void) => ouvintes.add(f)

/** Marca que a pessoa mudou neste aparelho (para enviar à casa). */
function tocar(e: Estado, id: string): Estado {
  setTimeout(() => ouvintesMudancaLocal.forEach((f) => f()), 0)
  return { ...e, versoes: { ...e.versoes, [id]: Date.now() } }
}

function salvar(novo: Estado, manterData = false) {
  estado = manterData ? novo : { ...novo, salvoEm: Date.now() }
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado))
  } catch {
    alert('O armazenamento do celular para o ParFit está cheio. Apague fotos antigas de refeições em Hoje.')
  }
  ouvintes.forEach((f) => f())
}

export function useEstado(): Estado {
  const [, set] = useState(0)
  useEffect(() => {
    const f = () => set((n) => n + 1)
    ouvintes.add(f)
    return () => {
      ouvintes.delete(f)
    }
  }, [])
  return estado
}

/** Estado atual, fora de componentes (para aplicar resultados da IA). */
export const lerEstado = () => estado

export const hojeISO = () => new Date().toLocaleDateString('sv-SE')

export const acoes = {
  salvarPerfil(p: Perfil) {
    const existe = estado.perfis.some((x) => x.id === p.id)
    const perfis = existe ? estado.perfis.map((x) => (x.id === p.id ? p : x)) : [...estado.perfis, p]
    salvar(tocar({ ...estado, perfis, ativoId: p.id }, p.id))
  },
  /** Muda só o ajuste da meta diária de uma pessoa (sem trocar a pessoa ativa). */
  ajustarMeta(id: string, ajusteKcal: number) {
    const perfis = estado.perfis.map((x) => (x.id === id ? { ...x, ajusteKcal: ajusteKcal || undefined } : x))
    salvar(tocar({ ...estado, perfis }, id))
  },
  /** Substitui o estado pelo que veio da nuvem (sem marcar como mudança nova). */
  carregarNuvem(e: Estado) {
    salvar(e, true)
  },
  ativar(id: string | undefined) {
    salvar({ ...estado, ativoId: id })
  },
  /** Guarda (ou tira) a conta logada. Ao entrar, mostra o perfil da própria pessoa. */
  setSessao(s: Sessao | undefined) {
    const ativoId = s && estado.perfis.some((p) => p.id === s.usuario.perfilId) ? s.usuario.perfilId : estado.ativoId
    const novaConta = s && s.usuario.id !== estado.sessao?.usuario.id
    salvar({ ...estado, sessao: s, ativoId, sincronizadoEm: novaConta ? undefined : estado.sincronizadoEm })
    if (s) setTimeout(() => ouvintesMudancaLocal.forEach((f) => f()), 0)
  },
  /** Sai da conta e apaga os dados deste aparelho (eles continuam no servidor). */
  limparTudo() {
    localStorage.removeItem(CHAVE)
    estado = { perfis: [], registros: {} }
    ouvintes.forEach((f) => f())
  },
  setCodigoIA(codigo: string) {
    setTimeout(() => ouvintesMudancaLocal.forEach((f) => f()), 0)
    salvar({ ...estado, codigoIA: codigo.trim() })
  },
  atualizarDados(perfilId: string, mudar: (d: DadosPessoa) => DadosPessoa) {
    const atual = estado.dados?.[perfilId] ?? dadosVazios()
    salvar(tocar({ ...estado, dados: { ...estado.dados, [perfilId]: mudar(atual) } }, perfilId))
  },
  atualizarDia(perfilId: string, mudar: (d: RegistroDia) => RegistroDia) {
    const data = hojeISO()
    const lista = estado.registros[perfilId] ?? []
    const atual = lista.find((d) => d.data === data) ?? { data, aguaMl: 0 }
    const novo = mudar(atual)
    const resto = lista.filter((d) => d.data !== data)
    salvar(tocar({ ...estado, registros: { ...estado.registros, [perfilId]: [...resto, novo] } }, perfilId))
  },
  salvarCardapioCasa(c: CardapioCasa) {
    setTimeout(() => ouvintesMudancaLocal.forEach((f) => f()), 0)
    salvar({ ...estado, cardapioCasa: { ...c, atualizadoEm: Date.now() } })
  },
  /** Aplica o que veio da casa (outro celular) sem marcar como mudança local. */
  aplicarRemoto(pessoas: PessoaSync[], cardapio: CardapioCasa | undefined) {
    let e = estado
    for (const r of pessoas) {
      const local = e.perfis.find((p) => p.id === r.id)
      if (local && (e.versoes?.[r.id] ?? 0) >= r.atualizadoEm) continue
      const fotosLocais = local?.fotos ?? []
      const perfil = { ...r.perfil, fotos: fotosLocais.length ? fotosLocais : r.perfil.fotos }
      const dLocal = e.dados?.[r.id]
      const fotoRef = new Map(dLocal?.refeicoes.map((x) => [x.id, x.foto]) ?? [])
      const fotoTr = new Map(dLocal?.treinos.map((x) => [x.id, x.foto]) ?? [])
      const dados = {
        ...r.dados,
        refeicoes: r.dados.refeicoes.map((x) => ({ ...x, foto: x.foto ?? fotoRef.get(x.id) })),
        treinos: r.dados.treinos.map((x) => ({ ...x, foto: x.foto ?? fotoTr.get(x.id) })),
        chat: r.dados.chat?.map((m) => ({ ...m, fotos: m.fotos ?? dLocal?.chat?.find((y) => y.id === m.id)?.fotos })),
      }
      e = {
        ...e,
        perfis: local ? e.perfis.map((p) => (p.id === r.id ? perfil : p)) : [...e.perfis, perfil],
        dados: { ...e.dados, [r.id]: dados },
        registros: { ...e.registros, [r.id]: r.registros },
        versoes: { ...e.versoes, [r.id]: r.atualizadoEm },
      }
    }
    if (cardapio && cardapio.atualizadoEm > (e.cardapioCasa?.atualizadoEm ?? 0)) e = { ...e, cardapioCasa: cardapio }
    salvar({ ...e, sincronizadoEm: Date.now() })
  },
}

export function dadosDe(e: Estado, perfilId: string): DadosPessoa {
  return e.dados?.[perfilId] ?? dadosVazios()
}

export const agoraHora = () => new Date().toTimeString().slice(0, 5)

export function diaDe(e: Estado, perfilId: string, data = hojeISO()): RegistroDia {
  return e.registros[perfilId]?.find((d) => d.data === data) ?? { data, aguaMl: 0 }
}

/** Reduz a foto para caber no armazenamento local (até 720px, JPEG). */
export async function reduzirFoto(arquivo: File, max = 720, qualidade = 0.75): Promise<string> {
  const img = await createImageBitmap(arquivo)
  const escala = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * escala)
  c.height = Math.round(img.height * escala)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL("image/jpeg", qualidade)
}

export const estadoAtual = () => estado
