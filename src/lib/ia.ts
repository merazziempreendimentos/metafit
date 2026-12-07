import { gastoTotal, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica } from './calc'
import { estadoAtual } from './store'
import type { Perfil } from './types'

export type AcaoIA = 'prato' | 'cardapio' | 'nota' | 'corpo' | 'coach'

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
    gastoDiarioKcal: gastoTotal(p),
    metaDiaria: { kcal: meta.kcal, ...macros(p, meta.kcal) },
    metaAguaMl: metaAguaMl(p),
  }
}

export async function pedirIA<T>(acao: AcaoIA, contexto: unknown, opcoes: { imagens?: string[]; texto?: string } = {}): Promise<T> {
  const codigo = estadoAtual().codigoIA
  if (!codigo) throw new ErroIA('Configure a IA primeiro em Perfil → Configurar IA.')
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
  const json = await resp.json().catch(() => ({}))
  if (!resp.ok || json.erro) {
    if (resp.status === 429) throw new ErroIA('Muitos pedidos seguidos. Espere um minuto e tente de novo.')
    throw new ErroIA(json.erro ?? `Erro ${resp.status}`)
  }
  return json.resultado as T
}
