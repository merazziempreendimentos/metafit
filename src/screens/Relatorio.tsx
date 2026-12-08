import { useMemo, useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { estatisticasDoMes } from '../lib/relatorio'
import { contextoPerfil, pedirIA, registrarAplicador } from '../lib/ia'
import type { Perfil, RelatorioIA } from '../lib/types'
import { Erro, useIA } from './comum'

registrarAplicador<RelatorioIA, { perfilId: string; mes: string }>('relatorio', (r, d) => {
  acoes.atualizarDados(d.perfilId, (x) => ({ ...x, relatorios: { ...x.relatorios, [d.mes]: r } }))
})

const nomeMes = (m: string) => new Date(m + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())
const pct = (x: number) => `${Math.round(x * 100)}%`

function GraficoPeso({ pontos }: { pontos: { data: string; pesoKg: number }[] }) {
  if (pontos.length < 2) return <p className="nota">O gráfico aparece a partir da segunda pesagem.</p>
  const W = 320, H = 140, P = 28
  const pesos = pontos.map((p) => p.pesoKg)
  const min = Math.min(...pesos) - 0.5, max = Math.max(...pesos) + 0.5
  const x = (i: number) => P + (i * (W - 2 * P)) / (pontos.length - 1)
  const y = (v: number) => H - P / 2 - ((v - min) * (H - P)) / (max - min)
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.pesoKg)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="grafico" role="img" aria-label="Evolução do peso">
      <path d={linha} fill="none" stroke="var(--verde)" strokeWidth="2.5" />
      {pontos.map((p, i) => (
        <g key={p.data}>
          <circle cx={x(i)} cy={y(p.pesoKg)} r="3.5" fill="var(--verde)" />
          {(i === 0 || i === pontos.length - 1 || pontos.length <= 6) && <text x={x(i)} y={y(p.pesoKg) - 8} textAnchor="middle" fontSize="10" fill="var(--texto)">{p.pesoKg}</text>}
          {(i === 0 || i === pontos.length - 1) && <text x={x(i)} y={H - 2} textAnchor="middle" fontSize="9" fill="var(--suave)">{p.data.slice(8, 10)}/{p.data.slice(5, 7)}</text>}
        </g>
      ))}
    </svg>
  )
}

export function Relatorio({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const hoje = hojeISO()
  const d = dadosDe(e, perfil.id)
  const meses = useMemo(() => {
    const todos = new Set([hoje.slice(0, 7)])
    for (const p of e.perfis) for (const t of dadosDe(e, p.id).refeicoes) todos.add(t.data.slice(0, 7))
    return [...todos].sort().reverse()
  }, [e, hoje])
  const [mes, setMes] = useState(meses[0])
  const est = estatisticasDoMes(e, perfil, mes, hoje)
  const casal = e.perfis.filter((p) => p.onboardingCompleto).map((p) => ({ p, est: estatisticasDoMes(e, p, mes, hoje) }))
  const analise = d.relatorios?.[mes]
  const ia = useIA('relatorio', (d) => d?.perfilId === perfil.id)

  async function analisar() {
    await ia.rodar(() => pedirIA<RelatorioIA>('relatorio', {
      pessoa: contextoPerfil(perfil), mes: nomeMes(mes), mesEmAndamento: mes === hoje.slice(0, 7), numeros: est,
      par: casal.filter((x) => x.p.id !== perfil.id).map((x) => ({ nome: x.p.nome.split(' ')[0], score: x.est.score, treinos: x.est.treinos.feitos, refeicoes: x.est.refeicoes.registradas })),
    }, { aplicar: { nome: 'relatorio', dados: { perfilId: perfil.id, mes } } }))
  }

  const barras: [string, number, string][] = [
    ['Refeições registradas (30%)', est.partes.refeicoes, `${est.refeicoes.registradas}/${est.refeicoes.esperadas}`],
    ['Dentro do plano (20%)', est.partes.plano, `${est.refeicoes.dentroDoPlano}/${est.refeicoes.registradas}`],
    ['Treinos (25%)', est.partes.treinos, `${est.treinos.feitos}/${est.treinos.planejados}`],
    ['Água na meta (15%)', est.partes.agua, `${est.agua.diasNaMeta}/${est.dias} dias`],
    ['Peso e medidas (10%)', est.partes.medidas, `${est.medidas.feitas}/${est.medidas.esperadas}`],
  ]
  const varPeso = est.peso.inicio && est.peso.fim ? Math.round((est.peso.fim - est.peso.inicio) * 10) / 10 : undefined

  return (
    <div className="tela">
      <div className="linha-entre">
        <h1>Relatório</h1>
        <select className="mes" value={mes} onChange={(ev) => setMes(ev.target.value)}>{meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}</select>
      </div>

      <div className="cartao destaque">
        <h3>Score de dedicação · {perfil.nome.split(' ')[0]}</h3>
        <p className="grande">{est.score}<small>/100</small></p>
        <p className="nota">{mes === hoje.slice(0, 7) ? `Mês em andamento (${est.dias} dias contados).` : `${est.dias} dias.`}</p>
        {barras.map(([n, v, t]) => (
          <div key={n} className="barra-score"><div className="linha-entre"><span>{n}</span><span className="nota">{t} · {pct(v)}</span></div><div className="barra"><div style={{ width: pct(v) }} /></div></div>
        ))}
      </div>

      {casal.length > 1 && (
        <div className="cartao">
          <h3>👫 Casal</h3>
          <table className="historico">
            <thead><tr><th></th>{casal.map((x) => <th key={x.p.id}>{x.p.nome.split(' ')[0]}</th>)}</tr></thead>
            <tbody>
              <tr><td>Score</td>{casal.map((x) => <td key={x.p.id}><b>{x.est.score}</b></td>)}</tr>
              <tr><td>Refeições</td>{casal.map((x) => <td key={x.p.id}>{x.est.refeicoes.registradas}</td>)}</tr>
              <tr><td>No plano</td>{casal.map((x) => <td key={x.p.id}>{pct(x.est.partes.plano)}</td>)}</tr>
              <tr><td>Treinos</td>{casal.map((x) => <td key={x.p.id}>{x.est.treinos.feitos}</td>)}</tr>
              <tr><td>Água na meta</td>{casal.map((x) => <td key={x.p.id}>{x.est.agua.diasNaMeta} dias</td>)}</tr>
              <tr><td>Peso</td>{casal.map((x) => <td key={x.p.id}>{x.est.peso.inicio && x.est.peso.fim ? `${x.est.peso.fim - x.est.peso.inicio > 0 ? '+' : ''}${Math.round((x.est.peso.fim - x.est.peso.inicio) * 10) / 10} kg` : '-'}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="cartao">
        <h3>🏋️ Treinos no mês</h3>
        {est.treinos.porEsporte.length === 0 ? <p className="nota">Nenhum treino registrado.</p> : (
          <>
            <p>{est.treinos.porEsporte.map((x) => `${x.vezes}× ${x.nome}`).join(', ')} · {est.treinos.kcal} kcal</p>
            <ul className="numeros">{est.treinos.porEsporte.map((x) => <li key={x.nome}><span>{x.nome}</span><b>{x.vezes}× · {Math.round(x.minutos / 6) / 10} h</b></li>)}</ul>
          </>
        )}
      </div>

      <div className="cartao">
        <h3>⚖️ Evolução do peso</h3>
        {varPeso !== undefined && <p>No mês: <b className={varPeso <= 0 ? 'desceu' : 'subiu'}>{varPeso > 0 ? '+' : ''}{varPeso} kg</b></p>}
        <GraficoPeso pontos={[...(perfil.historicoMedidas ?? [])].sort((a, b) => a.data.localeCompare(b.data))} />
      </div>

      <div className="cartao">
        <h3>🤖 Análise do mês</h3>
        {analise && (
          <>
            <p><b>{analise.titulo}</b></p>
            <p>{analise.resumo}</p>
            {analise.destaques.length > 0 && <><h4>Mandou bem</h4><ul>{analise.destaques.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {analise.melhorar.length > 0 && <><h4>Puxou o score para baixo</h4><ul>{analise.melhorar.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {analise.metasProximoMes.length > 0 && <><h4>Metas para o próximo mês</h4><ol>{analise.metasProximoMes.map((x) => <li key={x}>{x}</li>)}</ol></>}
            {analise.mensagemCasal && <p className="dica-box">👫 {analise.mensagemCasal}</p>}
          </>
        )}
        <button className={analise ? 'sec' : ''} disabled={ia.carregando} onClick={analisar}>{ia.carregando ? 'Analisando…' : analise ? 'Atualizar análise' : 'Gerar análise do mês'}</button>
        <Erro texto={ia.erro} />
      </div>
    </div>
  )
}
