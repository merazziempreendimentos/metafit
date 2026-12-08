import { useState, type ReactNode } from 'react'
import { reduzirFoto } from '../lib/store'
import { ErroIA, useTarefas, type AcaoIA } from '../lib/ia'

/** Botão que abre a câmera/galeria e devolve a foto reduzida. */
export function BotaoFoto({ rotulo, aoEscolher, max = 1024, className = '' }: { rotulo: ReactNode; aoEscolher: (url: string) => void; max?: number; className?: string }) {
  return (
    <label className={`botao-foto ${className}`}>
      {rotulo}
      <input type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) aoEscolher(await reduzirFoto(f, max, 0.8))
      }} />
    </label>
  )
}

/** Estado de um pedido à IA. Com `acao`, também mostra "carregando" para pedidos dessa ação
 * que continuam em segundo plano (depois de trocar de aba ou reabrir o app). */
export function useIA(acao?: AcaoIA, filtro?: (dados: any) => boolean) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const tarefas = useTarefas()
  const emFundo = !!acao && tarefas.some((t) => t.acao === acao && (!filtro || filtro(t.aplicar?.dados)))
  const [carregandoLocal, setCarregando] = useState(false)
  const carregando = carregandoLocal || emFundo
  const [erro, setErro] = useState<string>()
  async function rodar<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setCarregando(true)
    setErro(undefined)
    try {
      return await fn()
    } catch (e) {
      setErro(e instanceof ErroIA ? e.message : 'Algo deu errado. Tente de novo.')
    } finally {
      setCarregando(false)
    }
  }
  return { carregando, erro, rodar }
}

export function Carregando({ texto }: { texto: string }) {
  return <div className="cartao carregando"><span className="spinner" /> {texto}</div>
}

export function Erro({ texto }: { texto?: string }) {
  return texto ? <p className="erro">⚠️ {texto}</p> : null
}

export const miniatura = async (url: string) => {
  const img = new Image()
  img.src = url
  await img.decode()
  const escala = Math.min(1, 320 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * escala)
  c.height = Math.round(img.height * escala)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.6)
}

export const diasEntre = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000)
