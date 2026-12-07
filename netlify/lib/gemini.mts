/**
 * Lógica compartilhada da IA do MetaFit (Gemini). A chave fica só no servidor
 * (variável GEMINI_API_KEY no Netlify) e nunca vai para o celular nem para o repositório.
 */

export type Acao = 'prato' | 'cardapio' | 'cardapioCasa' | 'nota' | 'corpo' | 'coach' | 'trocarRefeicao' | 'receitas' | 'restaurante' | 'relatorio'

export const SISTEMA = `Você é o assistente do app MetaFit: nutricionista esportivo e personal trainer brasileiro, experiente, prático e acolhedor, mas que cobra com firmeza quando precisa.
Regras:
- Responda SEMPRE em português do Brasil e SOMENTE com JSON válido no formato pedido, sem texto fora do JSON.
- Use alimentos e medidas caseiras comuns no Brasil (colher de sopa, concha, fatia, unidade) e também gramas.
- Respeite gostos, restrições, rotina e o que a pessoa não abre mão. Prefira ajustar quantidades a proibir.
- Nunca recomende menos de 1200 kcal/dia (mulheres) ou 1500 kcal/dia (homens). Não faça diagnóstico médico.
- Estimativas por foto são aproximadas: diga a confiança (baixa, média, alta).`

export const INSTRUCOES: Record<Acao, string> = {
  prato: `Analise a foto da refeição (e a descrição, se houver). Estime porções e nutrientes.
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
  const chave = Netlify.env.get('GEMINI_API_KEY')
  const codigo = Netlify.env.get('METAFIT_CODIGO')
  if (!chave || !codigo) return { status: 503, corpo: { erro: 'A IA ainda não foi configurada no servidor (chave da Gemini ou código de acesso).' } }
  if (req.headers.get('x-metafit-codigo') !== codigo) return { status: 401, corpo: { erro: 'Código de acesso inválido. Confira em Perfil → Configurar IA.' } }
}

const MODELOS_RESERVA = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

export async function executarIA(pedido: Pedido): Promise<Resposta> {
  const chave = Netlify.env.get('GEMINI_API_KEY')!
  const acao = pedido.acao
  if (!acao || !(acao in INSTRUCOES)) return { status: 400, corpo: { erro: 'Ação desconhecida.' } }

  const principal = Netlify.env.get('GEMINI_MODEL') || MODELOS_RESERVA[0]
  const partes = [
    { text: `${INSTRUCOES[acao]}\n\nDados da pessoa e contexto (JSON):\n${JSON.stringify(pedido.contexto ?? {})}` },
    ...(pedido.texto ? [{ text: `Observação da pessoa: ${String(pedido.texto).slice(0, 1000)}` }] : []),
    ...partesImagem(pedido.imagens),
  ]
  const corpoGemini = JSON.stringify({
    system_instruction: { parts: [{ text: SISTEMA }] },
    contents: [{ role: 'user', parts: partes }],
    generationConfig: { responseMimeType: 'application/json', temperature: ['cardapio', 'cardapioCasa', 'receitas', 'trocarRefeicao'].includes(acao) ? 0.7 : 0.3 },
  })
  const chamar = (m: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
      body: corpoGemini,
    })

  // Se o modelo estiver sobrecarregado, sem cota ou fora do ar, tenta os reservas.
  let resp = await chamar(principal)
  for (const reserva of MODELOS_RESERVA) {
    if (resp.ok || ![404, 429, 500, 503].includes(resp.status) || reserva === principal) continue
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
    return { status: 502, corpo: { erro: msg } }
  }

  const dados = await resp.json()
  const texto: string = dados?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  try {
    return { status: 200, corpo: { resultado: JSON.parse(texto.replace(/^```(json)?|```$/g, '').trim()) } }
  } catch {
    console.error('Resposta não-JSON', texto.slice(0, 500))
    return { status: 502, corpo: { erro: 'A IA respondeu num formato inesperado. Tente de novo.' } }
  }
}
