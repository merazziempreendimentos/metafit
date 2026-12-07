import Anthropic from '@anthropic-ai/sdk'

/**
 * Lógica compartilhada da IA do MetaFit. Motor principal: Claude (pelo AI Gateway do
 * Netlify, sem chave própria). Reserva: Gemini, se houver GEMINI_API_KEY.
 * Texto original: (Gemini). A chave fica só no servidor
 * (variável GEMINI_API_KEY no Netlify) e nunca vai para o celular nem para o repositório.
 */

export type Acao = 'prato' | 'cardapio' | 'cardapioCasa' | 'nota' | 'corpo' | 'coach' | 'trocarRefeicao' | 'receitas' | 'restaurante' | 'relatorio' | 'chat' | 'ajustarCardapio'

/** Pedidos que geram respostas grandes (podem demorar mais). */
const LONGOS: Acao[] = ['cardapio', 'cardapioCasa', 'receitas', 'ajustarCardapio']

export const SISTEMA = `Você é o assistente do app MetaFit: nutricionista esportivo e personal trainer brasileiro, experiente, prático e acolhedor, mas que cobra com firmeza quando precisa.
Regras:
- Responda SEMPRE em português do Brasil e SOMENTE com JSON válido no formato pedido, sem texto fora do JSON.
- Use alimentos e medidas caseiras comuns no Brasil (colher de sopa, concha, fatia, unidade) e também gramas.
- Respeite gostos, restrições, rotina e o que a pessoa não abre mão. Prefira ajustar quantidades a proibir.
- Nunca recomende menos de 1200 kcal/dia (mulheres) ou 1500 kcal/dia (homens). Não faça diagnóstico médico.
- Estimativas por foto são aproximadas: diga a confiança (baixa, média, alta).`

export const INSTRUCOES: Record<Acao, string> = {
  prato: `Analise a foto da refeição (e a descrição, se houver). Estime porções e nutrientes.
Se a foto mostrar rótulo ou tabela nutricional, use os números dela (por porção) e a quantidade descrita.
Considere o que a pessoa já comeu hoje e a meta diária para orientar o resto do dia.
Responda no formato:
{"descricao": string, "itens": [{"nome": string, "porcao": string, "kcal": number}], "kcal": number, "proteina": number, "carbo": number, "gordura": number, "confianca": "baixa"|"media"|"alta", "avaliacao": string (1-2 frases sobre a refeição), "restoDoDia": string (o que fazer no resto do dia para equilibrar: próximas refeições, água, treino), "dentroDoPlano": boolean}`,

  cardapio: `Monte um cardápio semanal (segunda a domingo) personalizado para a pessoa, batendo a meta calórica e de macros diária (tolerância de 5%).
Use o número de refeições e horários da rotina dela. Inclua UMA refeição livre na semana (no dia e refeição mais prováveis pela rotina, ex.: sábado à noite) com orientação de como fazer sem exagerar.
Se ela bebe álcool ou come doce, encaixe com quantidade e momento certos em vez de proibir.
Repita preparos para facilitar (cozinhar em lote), mas varie o suficiente.
- Use a "agendaTreinosDaSemana" de cada pessoa: nos dias de treino, coloque um pré-treino leve 60 a 90 min antes do horário (carboidrato de fácil digestão + um pouco de proteína) e uma refeição pós-treino com proteína e carboidrato; distribua mais carboidrato nos dias e horários de treino e um pouco menos nos dias de descanso, mantendo a média semanal da meta. Treino de manhã cedo pede café da manhã reforçado depois; treino à noite pede jantar como pós-treino. Indique no "tipo" quando a refeição for pré ou pós-treino (ex.: "Lanche da tarde (pré-treino)").
Depois, gere a lista de mercado para a semana inteira, somando quantidades e agrupando por categoria.
Responda no formato:
{"resumo": string, "dias": [{"dia": "Segunda"|"Terça"|"Quarta"|"Quinta"|"Sexta"|"Sábado"|"Domingo", "refeicoes": [{"tipo": string, "horario": string, "itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number, "livre": boolean}], "kcal": number, "proteina": number, "carbo": number, "gordura": number}], "listaMercado": [{"categoria": string, "item": string, "quantidade": string}], "dicas": [string]}`,

  cardapioCasa: `Monte o cardápio semanal (segunda a domingo) da CASA, para todas as pessoas enviadas em "pessoas", que cozinham e comem juntas.
Regras:
- Nas refeições listadas em "refeicoesJuntos" (ex.: Almoço, Jantar), o PRATO É O MESMO para todos (mesmos alimentos e preparo, cozinhados juntos); só mudam as QUANTIDADES de cada um, em gramas e medida caseira, para bater a meta de cada pessoa. Marque "juntos": true.
- Nas outras refeições (ex.: café da manhã, lanches), cada pessoa pode ter itens diferentes, conforme gostos e rotina. Marque "juntos": false.
- Cada pessoa deve bater a própria meta diária de kcal e macros (tolerância de 5%), respeitando gostos, restrições, o que não abre mão, horários e número de refeições.
- Inclua UMA refeição livre por semana, de preferência juntos (ex.: sábado à noite), com orientação para cada um. Encaixe álcool e doces com quantidade e momento certos, em vez de proibir.
- Repita preparos para facilitar cozinhar em lote, mas varie o suficiente.
- Use a "agendaTreinosDaSemana" de cada pessoa: nos dias de treino, coloque um pré-treino leve 60 a 90 min antes do horário (carboidrato de fácil digestão + um pouco de proteína) e uma refeição pós-treino com proteína e carboidrato; distribua mais carboidrato nos dias e horários de treino e um pouco menos nos dias de descanso, mantendo a média semanal da meta. Treino de manhã cedo pede café da manhã reforçado depois; treino à noite pede jantar como pós-treino. Indique no "tipo" quando a refeição for pré ou pós-treino (ex.: "Lanche da tarde (pré-treino)").
- Use exatamente os nomes das pessoas como chaves em "porPessoa" e "totais".
- A lista de mercado é da casa: SOME as quantidades de todas as pessoas na semana (ex.: Wesley 5 bananas + Julia 10 = 15 bananas), em unidades de compra (kg, g, unidades, pacotes, dúzias), e explique a soma em "detalhe".
Responda no formato:
{"resumo": string, "dias": [{"dia": "Segunda"|"Terça"|"Quarta"|"Quinta"|"Sexta"|"Sábado"|"Domingo", "refeicoes": [{"tipo": string, "horario": string, "juntos": boolean, "livre": boolean, "porPessoa": {"<nome>": {"itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number}}}], "totais": {"<nome>": {"kcal": number, "proteina": number, "carbo": number, "gordura": number}}}], "listaMercado": [{"categoria": string, "item": string, "quantidade": string, "detalhe": string}], "dicas": [string]}`,

  trocarRefeicao: `Troque UMA refeição do cardápio da casa por outra equivalente (mesmas calorias e macros por pessoa, tolerância de 5%), respeitando o motivo da troca, gostos e restrições.
Se a refeição original era "juntos", a nova também deve ser o mesmo prato para todos, mudando só as quantidades. Mantenha o tipo e o horário.
Responda no formato:
{"tipo": string, "horario": string, "juntos": boolean, "livre": boolean, "porPessoa": {"<nome>": {"itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number}}, "comprarExtra": [string] (itens que provavelmente não estão na lista de mercado)}`,

  receitas: `Com base no cardápio da semana da casa, escreva:
1) "marmitas": um plano de preparo em lote para o domingo (e, se precisar, quarta), agrupando o que dá para cozinhar junto (proteínas, carboidratos, legumes), com rendimento total em gramas, como dividir entre as pessoas, como armazenar e por quantos dias dura na geladeira/freezer.
2) "receitas": o modo de preparo de cada prato principal do cardápio (sem repetir pratos iguais), simples e caseiro, com ingredientes para a casa toda.
Responda no formato:
{"marmitas": [{"nome": string, "quando": string, "rendimento": string, "ingredientes": [string], "passos": [string], "armazenamento": string}], "receitas": [{"prato": string, "tempo": string, "ingredientes": [string], "passos": [string], "dica": string}]}`,

  restaurante: `A pessoa vai comer fora (restaurante, lanchonete ou delivery). Com o nome/tipo do lugar, a refeição e, se houver, a foto do cardápio, sugira as melhores opções para o plano dela, considerando o que já comeu hoje e quanto ainda tem de calorias.
Responda no formato:
{"sugestoes": [{"prato": string, "porque": string, "kcalEstimada": number, "ajustes": string (ex.: pedir molho à parte, trocar fritas por salada)}], "evitar": [string], "bebida": string, "restoDoDia": string (como ajustar as próximas refeições), "dica": string}`,

  relatorio: `Escreva o relatório do mês da pessoa com base nos números enviados (score de dedicação de 0 a 100, refeições registradas e dentro do plano, treinos por esporte, água, evolução de peso e medidas, comparação com o par, se houver).
Seja honesto e motivador: comemore o que foi bem, aponte com clareza o que puxou o score para baixo e proponha 3 metas concretas para o próximo mês.
Responda no formato:
{"titulo": string, "resumo": string, "destaques": [string], "melhorar": [string], "metasProximoMes": [string], "mensagemCasal": string (se houver par; senão string vazia)}`,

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
  ajustarCardapio: `A pessoa quer AJUSTAR o cardápio da casa que já existe (enviado em "cardapioAtual"), seguindo o pedido dela em "Observação da pessoa".
Regras:
- Altere SÓ o que o pedido pede; mantenha o resto igual (mesmos pratos, tipos, horários, "juntos" e "livre").
- Se o pedido for reduzir/aumentar a quantidade de comida, ajuste as QUANTIDADES (gramas e medida caseira) e as kcal de cada item, de forma proporcional, em TODOS os dias citados (ou todos, se não disser quais). Recalcule kcal das refeições e os totais diários.
- Se o pedido mudar a meta diária de alguém (ex.: "muita comida", "estou com fome"), devolva a nova meta em "novaMetaKcal" (por nome). Nunca abaixo de 1500 kcal (homens) ou 1200 kcal (mulheres). Se não mudar a meta, devolva {}.
- Refaça a lista de mercado somando as novas quantidades.
- Em "resumoAjuste", explique em 1-2 frases o que mudou.
- Use exatamente os nomes das pessoas como chaves em "porPessoa", "totais" e "novaMetaKcal".
Responda no formato:
{"resumoAjuste": string, "novaMetaKcal": {"<nome>": number}, "resumo": string, "dias": [{"dia": string, "refeicoes": [{"tipo": string, "horario": string, "juntos": boolean, "livre": boolean, "porPessoa": {"<nome>": {"itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number}}}], "totais": {"<nome>": {"kcal": number, "proteina": number, "carbo": number, "gordura": number}}}], "listaMercado": [{"categoria": string, "item": string, "quantidade": string, "detalhe": string}], "dicas": [string]}`,

  chat: `Você é o coach pessoal da pessoa, conversando em tempo real pelo chat do app (como no WhatsApp). Ela vai te contar o que comeu, o que tem na geladeira, o que está com vontade de comer, o que aconteceu no dia, e mandar fotos de comida, rótulos e treinos (print do relógio, foto da academia).
Seu trabalho:
1) Responder curto, direto e prático (no máximo ~6 linhas), em tom de conversa. Sem enrolação.
2) Quando ela disser ou mostrar que COMEU algo, registre em "registrarRefeicoes" com estimativa de porções, kcal e macros (use a tabela nutricional se houver rótulo na foto). Uma entrada por refeição. Não registre de novo o que já está em "hoje.refeicoes".
3) Quando ela disser ou mostrar que TREINOU, registre em "registrarTreinos" (modalidade, minutos, intensidade, kcal; use o número do relógio se aparecer).
4) Se ela disser que bebeu água, some em "aguaMl".
5) Sempre que algo fugir do plano (ex.: comeu cuca no trabalho, vai a um aniversário, pulou refeição, treino extra), REPLANEJE o resto do dia em "ajusteDoDia": as refeições que ainda faltam hoje (a partir de agora), com itens e quantidades, para fechar o dia o mais perto possível da meta (kcal e proteína). Também use "ajusteDoDia" quando ela pedir ideias com o que tem na geladeira ou com o que está com vontade. Se não precisar mudar o plano, devolva null.
6) Guarde em "memoria" fatos NOVOS e duráveis sobre a rotina, gostos e demandas dela (ex.: "Treina jiu-jitsu terça e quinta às 19h", "Não gosta de peixe", "Almoça no trabalho às segundas"). Não repita o que já está em "memoria" do contexto. Se ela corrigir algo, coloque o fato antigo em "esquecer".
7) Avalie se ela está cumprindo dieta e treinos (compare "hoje" com "planoDeHoje" e "meta"), e diga com sinceridade, sem sermão.
Use os números de "hoje.consumido" + o que você registrar agora para dizer quanto ainda falta.
Responda no formato:
{"resposta": string, "registrarRefeicoes": [{"tipo": string, "descricao": string, "itens": [{"nome": string, "porcao": string, "kcal": number}], "kcal": number, "proteina": number, "carbo": number, "gordura": number, "confianca": "baixa"|"media"|"alta", "dentroDoPlano": boolean}], "registrarTreinos": [{"modalidade": string, "minutos": number, "intensidade": "leve"|"moderada"|"intensa", "kcal": number, "obs": string}], "aguaMl": number, "ajusteDoDia": null | {"motivo": string, "refeicoes": [{"tipo": string, "horario": string, "itens": [{"nome": string, "quantidade": string, "kcal": number}], "kcal": number}]}, "memoria": [string], "esquecer": [string]}`,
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


export type Pedido = { acao?: Acao; contexto?: unknown; imagens?: unknown; texto?: string }
export type Resposta = { status: number; corpo: { resultado?: unknown; erro?: string } }

/** Confere se o servidor está configurado e se o app mandou o código certo. */
export function autorizar(req: Request): Resposta | undefined {
  const temIA = !!(env('ANTHROPIC_API_KEY') || env('GEMINI_API_KEY'))
  const codigo = Netlify.env.get('METAFIT_CODIGO')
  if (!temIA || !codigo) return { status: 503, corpo: { erro: 'A IA ainda não foi configurada no servidor (motor de IA ou código de acesso).' } }
  if (req.headers.get('x-metafit-codigo') !== codigo) return { status: 401, corpo: { erro: 'Código de acesso inválido. Confira em Perfil → Configurar IA.' } }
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
