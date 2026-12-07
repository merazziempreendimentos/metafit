import { NO_CLAUDE } from '../lib/claude'
import { useState } from 'react'
import { acoes, estadoAtual, hojeISO } from '../lib/store'
import { DICAS_FOTOS, DICAS_GERAIS, MEDIDAS } from '../lib/medidas'
import { DIAS_SEMANA, esportesDe, METS } from '../lib/calc'
import { CameraTimer } from './CameraTimer'
import type { Alimentacao, FotoRegistro, Metas, Perfil, Treinos } from '../lib/types'

const PASSOS = ['Você', 'Medidas', 'Fotos', 'Metas', 'Alimentação', 'Treinos'] as const
const FOCOS = ['Barriga', 'Braços', 'Pernas', 'Glúteos', 'Costas', 'Peito', 'Corpo todo']

const novoPerfil = (): Perfil => ({
  id: crypto.randomUUID(),
  nome: '',
  sexo: 'M',
  nascimento: '',
  alturaCm: 0,
  pesoKg: 0,
  medidas: {},
  fotos: [],
  onboardingCompleto: false,
})

const alimentacaoPadrao: Alimentacao = {
  naoAbreMao: '',
  dificilFicarSem: '',
  jejumHoras: 12,
  refeicoesPorDia: 4,
  rotina: '',
  alcool: 'social',
  doce: 'semanal',
  restricoes: '',
  naoGosta: '',
  cozinha: 'as_vezes',
}

const treinosPadrao: Treinos = {
  modalidades: [],
  diasPorSemana: 3,
  minutosPorTreino: 60,
  intensidade: 'moderada',
  usaAppleWatch: false,
  trabalho: 'sentado',
  lesoes: '',
}

const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')))

export function Onboarding({ inicial, aoTerminar }: { inicial?: Perfil; aoTerminar: () => void }) {
  const [p, setP] = useState<Perfil>(inicial ?? novoPerfil())
  const [passo, setPasso] = useState(0)
  const [foto, setFoto] = useState<FotoRegistro>(p.fotos.at(-1) ?? { data: hojeISO() })
  const [camera, setCamera] = useState<'frente' | 'lado' | 'costas'>()
  const metas: Metas = p.metas ?? { objetivo: 'emagrecer', focoCorpo: [] }
  const alim = p.alimentacao ?? alimentacaoPadrao
  const tr = p.treinos ?? treinosPadrao
  const esportes = esportesDe(tr)

  const set = (parcial: Partial<Perfil>) => setP((x) => ({ ...x, ...parcial }))
  const setMetas = (m: Partial<Metas>) => set({ metas: { ...metas, ...m } })
  const setAlim = (a: Partial<Alimentacao>) => set({ alimentacao: { ...alim, ...a } })
  const setTr = (t: Partial<Treinos>) => set({ treinos: { ...tr, ...t } })

  const podeAvancar = [
    p.nome && p.nascimento && p.alturaCm > 100 && p.pesoKg > 30,
    MEDIDAS.filter((m) => m.obrigatoria?.includes(p.sexo)).every((m) => p.medidas[m.chave]),
    true,
    !!metas.objetivo,
    true,
    true,
  ][passo]

  function proximo() {
    if (passo < PASSOS.length - 1) return setPasso(passo + 1)
    const fotos = foto.frente || foto.lado || foto.costas ? [...p.fotos.filter((f) => f.data !== foto.data), foto] : p.fotos
    const historicoMedidas = p.historicoMedidas?.length ? p.historicoMedidas : [{ data: hojeISO(), pesoKg: p.pesoKg, medidas: p.medidas }]
    const cfgs = Object.fromEntries(tr.modalidades.map((m) => [m, esportes[m] ?? { vezesPorSemana: 2, minutos: 60, intensidade: 'moderada' as const }]))
    const vals = Object.values(cfgs)
    const trFinal: Treinos = { ...tr, esportes: cfgs, diasPorSemana: Math.min(7, vals.reduce((x, e) => x + e.vezesPorSemana, 0)), minutosPorTreino: vals.length ? Math.round(vals.reduce((x, e) => x + e.minutos, 0) / vals.length) : 0 }
    acoes.salvarPerfil({ ...p, metas, alimentacao: alim, treinos: trFinal, fotos, historicoMedidas, onboardingCompleto: true })
    aoTerminar()
  }

  const alterna = (lista: string[], item: string) => (lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item])

  return (
    <div className="tela">
      <div className="passos">
        {PASSOS.map((n, i) => (
          <span key={n} className={i === passo ? 'atual' : i < passo ? 'feito' : ''}>{n}</span>
        ))}
      </div>

      {passo === 0 && (
        <section>
          <h2>Vamos começar por você</h2>
          {!inicial && !NO_CLAUDE && (
            <label>Código da casa (o mesmo do seu par)
              <input defaultValue={estadoAtual().codigoIA ?? ''} placeholder="ex.: mf-xxxxxx" onBlur={(e) => e.target.value.trim() && acoes.setCodigoIA(e.target.value)} />
            </label>
          )}
          <label>Nome<input value={p.nome} onChange={(e) => set({ nome: e.target.value })} /></label>
          <label>Sexo
            <div className="opcoes">
              <button className={p.sexo === 'M' ? 'sel' : ''} onClick={() => set({ sexo: 'M' })}>Masculino</button>
              <button className={p.sexo === 'F' ? 'sel' : ''} onClick={() => set({ sexo: 'F' })}>Feminino</button>
            </div>
          </label>
          <label>Data de nascimento<input type="date" value={p.nascimento} onChange={(e) => set({ nascimento: e.target.value })} /></label>
          <div className="linha">
            <label>Altura (cm)<input inputMode="numeric" value={p.alturaCm || ''} onChange={(e) => set({ alturaCm: num(e.target.value) })} /></label>
            <label>Peso (kg)<input inputMode="decimal" value={p.pesoKg || ''} onChange={(e) => set({ pesoKg: num(e.target.value) })} /></label>
          </div>
        </section>
      )}

      {passo === 1 && (
        <section>
          <h2>Medidas com fita métrica</h2>
          <details className="cartao" open>
            <summary>Como medir corretamente</summary>
            <ul>{DICAS_GERAIS.map((d) => <li key={d}>{d}</li>)}</ul>
          </details>
          {MEDIDAS.map((m) => {
            const obrig = m.obrigatoria?.includes(p.sexo)
            return (
              <div className="cartao medida" key={m.chave}>
                <label>
                  {m.nome} (cm){obrig && <em> obrigatória</em>}
                  <input inputMode="decimal" value={p.medidas[m.chave] ?? ''} onChange={(e) => set({ medidas: { ...p.medidas, [m.chave]: num(e.target.value) || undefined } })} />
                </label>
                <p className="onde">📍 {m.onde}</p>
                {m.dica && <p className="dica">💡 {m.dica}</p>}
              </div>
            )
          })}
          <p className="nota">As obrigatórias servem para estimar seu percentual de gordura pelo método da Marinha americana.</p>
        </section>
      )}

      {passo === 2 && (
        <section>
          <h2>Fotos de evolução</h2>
          <ul className="cartao">{DICAS_FOTOS.map((d) => <li key={d}>{d}</li>)}</ul>
          <div className="fotos">
            {(['frente', 'lado', 'costas'] as const).map((l) => (
              <div key={l} className="foto-slot">
                <button className="foto" onClick={() => setCamera(l)}>
                {foto[l] ? <img src={foto[l]} alt={l} /> : <span>📷 {l}</span>}
              </button>
                {foto[l] && <button className="foto-x" aria-label={`Remover foto ${l}`} onClick={() => setFoto((x) => ({ ...x, [l]: undefined }))}>✕</button>}
              </div>
            ))}
          </div>
          <p className="nota">Toque em cada pose para abrir a câmera com temporizador. Depois, em Perfil, a IA estima seu percentual de gordura pelas fotos.</p>
          {camera && <CameraTimer pose={camera} aoFechar={() => setCamera(undefined)} aoCapturar={(u) => { setFoto((x) => ({ ...x, [camera]: u })); setCamera(undefined) }} />}
        </section>
      )}

      {passo === 3 && (
        <section>
          <h2>Sua meta</h2>
          <div className="opcoes grade">
            {([['emagrecer', 'Emagrecer'], ['manter', 'Manter o peso'], ['ganhar_massa', 'Ganhar massa'], ['recomposicao', 'Perder gordura e ganhar músculo']] as const).map(([v, n]) => (
              <button key={v} className={metas.objetivo === v ? 'sel' : ''} onClick={() => setMetas({ objetivo: v })}>{n}</button>
            ))}
          </div>
          {metas.objetivo !== 'manter' && (
            <div className="linha">
              <label>Peso-alvo (kg)<input inputMode="decimal" value={metas.pesoAlvo ?? ''} onChange={(e) => setMetas({ pesoAlvo: num(e.target.value) || undefined })} /></label>
              <label>Em quantas semanas?<input inputMode="numeric" value={metas.prazoSemanas ?? ''} onChange={(e) => setMetas({ prazoSemanas: num(e.target.value) || undefined })} /></label>
            </div>
          )}
          <label>Partes do corpo para focar</label>
          <div className="opcoes grade">
            {FOCOS.map((f) => (
              <button key={f} className={metas.focoCorpo.includes(f) ? 'sel' : ''} onClick={() => setMetas({ focoCorpo: alterna(metas.focoCorpo, f) })}>{f}</button>
            ))}
          </div>
          <label>Por que essa meta é importante pra você?<textarea value={metas.motivacao ?? ''} onChange={(e) => setMetas({ motivacao: e.target.value })} placeholder="Ex.: chegar bem no casamento" /></label>
        </section>
      )}

      {passo === 4 && (
        <section>
          <h2>Sua alimentação</h2>
          <label>Do que você não abre mão?<textarea value={alim.naoAbreMao} onChange={(e) => setAlim({ naoAbreMao: e.target.value })} placeholder="Ex.: café com leite de manhã, arroz e feijão" /></label>
          <label>O que é difícil ficar sem?<textarea value={alim.dificilFicarSem} onChange={(e) => setAlim({ dificilFicarSem: e.target.value })} placeholder="Ex.: chocolate depois do almoço, pão" /></label>
          <label>O que você não gosta de comer?<input value={alim.naoGosta} onChange={(e) => setAlim({ naoGosta: e.target.value })} /></label>
          <label>Alergias ou restrições<input value={alim.restricoes} onChange={(e) => setAlim({ restricoes: e.target.value })} placeholder="Ex.: lactose" /></label>
          <div className="linha">
            <label>Jejum confortável (horas)<input inputMode="numeric" value={alim.jejumHoras} onChange={(e) => setAlim({ jejumHoras: num(e.target.value) })} /></label>
            <label>Refeições por dia<input inputMode="numeric" value={alim.refeicoesPorDia} onChange={(e) => setAlim({ refeicoesPorDia: num(e.target.value) })} /></label>
          </div>
          <label>Bebida alcoólica</label>
          <div className="opcoes">
            {([['nao', 'Não bebo'], ['social', 'Socialmente'], ['semanal', 'Toda semana'], ['frequente', 'Quase todo dia']] as const).map(([v, n]) => (
              <button key={v} className={alim.alcool === v ? 'sel' : ''} onClick={() => setAlim({ alcool: v })}>{n}</button>
            ))}
          </div>
          <label>Doces</label>
          <div className="opcoes">
            {([['raro', 'Raramente'], ['semanal', 'Algumas vezes por semana'], ['diario', 'Todo dia']] as const).map(([v, n]) => (
              <button key={v} className={alim.doce === v ? 'sel' : ''} onClick={() => setAlim({ doce: v })}>{n}</button>
            ))}
          </div>
          <label>Você cozinha?</label>
          <div className="opcoes">
            {([['nao', 'Não'], ['as_vezes', 'Às vezes'], ['sempre', 'Sempre']] as const).map(([v, n]) => (
              <button key={v} className={alim.cozinha === v ? 'sel' : ''} onClick={() => setAlim({ cozinha: v })}>{n}</button>
            ))}
          </div>
          <label>Como é sua rotina de refeições?<textarea value={alim.rotina} onChange={(e) => setAlim({ rotina: e.target.value })} placeholder="Ex.: café 7h em casa, almoço 12h no restaurante do trabalho, lanche 16h, janta 20h" /></label>
        </section>
      )}

      {passo === 5 && (
        <section>
          <h2>Seus treinos</h2>
          <label>O que você pratica?</label>
          <div className="opcoes grade">
            {Object.keys(METS).map((m) => (
              <button key={m} className={tr.modalidades.includes(m) ? 'sel' : ''} onClick={() => setTr({ modalidades: alterna(tr.modalidades, m) })}>{m}</button>
            ))}
          </div>
          {tr.modalidades.includes('Outro esporte') && (
            <label>Qual outro esporte?<input value={tr.outroEsporte ?? ''} onChange={(e) => setTr({ outroEsporte: e.target.value })} placeholder="Ex.: Muay Thai, Vôlei" /></label>
          )}
          {tr.modalidades.length > 0 && <p className="nota">Para cada esporte, marque os dias, o horário, quanto tempo dura e a intensidade. Isso ajusta o cardápio (pré e pós-treino, mais energia nos dias de treino).</p>}
          {tr.modalidades.map((m) => {
            const cfg = esportes[m] ?? { vezesPorSemana: 2, minutos: 60, intensidade: 'moderada' as const }
            const setCfg = (c: Partial<typeof cfg>) => setTr({ esportes: { ...esportes, [m]: { ...cfg, ...c } } })
            return (
              <div key={m} className="cartao">
                <h3>{m === 'Outro esporte' ? tr.outroEsporte || m : m}</h3>
                <label>Dias</label>
                <div className="opcoes dias-semana">
                  {DIAS_SEMANA.map((d) => {
                    const dias = cfg.dias ?? []
                    const sel = dias.includes(d)
                    return <button key={d} className={sel ? 'sel' : ''} onClick={() => { const nd = sel ? dias.filter((x) => x !== d) : DIAS_SEMANA.filter((x) => dias.includes(x) || x === d); setCfg({ dias: nd, vezesPorSemana: nd.length }) }}>{d}</button>
                  })}
                </div>
                <div className="linha">
                  <label>Horário<input type="time" value={cfg.horario ?? ''} onChange={(e) => setCfg({ horario: e.target.value })} /></label>
                  <label>Minutos<input inputMode="numeric" value={cfg.minutos} onChange={(e) => setCfg({ minutos: num(e.target.value) })} /></label>
                </div>
                <div className="opcoes">
                  {([['leve', 'Leve'], ['moderada', 'Moderada'], ['intensa', 'Intensa']] as const).map(([v, n]) => (
                    <button key={v} className={cfg.intensidade === v ? 'sel' : ''} onClick={() => setCfg({ intensidade: v })}>{n}</button>
                  ))}
                </div>
              </div>
            )
          })}
          <label>No trabalho você fica</label>
          <div className="opcoes">
            {([['sentado', 'Sentado'], ['misto', 'Misto'], ['em_pe', 'Em pé / andando']] as const).map(([v, n]) => (
              <button key={v} className={tr.trabalho === v ? 'sel' : ''} onClick={() => setTr({ trabalho: v })}>{n}</button>
            ))}
          </div>
          <label className="check"><input type="checkbox" checked={tr.usaAppleWatch} onChange={(e) => setTr({ usaAppleWatch: e.target.checked })} /> Uso Apple Watch</label>
          <label>Lesões ou limitações<input value={tr.lesoes} onChange={(e) => setTr({ lesoes: e.target.value })} placeholder="Ex.: dor no joelho esquerdo" /></label>
        </section>
      )}

      <div className="rodape">
        {passo > 0 && <button className="sec" onClick={() => setPasso(passo - 1)}>Voltar</button>}
        <button disabled={!podeAvancar} onClick={proximo}>{passo === PASSOS.length - 1 ? 'Concluir' : 'Continuar'}</button>
      </div>
    </div>
  )
}
