import { useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { gastoTreino, METS } from '../lib/calc'
import type { Perfil, TreinoFeito } from '../lib/types'
import { BotaoFoto, diasEntre, miniatura } from './comum'

const FATOR = { leve: 0.8, moderada: 1, intensa: 1.2 }

export function Treinos({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const hoje = hojeISO()
  const [mod, setMod] = useState(perfil.treinos?.modalidades[0] ?? 'Musculação')
  const [min, setMin] = useState(String(perfil.treinos?.minutosPorTreino ?? 60))
  const [int, setInt] = useState<TreinoFeito['intensidade']>(perfil.treinos?.intensidade ?? 'moderada')
  const [kcalRelogio, setKcalRelogio] = useState('')
  const [foto, setFoto] = useState<string>()
  const [obs, setObs] = useState('')

  const minutos = Number(min) || 0
  const estimado = Math.round(gastoTreino(perfil.pesoKg, minutos, (METS[mod] ?? 5) * FATOR[int]))
  const semana = d.treinos.filter((t) => diasEntre(t.data, hoje) < 7)
  const meta = perfil.treinos?.diasPorSemana ?? 3

  async function salvar() {
    const t: TreinoFeito = {
      id: crypto.randomUUID(), data: hoje, modalidade: mod, minutos, intensidade: int,
      kcal: Number(kcalRelogio) || estimado, foto: foto ? await miniatura(foto) : undefined, obs: obs || undefined,
    }
    acoes.atualizarDados(perfil.id, (x) => ({ ...x, treinos: [...x.treinos, t] }))
    setFoto(undefined); setObs(''); setKcalRelogio('')
  }

  return (
    <div className="tela">
      <h1>Treinos</h1>
      <div className="cartao destaque">
        <h3>Esta semana</h3>
        <p className="grande">{semana.length}/{meta} <small>treinos</small></p>
        <p className="nota">{semana.reduce((s, t) => s + t.kcal, 0)} kcal gastas · {semana.reduce((s, t) => s + t.minutos, 0)} min</p>
      </div>

      <div className="cartao">
        <h3>🏋️ Registrar treino de hoje</h3>
        <select value={mod} onChange={(ev) => setMod(ev.target.value)}>{Object.keys(METS).map((m) => <option key={m}>{m}</option>)}</select>
        <div className="linha">
          <label>Minutos<input inputMode="numeric" value={min} onChange={(ev) => setMin(ev.target.value)} /></label>
          <label>kcal do relógio<input inputMode="numeric" placeholder={`~${estimado}`} value={kcalRelogio} onChange={(ev) => setKcalRelogio(ev.target.value)} /></label>
        </div>
        <div className="opcoes">
          {(['leve', 'moderada', 'intensa'] as const).map((v) => <button key={v} className={int === v ? 'sel' : ''} onClick={() => setInt(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <p className="nota">Estimativa: ~{estimado} kcal. Se usa Apple Watch, coloque as kcal ativas que ele mostrou.</p>
        {foto && <img className="foto-prato" src={foto} alt="treino" />}
        <div className="opcoes"><BotaoFoto rotulo={foto ? 'Trocar foto' : '📷 Foto do treino'} aoEscolher={setFoto} /></div>
        <input placeholder="Observação (opcional)" value={obs} onChange={(ev) => setObs(ev.target.value)} />
        <button disabled={!minutos} onClick={salvar}>Salvar treino</button>
      </div>

      {d.treinos.length > 0 && (
        <div className="cartao">
          <h3>Histórico</h3>
          {[...d.treinos].reverse().slice(0, 20).map((t) => (
            <div key={t.id} className="item-refeicao">
              {t.foto && <img src={t.foto} alt="" />}
              <div><b>{t.modalidade}</b> · {new Date(t.data + 'T12:00').toLocaleDateString('pt-BR')}<p className="nota">{t.minutos} min · {t.kcal} kcal · {t.intensidade}{t.obs ? ` · ${t.obs}` : ''}</p></div>
              <button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, treinos: x.treinos.filter((y) => y.id !== t.id) }))}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
