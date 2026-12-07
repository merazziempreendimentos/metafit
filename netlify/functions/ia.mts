import type { Config, Context } from '@netlify/functions'

/**
 * Ponte entre o app e a Gemini API. A chave fica só aqui no servidor
 * (variável GEMINI_API_KEY no Netlify) e nunca vai para o celular nem para o repositório.
 * O app precisa mandar o código de acesso (variável METAFIT_CODIGO) para usar.
 */

type Acao = 'prato' | 'cardapio' | 'nota' | 'corpo' | 'coach'

const SISTEMA = `Você é o assistente do app MetaFit: nutricionista esportivo e personal trainer brasileiro, experiente, prático e acolhedor, mas que cobra com firmeza quando precisa.
Regras:
- Responda SEMPRE em português do Brasil e SOMENTE com JSON válido no formato pedido, sem texto fora do JSON.
- Use alimentos e medidas caseiras comuns no Brasil (colher de sopa, concha, fatia, unidade) e também gramas.
- Respeite gostos, restrições, rotina e o que a pessoa não abre mão. Prefira ajustar quantidades a proibir.
- Nunca recomende menos de 1200 kcal/dia (mulheres) ou 1500 kcal/dia (homens). Não faça diagnóstico médico.
- Estimativas por foto são aproximadas: diga a confiança (baixa, média, alta).`

const INSTRUCOES: Record<Acao, string> = {
  prato: `Analise a foto da refeição (e a descrição, se houver). Estime porções e nutrientes.
Considere o que a pessoa já comeu hoje e a meta diária para orientar o resto do dia.
Responda no formato:
{"descricao": string, "itens": [{"nome": string, "porcao": string, "kcal": number}], "kcal": number, "proteina": number, "carbo": number, "gordura": number, "confianca": "baixa"|"media"|"alta", "avaliacao": string (1-2 frases sobre a refeição), "restoDoDia": string (o que fazer no resto do dia para equilibrar: próximas refeições, água, treino), "dentroDoPlano": boolean}`,

  cardapio: `Monte um cardápio semanal (segunda a domingo) personalizado para a pessoa, batendo a meta calórica e de macros diária (tolerância de 5%).
Use o número de refeições e horários da rotina dela. Inclua UMA refeição livre na semana (no dia e refeição mais prováveis pela rotina, ex.: sábado à noite) com orientação de como fazer sem exagerar.
Se ela bebe álcool ou come doce, encaixe com quantidade e momento certos em vez de proibir.
Repita preparos para facilitar (cozinhar em lote), mas varie o suficiente.
Depois, gere a lista de mercado para a semana inteira, somando quantidades e agrupando por categoria.
Responda no formato:
{"resumo": string, "dias": [{"dia": "Segunda"|"Terça"|"Quarta"|"Quinta"|"Sexta"|"Sábado"|"Domingo", "refeicoes": [{"tipo": string, "horario": string, "itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number, "livre": boolean}], "kcal": number, "proteina": number, "carbo": number, "gordura": number}], "listaMercado": [{"categoria": string, "item": string, "quantidade": string}], "dicas": [string]}`,

  nota: `Leia a foto da nota fiscal (cupom/NFC-e) de supermercado. Extraia os itens comprados.
Compare com a lista de mercado enviada: o que foi comprado, o que faltou e o que foi comprado fora da lista.
Para cada "besteirinha" (doces, salgadinhos, refrigerante, bebida alcoólica, biscoitos etc.), diga quando e quanto pode comer dentro do plano.
Sugira ajustes no cardápio para o que faltou (substituições com o que foi comprado).
Responda no formato:
{"loja": string, "data": string, "total": number, "itens": [{"nome": string, "quantidade": string, "valor": number}], "faltaram": [string], "foraDaLista": [string], "besteiras": [{"item": string, "orientacao": string}], "ajustesCardapio": [string], "resumo": string}`,

  corpo: `Analise as fotos corporais (frente, lado, costas) para estimar o percentual de gordura corporal visualmente.
Considere também a estimativa pela fita (método da Marinha), se enviada, e os dados da pessoa.
Seja respeitoso e motivador. Deixe claro que é uma estimativa visual.
Responda no formato:
{"gorduraEstimada": number, "faixa": string (ex.: "18% a 21%"), "confianca": "baixa"|"media"|"alta", "pontosFortes": [string], "focos": [string], "comentario": string, "dicasFoto": string (como melhorar as próximas fotos, se necessário)}`,

  coach: `Você é o coach diário. Com base nos registros de hoje e dos últimos dias (refeições, água, peso, treinos, pendências), escreva uma mensagem curta e direta para a pessoa:
reconheça o que ela fez bem, cobre o que está faltando (fotos das refeições, treino, água, peso, medidas, fotos de evolução) e diga as 3 próximas ações do dia.
Responda no formato:
{"titulo": string, "mensagem": string, "acoes": [string], "nota": number (0 a 10, dedicação de hoje)}`,
}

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

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return new Response('Use POST', { status: 405 })

  const chave = Netlify.env.get('GEMINI_API_KEY')
  const codigo = Netlify.env.get('METAFIT_CODIGO')
  if (!chave || !codigo) {
    return Response.json({ erro: 'A IA ainda não foi configurada no servidor (chave da Gemini ou código de acesso).' }, { status: 503 })
  }
  if (req.headers.get('x-metafit-codigo') !== codigo) {
    return Response.json({ erro: 'Código de acesso inválido. Confira em Perfil → Configurar IA.' }, { status: 401 })
  }

  let corpo: { acao?: Acao; contexto?: unknown; imagens?: unknown; texto?: string }
  try {
    corpo = await req.json()
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }
  const acao = corpo.acao
  if (!acao || !(acao in INSTRUCOES)) return Response.json({ erro: 'Ação desconhecida.' }, { status: 400 })

  const modelo = Netlify.env.get('GEMINI_MODEL') || 'gemini-flash-latest'
  const partes = [
    { text: `${INSTRUCOES[acao]}\n\nDados da pessoa e contexto (JSON):\n${JSON.stringify(corpo.contexto ?? {})}` },
    ...(corpo.texto ? [{ text: `Observação da pessoa: ${String(corpo.texto).slice(0, 1000)}` }] : []),
    ...partesImagem(corpo.imagens),
  ]

  const corpoGemini = JSON.stringify({
    system_instruction: { parts: [{ text: SISTEMA }] },
    contents: [{ role: 'user', parts: partes }],
    generationConfig: { responseMimeType: 'application/json', temperature: acao === 'cardapio' ? 0.7 : 0.3 },
  })
  const chamar = (m: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
      body: corpoGemini,
    })

  let resp = await chamar(modelo)
  // Se o modelo escolhido não existir mais ou estiver sem cota, tenta os reservas.
  for (const reserva of ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']) {
    if (resp.ok || ![404, 429, 500, 503].includes(resp.status) || reserva === modelo) continue
    console.warn(`Falhou (${resp.status}): ${(await resp.text()).slice(0, 200)}; tentando ${reserva}`)
    resp = await chamar(reserva)
  }

  if (!resp.ok) {
    const detalhe = await resp.text()
    console.error('Gemini', resp.status, detalhe.slice(0, 500))
    const msg = resp.status === 429
      ? 'Limite gratuito da Gemini atingido por agora. Tente de novo em alguns minutos.'
      : resp.status === 503
        ? 'A Gemini está sobrecarregada neste momento. Tente de novo em alguns instantes.'
        : `A Gemini respondeu com erro (${resp.status}).`
    return Response.json({ erro: msg }, { status: 502 })
  }

  const dados = await resp.json()
  const texto: string = dados?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  try {
    return Response.json({ resultado: JSON.parse(texto.replace(/^```(json)?|```$/g, '').trim()) })
  } catch {
    console.error('Resposta não-JSON', texto.slice(0, 500))
    return Response.json({ erro: 'A IA respondeu num formato inesperado. Tente de novo.' }, { status: 502 })
  }
}

export const config: Config = {
  path: '/api/ia',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}
