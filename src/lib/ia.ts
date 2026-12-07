import { agendaTreinos, gastoTotal, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica } from './calc'
import { estadoAtual } from './store'
import type { Perfil } from './types'

export type AcaoIA = 'prato' | 'cardapio' | 'cardapioCasa' | 'nota' | 'corpo' | 'coach' | 'trocarRefeicao' | 'receitas' | 'restaurante' | 'relatorio'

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

const SEMPRE_LONGO: AcaoIA[] = ['restaurante', 'relatorio', 'trocarRefeicao', 'coach']

export async function pedirIA<T>(acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string; longo?: boolean } = {}): Promise<T> {
  const codigo = estadoAtual().codigoIA
  if (!codigo) throw new ErroIA('Configure a IA primeiro em Perfil → Configurar IA.')
  // Pedidos só de texto e mais pesados vão direto pela fila (sem limite de 30 s).
  const semImagem = !opcoes.imagens?.length
  if (opcoes.longo || (semImagem && SEMPRE_LONGO.includes(acao))) return pedirIALongo<T>(codigo, acao, contexto, opcoes)
  let resp: Response
  try {
    resp = await fetch('/api/ia', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-metafit-codigo': codigo },
      body: JSON.stringify({ acao, contexto, ...opcoes }),
    })
  } catch {
    throw new ErroIA('Sem conexão com a internet.')
  }
  // A IA demorou mais de 30 s: tenta de novo pela fila, se o pedido couber (limite ~250 KB).
  if ((resp.status === 502 || resp.status === 504) && JSON.stringify({ contexto, ...opcoes }).length < 240_000) {
    return pedirIALongo<T>(codigo, acao, contexto, opcoes)
  }
  const json = await resp.json().catch(() => ({}))
  if (!resp.ok || json.erro) {
    if (resp.status === 429) throw new ErroIA('Muitos pedidos seguidos. Espere um minuto e tente de novo.')
    throw new ErroIA(json.erro ?? `Erro ${resp.status}`)
  }
  return json.resultado as T
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Pedido demorado: o servidor processa em segundo plano e o app consulta até ficar pronto. */
async function pedirIALongo<T>(codigo: string, acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string }): Promise<T> {
  const id = crypto.randomUUID()
  const cab = { 'content-type': 'application/json', 'x-metafit-codigo': codigo }
  try {
    const r = await fetch('/api/ia-longo', { method: 'POST', headers: cab, body: JSON.stringify({ id, acao, contexto, imagens: opcoes.imagens, texto: opcoes.texto }) })
    if (r.status === 401) throw new ErroIA('Código de acesso inválido. Confira em Perfil → Configurar IA.')
    if (!r.ok) throw new ErroIA(`Erro ${r.status} ao enviar o pedido.`)
  } catch (e) {
    throw e instanceof ErroIA ? e : new ErroIA('Sem conexão com a internet.')
  }
  const limite = Date.now() + 8 * 60 * 1000
  await espera(8000)
  while (Date.now() < limite) {
    try {
      const r = await fetch(`/api/ia-status?id=${id}`, { headers: cab, cache: 'no-store' })
      const j = await r.json()
      if (j.status === 'ok') return j.resultado as T
      if (j.status === 'erro' || j.erro) throw new ErroIA(j.erro ?? 'A IA não conseguiu responder.')
    } catch (e) {
      if (e instanceof ErroIA) throw e
    }
    await espera(4000)
  }
  throw new ErroIA('A IA demorou demais para responder. Tente de novo em alguns minutos.')
}
