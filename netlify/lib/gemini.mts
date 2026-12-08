import Anthropic from '@anthropic-ai/sdk'
import { gastarUsoIA, usuarioDaRequisicao, type Usuario } from './conta.mts'

/**
 * Lógica compartilhada da IA do MetaFit. Motor principal: Claude (pelo AI Gateway do
 * Netlify, sem chave própria). Reserva: Gemini, se houver GEMINI_API_KEY.
 * Texto original: (Gemini). A chave fica só no servidor
 * (variável GEMINI_API_KEY no Netlify) e nunca vai para o celular nem para o repositório.
 */

import { INSTRUCOES, LONGOS, SISTEMA, type Acao } from '../../src/lib/prompts.ts'
export type { Acao }

function partesImagem(imagens: unknown): { inline_data: { mime_type: string; data: string } }[] {
  if (!Array.isArray(imagens)) return []
  return imagens
    .filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
    .slice(0, 4)
    .map((url) => {
      const [cab, data] = url.split(',', 2)
      const mime = cab.slice(5, cab.indexOf(';'))
      return { inline_data: { mime_type: mime, data } }
    })
}


export type Pedido = { acao?: Acao; contexto?: unknown; imagens?: unknown; texto?: string }
export type Resposta = { status: number; corpo: { resultado?: unknown; erro?: string } }

/**
 * Confere se o servidor tem IA configurada e se o pedido vem de uma conta logada.
 * Com gastar=true, conta um uso no limite diário da pessoa.
 */
export async function autorizar(req: Request, gastar = false): Promise<{ usuario: Usuario } | { negado: Resposta }> {
  const temIA = !!(env('ANTHROPIC_API_KEY') || env('GEMINI_API_KEY'))
  if (!temIA) return { negado: { status: 503, corpo: { erro: 'A IA ainda não foi configurada no servidor.' } } }
  const usuario = await usuarioDaRequisicao(req)
  if (!usuario) return { negado: { status: 401, corpo: { erro: 'Sua sessão expirou. Entre de novo na sua conta.' } } }
  if (gastar) {
    const uso = await gastarUsoIA(usuario)
    if (!uso.ok) return { negado: { status: 429, corpo: { erro: `Você usou as ${uso.limite} análises de IA de hoje. Amanhã libera de novo.` } } }
  }
  return { usuario }
}

const MODELOS_RESERVA = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

const env = (k: string) => Netlify.env.get(k) ?? process.env[k]

/** Endereço da Gemini: direto no Google ou, se a chave própria for removida, pelo AI Gateway do Netlify. */
const baseGemini = () => (env('GOOGLE_GEMINI_BASE_URL') || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')

/** Extrai o JSON da resposta (mesmo se vier com texto ou cercas de código em volta). */
function lerJSON(texto: string): unknown {
  const limpo = texto.replace(/^```(json)?|```$/g, '').trim()
  try {
    return JSON.parse(limpo)
  } catch {
    const i = limpo.indexOf('{'), f = limpo.lastIndexOf('}')
    if (i >= 0 && f > i) return JSON.parse(limpo.slice(i, f + 1))
    throw new Error('não-JSON')
  }
}

/** Pedido à IA: tenta o Claude e, se falhar, a Gemini. */
export async function executarIA(pedido: Pedido): Promise<Resposta> {
  const acao = pedido.acao
  if (!acao || !(acao in INSTRUCOES)) return { status: 400, corpo: { erro: 'Ação desconhecida.' } }
  let r: Resposta | undefined
  if (env('ANTHROPIC_API_KEY')) {
    r = await executarClaude(pedido, acao)
    if (r.status === 200 || !env('GEMINI_API_KEY')) return r
    console.warn('Claude falhou, tentando Gemini:', r.corpo.erro)
  }
  return executarGemini(pedido)
}

async function executarClaude(pedido: Pedido, acao: Acao): Promise<Resposta> {
  const longo = LONGOS.includes(acao)
  const modelo = longo ? env('CLAUDE_MODELO_LONGO') || 'claude-sonnet-5-5' : env('CLAUDE_MODELO') || 'claude-haiku-5-5'
  const imagens = partesImagem(pedido.imagens).map((p) => ({
    type: 'image' as const,
    source: { type: 'base64' as const, media_type: p.inline_data.mime_type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif', data: p.inline_data.data },
  }))
  const conteudo = [
    ...imagens,
    { type: 'text' as const, text: `${INSTRUCOES[acao]}\n\nDados da pessoa e contexto (JSON):\n${JSON.stringify(pedido.contexto ?? {})}` },
    ...(pedido.texto ? [{ type: 'text' as const, text: `${acao === 'chat' ? 'Mensagem da pessoa agora' : 'Observação da pessoa'}: ${String(pedido.texto).slice(0, 2000)}` }] : []),
    { type: 'text' as const, text: 'Responda SOMENTE com o JSON, começando em { e terminando em }.' },
  ]
  try {
    // Sem argumentos: usa ANTHROPIC_API_KEY e ANTHROPIC_BASE_URL que o Netlify injeta (AI Gateway).
    const claude = new Anthropic({ timeout: longo ? 300_000 : 60_000, maxRetries: 1 })
    const msg = await claude.messages.stream({
      model: modelo,
      max_tokens: longo ? 32_000 : 4_000,
      system: SISTEMA,
      messages: [{ role: 'user', content: conteudo }],
    }).finalMessage()
    const texto = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    try {
      return { status: 200, corpo: { resultado: lerJSON(texto) } }
    } catch {
      console.error('Claude: resposta não-JSON', msg.stop_reason, texto.slice(0, 300))
      return { status: 502, corpo: { erro: msg.stop_reason === 'max_tokens' ? 'A resposta da IA ficou grande demais. Tente de novo.' : 'A IA respondeu num formato inesperado. Tente de novo.' } }
    }
  } catch (e) {
    const status = e instanceof Anthropic.APIError ? e.status : undefined
    console.error('Claude', status, String(e).slice(0, 400))
    const msg = status === 429
      ? 'Muitos pedidos à IA neste minuto. Espere um pouco e tente de novo.'
      : status === 402 || /credit/i.test(String(e))
        ? 'Os créditos de IA do Netlify acabaram. Recarregue em Netlify → Billing.'
        : 'A IA (Claude) não respondeu agora. Tente de novo em instantes.'
    return { status: 502, corpo: { erro: msg } }
  }
}

async function executarGemini(pedido: Pedido): Promise<Resposta> {
  const chave = env('GEMINI_API_KEY')!
  const acao = pedido.acao
  if (!acao || !(acao in INSTRUCOES)) return { status: 400, corpo: { erro: 'Ação desconhecida.' } }
  const longo = LONGOS.includes(acao)

  const principal = env('GEMINI_MODEL') || MODELOS_RESERVA[0]
  const modelos = [principal, ...MODELOS_RESERVA.filter((m) => m !== principal)]
  const partes = [
    { text: `${INSTRUCOES[acao]}\n\nDados da pessoa e contexto (JSON):\n${JSON.stringify(pedido.contexto ?? {})}` },
    ...(pedido.texto ? [{ text: `${acao === 'chat' ? 'Mensagem da pessoa agora' : 'Observação da pessoa'}: ${String(pedido.texto).slice(0, 2000)}` }] : []),
    ...partesImagem(pedido.imagens),
  ]
  const corpo = (pensar: boolean) => JSON.stringify({
    system_instruction: { parts: [{ text: SISTEMA }] },
    contents: [{ role: 'user', parts: partes }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: ['cardapio', 'cardapioCasa', 'receitas', 'trocarRefeicao'].includes(acao) ? 0.7 : 0.3,
      // Pensamento curto: as respostas saem bem mais rápido.
      ...(pensar ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
    },
  })
  // Cada tentativa tem prazo: se um modelo travar, passa para o próximo em vez de esperar minutos.
  const prazoMs = longo ? 150_000 : 40_000
  const chamar = async (m: string, pensar = true): Promise<Response> => {
    try {
      const r = await fetch(`${baseGemini()}/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
        body: corpo(pensar),
        signal: AbortSignal.timeout(prazoMs),
      })
      // Modelo que não aceita o ajuste de pensamento: tenta sem ele.
      if (r.status === 400 && pensar) {
        const t = await r.text()
        if (/thinking/i.test(t)) return chamar(m, false)
        return new Response(t, { status: 400 })
      }
      return r
    } catch (e) {
      console.warn(`Sem resposta de ${m} em ${prazoMs / 1000}s`, String(e).slice(0, 120))
      return new Response('timeout', { status: 504 })
    }
  }

  let resp: Response | undefined
  let cota = false
  const inicio = Date.now()
  for (const m of modelos) {
    if (resp && Date.now() - inicio > (longo ? 600_000 : 110_000)) break
    resp = await chamar(m)
    if (resp.ok || ![404, 429, 500, 503, 504].includes(resp.status)) break
    const t = await resp.text()
    if (resp.status === 429) cota = true
    console.warn(`Falhou ${m} (${resp.status}): ${t.slice(0, 160)}`)
  }

  if (!resp || !resp.ok) {
    const detalhe = resp ? await resp.text().catch(() => '') : ''
    console.error('Gemini', resp?.status, detalhe.slice(0, 500))
    const msg = cota
      ? 'A cota gratuita da Gemini acabou por agora (limite do Google). Ative o faturamento da chave no Google AI Studio para a IA responder sempre e mais rápido.'
      : resp?.status === 504 || resp?.status === 503
        ? 'A Gemini está sobrecarregada neste momento. Tente de novo em alguns instantes.'
        : `A Gemini respondeu com erro (${resp?.status}).`
    return { status: 502, corpo: { erro: msg } }
  }

  const dados = await resp.json()
  const texto: string = dados?.candidates?.[0]?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  try {
    return { status: 200, corpo: { resultado: lerJSON(texto) } }
  } catch {
    console.error('Resposta não-JSON', texto.slice(0, 500))
    return { status: 502, corpo: { erro: 'A IA respondeu num formato inesperado. Tente de novo.' } }
  }
}
