import type { PessoaSync, CardapioCasa } from '../../src/lib/types'
import { esportesDe, metaAguaMl } from '../../src/lib/calc'

/** Hora local do Brasil (UTC-3, sem horário de verão). */
export function agoraBrasil(agora = new Date()) {
  const d = new Date(agora.getTime() - 3 * 3600 * 1000)
  const data = d.toISOString().slice(0, 10)
  const minutos = d.getUTCHours() * 60 + d.getUTCMinutes()
  const diaSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getUTCDay()]
  const diaExtenso = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][d.getUTCDay()]
  return { data, minutos, diaSemana, diaExtenso }
}

const hm = (s?: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined
}
const fmt = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const dias = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000)

export type Lembrete = { chave: string; titulo: string; corpo: string }

/** Lembretes que devem sair agora (janela de 15 min) para uma pessoa. */
export function lembretesDevidos(p: PessoaSync, cardapio: CardapioCasa | null, agora = agoraBrasil()): Lembrete[] {
  const { data, minutos, diaSemana, diaExtenso } = agora
  const naJanela = (alvo?: number) => alvo !== undefined && minutos >= alvo && minutos < alvo + 15
  const nome = p.perfil.nome.split(' ')[0]
  const out: Lembrete[] = []
  const hoje = p.registros.find((r) => r.data === data)
  const refeicoesHoje = p.dados.refeicoes.filter((r) => r.data === data)
  const treinouHoje = p.dados.treinos.some((t) => t.data === data)

  // Água: a cada 2 horas, se estiver atrasado em relação ao ritmo do dia.
  const metaAgua = metaAguaMl(p.perfil)
  for (const h of [10, 12, 14, 16, 18, 20]) {
    const esperado = Math.round((metaAgua * (h - 7)) / 14)
    if (naJanela(h * 60) && (hoje?.aguaMl ?? 0) < esperado * 0.85)
      out.push({ chave: `agua-${h}`, titulo: '💧 Hora da água', corpo: `${nome}, você está em ${hoje?.aguaMl ?? 0} de ${metaAgua} ml. Bora um copo agora!` })
  }

  // Refeições: 40 min depois do horário do cardápio, se não registrou foto.
  const meuNome = cardapio?.pessoas.find((x) => x.id === p.id)?.nome
  const diaCard = cardapio?.dias.find((d) => d.dia === diaExtenso)
  const refeicoes = meuNome && diaCard
    ? diaCard.refeicoes.filter((r) => r.porPessoa[meuNome]).map((r) => ({ tipo: r.tipo, min: hm(r.horario) }))
    : [{ tipo: 'Café da manhã', min: 7 * 60 + 30 }, { tipo: 'Almoço', min: 12 * 60 }, { tipo: 'Lanche da tarde', min: 16 * 60 }, { tipo: 'Jantar', min: 20 * 60 }]
  for (const r of refeicoes) {
    if (r.min === undefined) continue
    const palavra = r.tipo.toLowerCase().split(' ')[0]
    const registrou = refeicoesHoje.some((x) => x.tipo.toLowerCase().startsWith(palavra))
    if (!registrou && naJanela(r.min + 40)) out.push({ chave: `ref-${palavra}-${r.min}`, titulo: '📸 Foto da refeição', corpo: `${nome}, registre o ${r.tipo.toLowerCase()} no MetaFit para eu calcular as calorias.` })
  }

  // Treinos agendados: pré-treino 90 min antes e registro 30 min depois do fim.
  for (const [esporte, e] of Object.entries(esportesDe(p.perfil.treinos))) {
    if (!e.dias?.includes(diaSemana)) continue
    const ini = hm(e.horario)
    if (ini === undefined) continue
    const n = esporte === 'Outro esporte' ? p.perfil.treinos?.outroEsporte || esporte : esporte
    if (naJanela(ini - 90)) out.push({ chave: `pre-${esporte}`, titulo: `🏋️ ${n} às ${fmt(ini)}`, corpo: 'Hora do pré-treino: carboidrato leve + um pouco de proteína (veja no cardápio).' })
    if (!treinouHoje && naJanela(ini + e.minutos + 30)) out.push({ chave: `pos-${esporte}`, titulo: `✅ Registrou o ${n}?`, corpo: 'Anote o treino (e a foto!) no MetaFit. Não esquece da refeição pós-treino.' })
  }

  // 8h: peso e medidas a cada 14 dias; fotos de evolução a cada 14 dias.
  if (naJanela(8 * 60)) {
    const ultMed = p.perfil.historicoMedidas?.map((h) => h.data).sort().at(-1)
    if (!ultMed || dias(ultMed, data) >= 14) out.push({ chave: 'medidas', titulo: '⚖️ Dia de pesar e medir', corpo: `${nome}, já se passaram 14 dias. Em jejum, registre peso e medidas no MetaFit.` })
    const ultFoto = p.perfil.fotos.map((f) => f.data).sort().at(-1)
    if (!ultFoto || dias(ultFoto, data) >= 14) out.push({ chave: 'fotos', titulo: '📷 Fotos de evolução', corpo: 'Hora das fotos de frente, lado e costas (tem temporizador no app).' })
  }

  // 21h30: resumo do que faltou.
  if (naJanela(21 * 60 + 30)) {
    const faltam = Math.max(0, (p.perfil.alimentacao?.refeicoesPorDia ?? 4) - refeicoesHoje.length)
    if (faltam > 0) out.push({ chave: 'resumo', titulo: '🌙 Fechando o dia', corpo: `Faltou registrar ${faltam} refeição(ões) hoje. Se comeu, registre por texto mesmo.` })
  }
  return out
}
