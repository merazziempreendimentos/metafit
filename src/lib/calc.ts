import type { ConfigEsporte, Perfil, Treinos } from './types'

export function idade(nascimento: string, hoje = new Date()): number {
  const n = new Date(nascimento)
  let i = hoje.getFullYear() - n.getFullYear()
  const m = hoje.getMonth() - n.getMonth()
  if (m < 0 || (m === 0 && hoje.getDate() < n.getDate())) i--
  return i
}

/** Taxa metabólica basal (Mifflin-St Jeor), em kcal/dia. */
export function tmb(p: Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento'>): number {
  const base = 10 * p.pesoKg + 6.25 * p.alturaCm - 5 * idade(p.nascimento)
  return Math.round(p.sexo === 'M' ? base + 5 : base - 161)
}

/** Configuração de cada esporte (tempo, intensidade, vezes por semana). Converte cadastros antigos. */
export function esportesDe(t?: Treinos): Record<string, ConfigEsporte> {
  if (!t) return {}
  if (t.esportes) return Object.fromEntries(Object.entries(t.esportes).filter(([n]) => t.modalidades.includes(n)))
  const vezes = Math.max(1, Math.round(t.diasPorSemana / Math.max(1, t.modalidades.length)))
  return Object.fromEntries(t.modalidades.map((m) => [m, { vezesPorSemana: vezes, minutos: t.minutosPorTreino, intensidade: t.intensidade }]))
}

export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const DIAS_EXTENSO: Record<string, string> = { Seg: 'Segunda', Ter: 'Terça', Qua: 'Quarta', Qui: 'Quinta', Sex: 'Sexta', Sáb: 'Sábado', Dom: 'Domingo' }
export const diaSemanaHoje = () => DIAS_SEMANA[(new Date().getDay() + 6) % 7]

/** Agenda semanal de treinos, por dia (ex.: { Segunda: ['Jiu Jitsu às 19:00, 75 min, intensa'] }). */
export function agendaTreinos(t?: Treinos, nomeOutro?: string): Record<string, string[]> {
  const agenda: Record<string, string[]> = {}
  for (const [nome, e] of Object.entries(esportesDe(t))) {
    for (const d of e.dias ?? []) {
      const n = nome === 'Outro esporte' && nomeOutro ? nomeOutro : nome
      ;(agenda[DIAS_EXTENSO[d]] ??= []).push(`${n}${e.horario ? ` às ${e.horario}` : ''}, ${e.minutos} min, ${e.intensidade}`)
    }
  }
  return agenda
}

/** Esportes marcados para hoje. */
export function treinosDeHoje(t?: Treinos): { nome: string; cfg: ConfigEsporte }[] {
  const hoje = diaSemanaHoje()
  return Object.entries(esportesDe(t)).filter(([, e]) => e.dias?.includes(hoje)).map(([nome, cfg]) => ({ nome, cfg })).sort((a, b) => (a.cfg.horario ?? '').localeCompare(b.cfg.horario ?? ''))
}

export const treinosPorSemana = (t?: Treinos) => Object.values(esportesDe(t)).reduce((s, e) => s + e.vezesPorSemana, 0)

/** Fator de atividade combinando trabalho e treinos de cada esporte. */
export function fatorAtividade(t?: Treinos): number {
  if (!t) return 1.3
  let f = t.trabalho === 'sentado' ? 1.2 : t.trabalho === 'misto' ? 1.3 : 1.4
  const extra = Object.values(esportesDe(t)).reduce((s, e) => {
    const peso = e.intensidade === 'leve' ? 0.03 : e.intensidade === 'moderada' ? 0.045 : 0.06
    return s + ((e.vezesPorSemana * e.minutos) / 60) * peso
  }, 0)
  f += Math.min(extra, 0.6)
  return Math.round(f * 100) / 100
}

/** Gasto energético total estimado (kcal/dia). */
export function gastoTotal(p: Perfil): number {
  return Math.round(tmb(p) * fatorAtividade(p.treinos))
}

/** Gasto estimado de um treino (MET × peso × horas). */
export function gastoTreino(pesoKg: number, minutos: number, met: number): number {
  return Math.round(met * pesoKg * (minutos / 60))
}

export const METS: Record<string, number> = {
  Musculação: 5,
  Corrida: 9.8,
  Caminhada: 3.8,
  Bike: 7.5,
  Funcional: 8,
  'Crossfit': 8,
  Natação: 7,
  Pilates: 3,
  Yoga: 2.5,
  'Beach tennis': 7,
  Futebol: 7,
  Dança: 5,
  Padel: 6,
  'Jiu Jitsu': 8,
  'Outro esporte': 6,
}

/** Meta calórica diária conforme objetivo, com limites de segurança. */
export function metaCalorica(p: Perfil): { kcal: number; deficitDia: number; aviso?: string } {
  const base = metaBase(p)
  if (!p.ajusteKcal) return base
  const minimo = p.sexo === 'M' ? 1500 : 1200
  const kcal = Math.max(minimo, base.kcal + p.ajusteKcal)
  return { ...base, kcal, deficitDia: base.deficitDia + (base.kcal - kcal) }
}

export function metaBase(p: Perfil): { kcal: number; deficitDia: number; aviso?: string } {
  const gasto = gastoTotal(p)
  const minimo = p.sexo === 'M' ? 1500 : 1200
  const m = p.metas
  if (!m || m.objetivo === 'manter') return { kcal: gasto, deficitDia: 0 }
  if (m.objetivo === 'ganhar_massa') return { kcal: gasto + 300, deficitDia: -300 }
  if (m.objetivo === 'recomposicao') return { kcal: gasto - 250, deficitDia: 250 }

  let deficit = 500
  let aviso: string | undefined
  if (m.pesoAlvo && m.prazoSemanas && m.pesoAlvo < p.pesoKg) {
    // ~7700 kcal por kg de gordura
    deficit = Math.round(((p.pesoKg - m.pesoAlvo) * 7700) / (m.prazoSemanas * 7))
  }
  const maxSeguro = Math.round(gasto * 0.25)
  if (deficit > maxSeguro) {
    aviso = `O prazo pede um déficit de ${deficit} kcal/dia, acima do recomendado. Limitei a ${maxSeguro} kcal/dia; considere um prazo maior.`
    deficit = maxSeguro
  }
  let kcal = gasto - deficit
  if (kcal < minimo) {
    aviso = `A meta ficaria abaixo de ${minimo} kcal/dia, o que não é recomendado sem acompanhamento profissional.`
    kcal = minimo
    deficit = gasto - kcal
  }
  return { kcal, deficitDia: deficit, aviso }
}

/** Semanas estimadas para chegar ao peso-alvo com o déficit dado. */
export function semanasEstimadas(pesoAtual: number, pesoAlvo: number, deficitDia: number): number | undefined {
  if (deficitDia <= 0 || pesoAlvo >= pesoAtual) return undefined
  return Math.ceil(((pesoAtual - pesoAlvo) * 7700) / (deficitDia * 7))
}

/** Macros em gramas: proteína por kg, gordura 25% das kcal, resto carbo. */
export function macros(p: Perfil, kcal: number) {
  const protPorKg = p.metas?.objetivo === 'manter' ? 1.6 : 2
  const proteina = Math.round(p.pesoKg * protPorKg)
  const gordura = Math.round((kcal * 0.25) / 9)
  const carbo = Math.max(0, Math.round((kcal - proteina * 4 - gordura * 9) / 4))
  return { proteina, gordura, carbo }
}

/** Meta de água: 35 ml/kg + 500 ml em dia de treino. */
export function metaAguaMl(p: Perfil, diaDeTreino = false): number {
  return Math.round((p.pesoKg * 35 + (diaDeTreino ? 500 : 0)) / 50) * 50
}

/** % de gordura pelo método da Marinha dos EUA (medidas em cm). */
export function gorduraMarinha(p: Perfil): number | undefined {
  const { pescoco, cintura, quadril } = p.medidas
  const h = p.alturaCm
  if (!pescoco || !cintura) return undefined
  let bf: number
  if (p.sexo === 'M') {
    if (cintura <= pescoco) return undefined
    bf = 495 / (1.0324 - 0.19077 * Math.log10(cintura - pescoco) + 0.15456 * Math.log10(h)) - 450
  } else {
    if (!quadril || cintura + quadril <= pescoco) return undefined
    bf = 495 / (1.29579 - 0.35004 * Math.log10(cintura + quadril - pescoco) + 0.221 * Math.log10(h)) - 450
  }
  return Math.round(bf * 10) / 10
}

export function imc(p: Pick<Perfil, 'pesoKg' | 'alturaCm'>): number {
  const m = p.alturaCm / 100
  return Math.round((p.pesoKg / (m * m)) * 10) / 10
}

export const INTERVALO_MEDICAO_DIAS = 14

/** Data da última pesagem/medição e se já passou do prazo de 14 dias. */
export function situacaoMedicao(p: Perfil, hoje: string) {
  const ultima = p.historicoMedidas?.map((h) => h.data).sort().at(-1)
  const dias = ultima ? Math.round((new Date(hoje).getTime() - new Date(ultima).getTime()) / 86400000) : undefined
  const proxima = ultima ? new Date(new Date(ultima + 'T12:00').getTime() + INTERVALO_MEDICAO_DIAS * 86400000).toLocaleDateString('sv-SE') : hoje
  return { ultima, dias, proxima, devida: dias === undefined || dias >= INTERVALO_MEDICAO_DIAS, feitaHoje: ultima === hoje }
}
