import { dadosDe } from './store'
import type { Cardapio, Estado, Perfil } from './types'

/** Primeiro nome de cada pessoa, sem repetir (usado como chave no cardápio da casa). */
export function nomesUnicos(perfis: Perfil[]): Record<string, string> {
  const usados = new Map<string, number>()
  return Object.fromEntries(perfis.map((p) => {
    const base = p.nome.trim().split(' ')[0] || 'Pessoa'
    const n = (usados.get(base) ?? 0) + 1
    usados.set(base, n)
    return [p.id, n === 1 ? base : `${base} ${n}`]
  }))
}

/** O cardápio visto por uma pessoa: a parte dela no cardápio da casa (ou o individual antigo). */
export function planoDaPessoa(e: Estado, p: Perfil): Cardapio | undefined {
  const c = e.cardapioCasa
  const eu = c?.pessoas.find((x) => x.id === p.id)
  if (c && eu) {
    return {
      geradoEm: c.geradoEm,
      resumo: c.resumo,
      dicas: c.dicas,
      listaMercado: c.listaMercado,
      dias: c.dias.map((d) => ({
        dia: d.dia,
        refeicoes: d.refeicoes.filter((r) => r.porPessoa[eu.nome]).map((r) => ({ tipo: r.tipo, horario: r.horario, livre: r.livre, itens: r.porPessoa[eu.nome].itens, kcal: r.porPessoa[eu.nome].kcal })),
        ...(d.totais[eu.nome] ?? { kcal: 0, proteina: 0, carbo: 0, gordura: 0 }),
      })),
    }
  }
  return dadosDe(e, p.id).cardapio
}
