import { useEffect, useState } from 'react'
import type { DadosPessoa, Estado, Perfil, RegistroDia } from './types'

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

function salvar(novo: Estado) {
  estado = novo
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado))
  } catch {
    alert('O armazenamento do celular para o MetaFit está cheio. Apague fotos antigas de refeições em Hoje.')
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

export const hojeISO = () => new Date().toLocaleDateString('sv-SE')

export const acoes = {
  salvarPerfil(p: Perfil) {
    const existe = estado.perfis.some((x) => x.id === p.id)
    const perfis = existe ? estado.perfis.map((x) => (x.id === p.id ? p : x)) : [...estado.perfis, p]
    salvar({ ...estado, perfis, ativoId: p.id })
  },
  ativar(id: string | undefined) {
    salvar({ ...estado, ativoId: id })
  },
  setCodigoIA(codigo: string) {
    salvar({ ...estado, codigoIA: codigo.trim() })
  },
  atualizarDados(perfilId: string, mudar: (d: DadosPessoa) => DadosPessoa) {
    const atual = estado.dados?.[perfilId] ?? dadosVazios()
    salvar({ ...estado, dados: { ...estado.dados, [perfilId]: mudar(atual) } })
  },
  atualizarDia(perfilId: string, mudar: (d: RegistroDia) => RegistroDia) {
    const data = hojeISO()
    const lista = estado.registros[perfilId] ?? []
    const atual = lista.find((d) => d.data === data) ?? { data, aguaMl: 0 }
    const novo = mudar(atual)
    const resto = lista.filter((d) => d.data !== data)
    salvar({ ...estado, registros: { ...estado.registros, [perfilId]: [...resto, novo] } })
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
