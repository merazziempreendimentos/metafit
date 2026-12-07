import { esportesDe, metaAguaMl } from './calc'
import { dadosDe } from './store'
import type { Estado, Perfil } from './types'

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export type Estatisticas = {
  dias: number
  refeicoes: { registradas: number; esperadas: number; dentroDoPlano: number }
  treinos: { feitos: number; planejados: number; kcal: number; porEsporte: { nome: string; vezes: number; minutos: number }[] }
  agua: { diasNaMeta: number }
  medidas: { feitas: number; esperadas: number }
  peso: { inicio?: number; fim?: number }
  partes: { refeicoes: number; plano: number; treinos: number; agua: number; medidas: number }
  score: number
}

/** Números do mês (AAAA-MM) e score de dedicação de 0 a 100. */
export function estatisticasDoMes(e: Estado, p: Perfil, mes: string, hoje = new Date().toLocaleDateString('sv-SE')): Estatisticas {
  const d = dadosDe(e, p.id)
  const [a, m] = mes.split('-').map(Number)
  const ultimoDia = new Date(a, m, 0).getDate()
  const fim = mes === hoje.slice(0, 7) ? Number(hoje.slice(8, 10)) : ultimoDia
  const inicioCadastro = p.historicoMedidas?.map((h) => h.data).sort()[0]
  const ini = inicioCadastro && inicioCadastro.slice(0, 7) === mes ? Number(inicioCadastro.slice(8, 10)) : 1
  const datas = Array.from({ length: Math.max(0, fim - ini + 1) }, (_, i) => `${mes}-${String(ini + i).padStart(2, '0')}`)
  const dias = datas.length

  const refs = d.refeicoes.filter((r) => r.data.startsWith(mes) && r.tipo !== 'Beliscada')
  const esperadas = dias * (p.alimentacao?.refeicoesPorDia ?? 4)
  const dentro = refs.filter((r) => r.dentroDoPlano).length

  const treinos = d.treinos.filter((t) => t.data.startsWith(mes))
  const cfgs = esportesDe(p.treinos)
  const planejados = datas.reduce((s, dt) => {
    const dia = DIAS[new Date(dt + 'T12:00').getDay()]
    return s + Object.values(cfgs).filter((c) => (c.dias?.length ? c.dias.includes(dia) : false)).length
  }, 0) || Math.round((Object.values(cfgs).reduce((s, c) => s + c.vezesPorSemana, 0) * dias) / 7)
  const porEsporte = Object.entries(treinos.reduce<Record<string, { vezes: number; minutos: number }>>((acc, t) => {
    const x = (acc[t.modalidade] ??= { vezes: 0, minutos: 0 }); x.vezes++; x.minutos += t.minutos; return acc
  }, {})).map(([nome, x]) => ({ nome, ...x })).sort((x, y) => y.vezes - x.vezes)

  const metaAgua = metaAguaMl(p)
  const diasNaMeta = (e.registros[p.id] ?? []).filter((r) => r.data.startsWith(mes) && r.aguaMl >= metaAgua * 0.9).length

  const hist = (p.historicoMedidas ?? []).filter((h) => h.data.startsWith(mes)).sort((x, y) => x.data.localeCompare(y.data))
  const anteriores = (p.historicoMedidas ?? []).filter((h) => h.data < `${mes}-01`).sort((x, y) => x.data.localeCompare(y.data))
  const medEsperadas = Math.max(1, Math.floor(dias / 14))

  const lim = (x: number) => Math.max(0, Math.min(1, x))
  const partes = {
    refeicoes: esperadas ? lim(refs.length / esperadas) : 0,
    plano: refs.length ? lim(dentro / refs.length) : 0,
    treinos: planejados ? lim(treinos.length / planejados) : treinos.length ? 1 : 0,
    agua: dias ? lim(diasNaMeta / dias) : 0,
    medidas: lim(hist.length / medEsperadas),
  }
  const score = Math.round(100 * (0.3 * partes.refeicoes + 0.2 * partes.plano + 0.25 * partes.treinos + 0.15 * partes.agua + 0.1 * partes.medidas))
  return {
    dias,
    refeicoes: { registradas: refs.length, esperadas, dentroDoPlano: dentro },
    treinos: { feitos: treinos.length, planejados, kcal: treinos.reduce((s, t) => s + t.kcal, 0), porEsporte },
    agua: { diasNaMeta },
    medidas: { feitas: hist.length, esperadas: medEsperadas },
    peso: { inicio: anteriores.at(-1)?.pesoKg ?? hist[0]?.pesoKg, fim: hist.at(-1)?.pesoKg },
    partes,
    score,
  }
}
