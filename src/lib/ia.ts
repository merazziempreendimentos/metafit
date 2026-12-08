import { useEffect, useState } from 'react'
import { agendaTreinos, gastoTotal, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica } from './calc'
import { cabecalhoConta, sessaoExpirou } from './conta'
import type { Perfil } from './types'
import { NO_CLAUDE, paraBlob, usarSample } from './claude'
import { INSTRUCOES, LONGOS, SISTEMA } from './prompts'

export type AcaoIA = 'prato' | 'cardapio' | 'cardapioCasa' | 'nota' | 'corpo' | 'coach' | 'trocarRefeicao' | 'receitas' | 'restaurante' | 'relatorio' | 'chat' | 'ajustarCardapio' | 'listaMercado'

export class ErroIA extends Error {}

/** Resumo do perfil que vai junto em todo pedido para a IA personalizar a resposta. */
export function contextoPerfil(p: Perfil) {
  const meta = metaCalorica(p)
  return {
    nome: p.nome.split(' ')[0],
    sexo: p.sexo === 'M' ? 'masculino' : 'feminino',
    idade: idade(p.nascimento),
    alturaCm: p.alturaCm,
    pesoKg: p.pesoKg,
    imc: imc(p),
    gorduraFita: gorduraMarinha(p),
    medidasCm: p.medidas,
    metas: p.metas,
    alimentacao: p.alimentacao,
    treinos: p.treinos,
    agendaTreinosDaSemana: agendaTreinos(p.treinos, p.treinos?.outroEsporte),
    gastoDiarioKcal: gastoTotal(p),
    metaDiaria: { kcal: meta.kcal, ...macros(p, meta.kcal) },
    metaAguaMl: metaAguaMl(p),
  }
}

/* ---------- Pedidos que continuam mesmo com o app fechado ----------
 * Cada pedido à fila fica guardado no aparelho até o resultado chegar. O que fazer com o
 * resultado (salvar o cardápio, a lista, a resposta do coach...) é um "aplicador" com nome,
 * registrado pela tela. Ao reabrir o app, os pedidos pendentes são retomados e aplicados.
 */
export type Aplicar = { nome: string; dados?: unknown }
type Tarefa = { id: string; acao: AcaoIA; criadoEm: number; aplicar?: Aplicar }
type Aplicador = (resultado: any, dados: any) => string | void // eslint-disable-line @typescript-eslint/no-explicit-any
const CHAVE_TAREFAS = 'parfit:tarefas'
const aplicadores: Record<string, Aplicador> = {}
const ouvintesTarefas = new Set<() => void>()
const acompanhando = new Set<string>()

/** Registra o que fazer com o resultado de um pedido (chamado no carregamento das telas). */
export function registrarAplicador<R, D = undefined>(nome: string, fn: (resultado: R, dados: D) => string | void) {
  aplicadores[nome] = fn as Aplicador
}

function lerTarefas(): Tarefa[] {
  try { return JSON.parse(localStorage.getItem(CHAVE_TAREFAS) ?? '[]') as Tarefa[] } catch { return [] }
}
function gravarTarefas(l: Tarefa[]) {
  try { localStorage.setItem(CHAVE_TAREFAS, JSON.stringify(l)) } catch { /* cheio */ }
  ouvintesTarefas.forEach((f) => f())
}
const tirarTarefa = (id: string) => gravarTarefas(lerTarefas().filter((t) => t.id !== id))

/** Pedidos à IA ainda em andamento (sobrevivem a trocar de aba e a fechar o app). */
export function useTarefas(): Tarefa[] {
  const [, set] = useState(0)
  useEffect(() => {
    const f = () => set((n) => n + 1)
    ouvintesTarefas.add(f)
    return () => { ouvintesTarefas.delete(f) }
  }, [])
  return lerTarefas()
}

function aplicarResultado<T>(aplicar: Aplicar | undefined, r: T): T {
  if (!aplicar) return r
  const fn = aplicadores[aplicar.nome]
  const aviso = fn ? fn(r, aplicar.dados) : undefined
  return (aviso && r && typeof r === 'object' ? { ...r, _aviso: aviso } : r) as T
}
/** Mensagem que o aplicador devolveu (ex.: "Cardápio ajustado."). */
export const avisoDe = (r: unknown) => (r as { _aviso?: string } | undefined)?._aviso

/* Avisos de pedidos que terminaram depois de o app ser reaberto. */
const avisos: { id: string; texto: string; erro?: boolean }[] = []
const ouvintesAvisos = new Set<() => void>()
function novoAviso(texto: string, erro?: boolean) {
  avisos.push({ id: crypto.randomUUID(), texto, erro })
  ouvintesAvisos.forEach((f) => f())
}
export function fecharAviso(id: string) {
  const i = avisos.findIndex((a) => a.id === id)
  if (i >= 0) avisos.splice(i, 1)
  ouvintesAvisos.forEach((f) => f())
}
export function useAvisosIA() {
  const [, set] = useState(0)
  useEffect(() => {
    const f = () => set((n) => n + 1)
    ouvintesAvisos.add(f)
    return () => { ouvintesAvisos.delete(f) }
  }, [])
  return [...avisos]
}

const PRONTO: Partial<Record<AcaoIA, string>> = {
  cardapioCasa: '🥗 O cardápio da semana ficou pronto.',
  ajustarCardapio: '🥗 O cardápio foi ajustado.',
  listaMercado: '🛒 A lista de mercado foi atualizada.',
  receitas: '👩‍🍳 As receitas e marmitas ficaram prontas (aba Cardápio).',
  trocarRefeicao: '🔁 A refeição foi trocada no cardápio.',
  nota: '🧾 A nota fiscal foi conferida (aba Mercado).',
  corpo: '📸 A avaliação das fotos ficou pronta (aba Perfil).',
  relatorio: '📊 A análise do mês ficou pronta (aba Relatório).',
  coach: '💪 A mensagem do coach chegou (aba Hoje).',
  chat: '💬 O coach respondeu (aba Coach).',
}

/** Retoma os pedidos que ficaram pendentes (app fechado ou em segundo plano). */
export function retomarTarefas() {
  if (NO_CLAUDE) return
  const cab = cabecalhoConta()
  if (!cab) return
  const lista = lerTarefas()
  const validas = lista.filter((t) => Date.now() - t.criadoEm < 24 * 60 * 60 * 1000)
  if (validas.length !== lista.length) gravarTarefas(validas)
  for (const t of validas) {
    if (acompanhando.has(t.id)) continue
    acompanhar<unknown>(cab, t)
      .then(() => { const m = PRONTO[t.acao]; if (m && t.aplicar) novoAviso(m) })
      .catch((e) => novoAviso(e instanceof ErroIA ? e.message : 'Um pedido à IA não terminou. Tente de novo.', true))
  }
}

/** Avisa o servidor que a pessoa saiu do app (para notificar quando ficar pronto) ou voltou. */
function avisarServidor(cancelar: boolean) {
  const cab = cabecalhoConta()
  const ids = lerTarefas().map((t) => t.id)
  if (!cab || !ids.length) return
  fetch('/api/ia-avisar', { method: 'POST', headers: cab, body: JSON.stringify({ ids, cancelar }), keepalive: true }).catch(() => {})
}

export function iniciarTarefas() {
  if (NO_CLAUDE) return
  retomarTarefas()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') avisarServidor(false)
    else { avisarServidor(true); retomarTarefas() }
  })
  window.addEventListener('pagehide', () => avisarServidor(false))
}

export async function pedirIA<T>(acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string; longo?: boolean; aplicar?: Aplicar } = {}): Promise<T> {
  if (NO_CLAUDE) return aplicarResultado(opcoes.aplicar, await pedirClaude<T>(acao, contexto, opcoes))
  const cab = cabecalhoConta()
  if (!cab) throw new ErroIA('Entre na sua conta para usar a IA.')
  // Tudo vai pela fila em segundo plano (sem o limite de 30 s das funções normais).
  // A fila aceita no máximo ~250 KB por pedido: fotos maiores sobem antes, separadas.
  const grande = JSON.stringify({ contexto, ...opcoes }).length >= 240_000
  if (grande && opcoes.imagens?.length) {
    const anexo = await enviarAnexo(cab, opcoes.imagens)
    return pedirIALongo<T>(cab, acao, contexto, { ...opcoes, imagens: undefined, anexo })
  }
  return pedirIALongo<T>(cab, acao, contexto, opcoes)
}

/** Sobe as fotos de um pedido grande (até ~6 MB) e devolve o id para a fila usar. */
async function enviarAnexo(cab: Record<string, string>, imagens: string[]): Promise<string> {
  let r: Response
  try {
    r = await fetch('/api/ia-anexo', { method: 'POST', headers: cab, body: JSON.stringify({ imagens }) })
  } catch {
    throw new ErroIA('Sem conexão com a internet.')
  }
  if (r.status === 401) { sessaoExpirou(); throw new ErroIA('Sua sessão expirou. Entre de novo na sua conta.') }
  const j = (await r.json().catch(() => ({}))) as { id?: string; erro?: string }
  if (!r.ok || !j.id) throw new ErroIA(j.erro ?? (r.status === 413 ? 'A foto ficou grande demais. Tente uma foto mais próxima, só do cupom.' : `Erro ${r.status} ao enviar a foto.`))
  return j.id
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Pedido demorado: o servidor processa em segundo plano e o app consulta até ficar pronto. */
async function pedirIALongo<T>(cab: Record<string, string>, acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string; aplicar?: Aplicar; anexo?: string }): Promise<T> {
  const id = crypto.randomUUID()
  try {
    const r = await fetch('/api/ia-longo', { method: 'POST', headers: cab, body: JSON.stringify({ id, acao, contexto, imagens: opcoes.imagens, texto: opcoes.texto, anexo: opcoes.anexo }) })
    if (r.status === 401) { sessaoExpirou(); throw new ErroIA('Sua sessão expirou. Entre de novo na sua conta.') }
    if (!r.ok) throw new ErroIA(`Erro ${r.status} ao enviar o pedido.`)
  } catch (e) {
    throw e instanceof ErroIA ? e : new ErroIA('Sem conexão com a internet.')
  }
  const t: Tarefa = { id, acao, criadoEm: Date.now(), aplicar: opcoes.aplicar }
  gravarTarefas([...lerTarefas(), t])
  // Se a pessoa já saiu do app enquanto enviava, pede para avisar.
  if (document.visibilityState === 'hidden') avisarServidor(false)
  return acompanhar<T>(cab, t)
}

/** Consulta o pedido até ficar pronto e aplica o resultado. Continua de onde parou ao voltar ao app. */
async function acompanhar<T>(cab: Record<string, string>, t: Tarefa): Promise<T> {
  acompanhando.add(t.id)
  try {
    await espera(1500)
    for (;;) {
      let j: { status?: string; resultado?: T; erro?: string } | undefined
      try {
        const r = await fetch(`/api/ia-status?id=${t.id}`, { headers: cab, cache: 'no-store' })
        if (r.status === 401) { sessaoExpirou(); tirarTarefa(t.id); throw new ErroIA('Sua sessão expirou. Entre de novo na sua conta.') }
        j = await r.json()
      } catch (e) {
        if (e instanceof ErroIA) throw e
      }
      if (j?.status === 'ok') {
        const res = aplicarResultado(t.aplicar, j.resultado as T)
        tirarTarefa(t.id)
        return res
      }
      if (j && (j.status === 'erro' || j.erro)) { tirarTarefa(t.id); throw new ErroIA(j.erro ?? 'A IA não conseguiu responder.') }
      // O servidor desiste em 15 min; com folga, para de esperar em 20.
      if (Date.now() - t.criadoEm > 20 * 60 * 1000) { tirarTarefa(t.id); throw new ErroIA('A IA demorou demais para responder. Tente de novo em alguns minutos.') }
      await espera(document.visibilityState === 'hidden' ? 5000 : 1500)
    }
  } finally {
    acompanhando.delete(t.id)
  }
}

/** Extrai o JSON da resposta (mesmo se vier com texto em volta). */
function lerJSON(texto: string): unknown {
  const limpo = texto.replace(/^```(json)?|```$/g, '').trim()
  try {
    return JSON.parse(limpo)
  } catch {
    const i = limpo.indexOf('{'), f = limpo.lastIndexOf('}')
    if (i >= 0 && f > i) return JSON.parse(limpo.slice(i, f + 1))
    throw new ErroIA('A IA respondeu num formato inesperado. Tente de novo.')
  }
}

const RAPIDOS: AcaoIA[] = ['chat', 'prato', 'coach', 'restaurante']

/** Dentro do Claude: a IA roda no plano do Claude de quem está usando o app. */
async function pedirClaude<T>(acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string }): Promise<T> {
  const sample = await usarSample()
  if (!sample) throw new ErroIA('A IA do Claude não está disponível aqui. Abra o ParFit pelo app ou site do Claude, com a sua conta.')
  let imagens: Blob[] = []
  if (opcoes.imagens?.length) {
    const lim = await sample.limits().catch(() => ({ images: false }))
    if (!lim.images) throw new ErroIA('Aqui o Claude não aceita fotos. Descreva em texto o que comeu ou treinou.')
    imagens = opcoes.imagens.slice(0, 4).map(paraBlob)
  }
  const pedido = [
    SISTEMA,
    INSTRUCOES[acao],
    `Dados da pessoa e contexto (JSON):\n${JSON.stringify(contexto ?? {})}`,
    opcoes.texto ? `${acao === 'chat' ? 'Mensagem da pessoa agora' : 'Observação da pessoa'}: ${opcoes.texto.slice(0, 2000)}` : '',
    imagens.length ? `A pessoa mandou ${imagens.length} foto(s) junto.` : '',
    'Responda SOMENTE com o JSON, começando em { e terminando em }.',
  ].filter(Boolean).join('\n\n')
  try {
    const r = await sample(pedido, {
      images: imagens.length ? imagens : undefined,
      modelTier: RAPIDOS.includes(acao) ? 'quick' : LONGOS.includes(acao) ? 'complex' : 'default',
      cache: false,
    })
    if (r.truncated) throw new ErroIA('A resposta da IA ficou grande demais e veio cortada. Tente de novo.')
    return lerJSON(r.text) as T
  } catch (e) {
    if (e instanceof ErroIA) throw e
    const code = (e as { code?: string })?.code
    if (code === 'rate_limited') throw new ErroIA('Você atingiu o limite de uso do Claude por agora. Espere um pouco e tente de novo.')
    if (code === 'not_granted') throw new ErroIA('Libere o uso do Claude neste app (toque em Permitir quando o Claude pedir).')
    throw new ErroIA((e as { message?: string })?.message || 'O Claude não respondeu agora. Tente de novo.')
  }
}
