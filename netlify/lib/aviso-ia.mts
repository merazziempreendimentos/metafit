import { getStore } from '@netlify/blobs'
import { lerUsuario } from './conta.mts'
import { enviarPush, type Assinatura } from './push.mts'

/** Tarefas de IA e marcas de "avisar quando terminar" (a pessoa saiu do app). */
export const tarefas = () => getStore({ name: 'ia-tarefas', consistency: 'strong' })

const TEXTOS: Record<string, [string, string]> = {
  cardapioCasa: ['🥗 Cardápio da semana pronto', 'Abra o ParFit para ver o cardápio e a lista de mercado.'],
  ajustarCardapio: ['🥗 Cardápio ajustado', 'O cardápio da semana já foi atualizado.'],
  listaMercado: ['🛒 Lista de mercado atualizada', 'A lista já está de acordo com o cardápio desta semana.'],
  receitas: ['👩‍🍳 Receitas prontas', 'As receitas e o plano de marmitas estão no Cardápio.'],
  trocarRefeicao: ['🔁 Refeição trocada', 'A nova refeição já está no cardápio.'],
  nota: ['🧾 Nota fiscal conferida', 'Veja no Mercado o que faltou e os ajustes.'],
  corpo: ['📸 Avaliação pronta', 'A análise das fotos está no seu Perfil.'],
  relatorio: ['📊 Relatório pronto', 'A análise do mês está na aba Relatório.'],
  coach: ['💪 Mensagem do coach', 'Abra o ParFit para ver.'],
  prato: ['🍽️ Prato analisado', 'Abra o ParFit para ver o resultado.'],
  restaurante: ['🍴 Sugestões prontas', 'Abra o ParFit para ver o que pedir.'],
}

/** Manda a notificação de "pronto" para os aparelhos da conta que ligaram as notificações. */
export async function avisarPronto(uid: string, acao: string | undefined, resultado: { status: string; resultado?: unknown; erro?: string }, id: string) {
  const u = await lerUsuario(uid)
  if (!u) return
  let [titulo, corpo] = TEXTOS[acao ?? ''] ?? ['✅ ParFit', 'Seu pedido à IA está pronto.']
  if (acao === 'chat') {
    titulo = '💬 O coach respondeu'
    const r = (resultado.resultado as { resposta?: string } | undefined)?.resposta
    if (r) corpo = r.length > 140 ? r.slice(0, 137) + '…' : r
  }
  if (resultado.status !== 'ok') { titulo = '⚠️ A IA não conseguiu terminar'; corpo = resultado.erro ?? 'Abra o ParFit e tente de novo.' }
  const push = getStore({ name: 'push', consistency: 'strong' })
  const { blobs } = await push.list({ prefix: `sub/${u.perfilId}/` })
  for (const b of blobs) {
    const a = (await push.get(b.key, { type: 'json' })) as Assinatura | null
    if (!a) continue
    const r = await enviarPush(a, titulo, corpo, '/', id)
    if (r === 'expirada') await push.delete(b.key)
  }
}

/** Chamado ao terminar a tarefa: avisa se a pessoa tinha saído do app. */
export async function avisarSeMarcado(id: string, uid: string, acao: string | undefined, resultado: { status: string; resultado?: unknown; erro?: string }) {
  const store = tarefas()
  const marca = await store.get(`avisar/${id}`)
  if (!marca) return
  await store.delete(`avisar/${id}`)
  await avisarPronto(uid, acao, resultado, id)
}
