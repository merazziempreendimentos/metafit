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

export async function pedirIA<T>(acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string; longo?: boolean } = {}): Promise<T> {
  if (NO_CLAUDE) return pedirClaude<T>(acao, contexto, opcoes)
  const cab = cabecalhoConta()
  if (!cab) throw new ErroIA('Entre na sua conta para usar a IA.')
  // Tudo vai pela fila (sem o limite de 30 s das funções normais), desde que o
  // pedido caiba no limite de ~250 KB dela. Só pedidos maiores usam /api/ia direto.
  const cabeNaFila = JSON.stringify({ contexto, ...opcoes }).length < 240_000
  if (opcoes.longo || cabeNaFila) return pedirIALongo<T>(cab, acao, contexto, opcoes)
  let resp: Response
  try {
    resp = await fetch('/api/ia', {
      method: 'POST',
      headers: cab,
      body: JSON.stringify({ acao, contexto, ...opcoes }),
    })
  } catch {
    throw new ErroIA('Sem conexão com a internet.')
  }
  // A IA demorou mais de 30 s: tenta de novo pela fila, se o pedido couber (limite ~250 KB).
  const json = await resp.json().catch(() => ({}))
  if (resp.status === 504 || (resp.status === 502 && !json.erro)) {
    throw new ErroIA('A IA demorou demais para responder. Tente de novo, de preferência com uma foto só.')
  }
  if (resp.status === 401) sessaoExpirou()
  if (!resp.ok || json.erro) {
    if (resp.status === 429 && !json.erro) throw new ErroIA('Muitos pedidos seguidos. Espere um minuto e tente de novo.')
    throw new ErroIA(json.erro ?? `Erro ${resp.status}`)
  }
  return json.resultado as T
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Pedido demorado: o servidor processa em segundo plano e o app consulta até ficar pronto. */
async function pedirIALongo<T>(cab: Record<string, string>, acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string }): Promise<T> {
  const id = crypto.randomUUID()
  try {
    const r = await fetch('/api/ia-longo', { method: 'POST', headers: cab, body: JSON.stringify({ id, acao, contexto, imagens: opcoes.imagens, texto: opcoes.texto }) })
    if (r.status === 401) { sessaoExpirou(); throw new ErroIA('Sua sessão expirou. Entre de novo na sua conta.') }
    if (!r.ok) throw new ErroIA(`Erro ${r.status} ao enviar o pedido.`)
  } catch (e) {
    throw e instanceof ErroIA ? e : new ErroIA('Sem conexão com a internet.')
  }
  const limite = Date.now() + 8 * 60 * 1000
  await espera(1500)
  while (Date.now() < limite) {
    try {
      const r = await fetch(`/api/ia-status?id=${id}`, { headers: cab, cache: 'no-store' })
      const j = await r.json()
      if (r.status === 401) { sessaoExpirou(); throw new ErroIA('Sua sessão expirou. Entre de novo na sua conta.') }
      if (j.status === 'ok') return j.resultado as T
      if (j.status === 'erro' || j.erro) throw new ErroIA(j.erro ?? 'A IA não conseguiu responder.')
    } catch (e) {
      if (e instanceof ErroIA) throw e
    }
    await espera(1200)
  }
  throw new ErroIA('A IA demorou demais para responder. Tente de novo em alguns minutos.')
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
