import { NO_CLAUDE } from '../lib/claude'
import { useMemo, useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { esportesDe, gastoTreino, METS, treinosDeHoje, treinosPorSemana } from '../lib/calc'
import type { Perfil, TreinoFeito } from '../lib/types'
import { BotaoFoto, diasEntre, miniatura } from './comum'
import { chaveAtalho } from '../lib/conta'

const FATOR = { leve: 0.8, moderada: 1, intensa: 1.2 }

export function Treinos({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const [linkAtalho, setLinkAtalho] = useState<string>()
  const d = dadosDe(e, perfil.id)
  const hoje = hojeISO()
  const cfgs = esportesDe(perfil.treinos)
  const primeiro = treinosDeHoje(perfil.treinos)[0]?.nome ?? perfil.treinos?.modalidades[0] ?? 'Musculação'
  const [mod, setModState] = useState(primeiro)
  const [min, setMin] = useState(String(cfgs[primeiro]?.minutos ?? 60))
  const [int, setInt] = useState<TreinoFeito['intensidade']>(cfgs[primeiro]?.intensidade ?? 'moderada')
  function setMod(m: string) {
    setModState(m)
    if (cfgs[m]) { setMin(String(cfgs[m].minutos)); setInt(cfgs[m].intensidade) }
  }
  const meusEsportes = [...new Set([...(perfil.treinos?.modalidades ?? []), ...Object.keys(METS)])]
  const [kcalRelogio, setKcalRelogio] = useState('')
  const [foto, setFoto] = useState<string>()
  const [obs, setObs] = useState('')
  const [outro, setOutro] = useState(perfil.treinos?.outroEsporte ?? '')
  const [mes, setMes] = useState(hoje.slice(0, 7))

  const minutos = Number(min) || 0
  const estimado = Math.round(gastoTreino(perfil.pesoKg, minutos, (METS[mod] ?? 6) * FATOR[int]))
  const nomeModalidade = mod === 'Outro esporte' ? outro.trim() || 'Outro esporte' : mod

  const meses = useMemo(() => [...new Set([hoje.slice(0, 7), ...d.treinos.map((t) => t.data.slice(0, 7))])].sort().reverse(), [d.treinos, hoje])
  const doMes = d.treinos.filter((t) => t.data.startsWith(mes))
  const porEsporte = Object.entries(
    doMes.reduce<Record<string, { vezes: number; minutos: number; kcal: number }>>((acc, t) => {
      const x = (acc[t.modalidade] ??= { vezes: 0, minutos: 0, kcal: 0 })
      x.vezes++; x.minutos += t.minutos; x.kcal += t.kcal
      return acc
    }, {}),
  ).sort((a, b) => b[1].vezes - a[1].vezes)
  const nomeMes = (m: string) => new Date(m + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())
  const semana = d.treinos.filter((t) => diasEntre(t.data, hoje) < 7)
  const meta = treinosPorSemana(perfil.treinos) || 3

  async function salvar() {
    const t: TreinoFeito = {
      id: crypto.randomUUID(), data: hoje, modalidade: nomeModalidade, minutos, intensidade: int,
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
        <select value={mod} onChange={(ev) => setMod(ev.target.value)}>{meusEsportes.map((m) => <option key={m} value={m}>{m === 'Outro esporte' && perfil.treinos?.outroEsporte ? perfil.treinos.outroEsporte : m}</option>)}</select>
        {mod === 'Outro esporte' && <input placeholder="Qual esporte? (ex.: Muay Thai)" value={outro} onChange={(ev) => setOutro(ev.target.value)} />}
        <div className="linha">
          <label>Minutos<input inputMode="numeric" value={min} onChange={(ev) => setMin(ev.target.value)} /></label>
          <label>kcal do relógio<input inputMode="numeric" placeholder={`~${estimado}`} value={kcalRelogio} onChange={(ev) => setKcalRelogio(ev.target.value)} /></label>
        </div>
        <div className="opcoes">
          {(['leve', 'moderada', 'intensa'] as const).map((v) => <button key={v} className={int === v ? 'sel' : ''} onClick={() => setInt(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <p className="nota">Estimativa: ~{estimado} kcal. Se usa Apple Watch, coloque as kcal ativas que ele mostrou.</p>
        {foto && <img className="foto-prato" src={foto} alt="treino" />}
        <div className="opcoes"><BotaoFoto rotulo={foto ? 'Trocar foto' : '📷 Foto do treino'} aoEscolher={setFoto} />{foto && <button className="sec" onClick={() => setFoto(undefined)}>🗑️ Remover foto</button>}</div>
        <input placeholder="Observação (opcional)" value={obs} onChange={(ev) => setObs(ev.target.value)} />
        <button disabled={!minutos} onClick={salvar}>Salvar treino</button>
      </div>

      <div className="cartao">
        <div className="linha-entre">
          <h3>📅 Treinos no mês</h3>
          <select className="mes" value={mes} onChange={(ev) => setMes(ev.target.value)}>{meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}</select>
        </div>
        {porEsporte.length === 0 ? <p className="nota">Nenhum treino registrado em {nomeMes(mes)}.</p> : (
          <>
            <p>Você treinou <b>{doMes.length} vezes</b> em {nomeMes(mes)}: {porEsporte.map(([nome, x]) => `${x.vezes}× ${nome}`).join(', ')}.</p>
            <ul className="numeros">
              {porEsporte.map(([nome, x]) => <li key={nome}><span>{nome}</span><b>{x.vezes}× · {Math.round(x.minutos / 60 * 10) / 10} h · {x.kcal} kcal</b></li>)}
              <li><span>Total</span><b>{doMes.length}× · {Math.round(doMes.reduce((s, t) => s + t.minutos, 0) / 6) / 10} h · {doMes.reduce((s, t) => s + t.kcal, 0)} kcal</b></li>
            </ul>
          </>
        )}
      </div>

      {!NO_CLAUDE && <details className="cartao">
        <summary><b>⌚ Enviar treinos do Apple Watch automaticamente</b></summary>
        <p className="nota">Configure uma vez no iPhone que está pareado com o relógio. Depois, ao terminar um treino no Apple Watch, ele aparece aqui sozinho.</p>
        <ol className="passos-lista">
          <li>Abra o app <b>Atalhos</b> → aba <b>Automação</b> → <b>+</b> → <b>Treino do Apple Watch</b> → marque <b>Termina</b> → <b>Executar Imediatamente</b>.</li>
          <li>Adicione a ação <b>Encontrar Amostras de Saúde</b>: tipo <b>Treinos</b>, ordenar por <b>Data de Início</b> (mais recente primeiro), limite <b>1</b>.</li>
          <li>Adicione <b>Obter Detalhes das Amostras de Saúde</b> três vezes, para pegar <b>Tipo</b>, <b>Duração</b> (em minutos) e <b>Energia Ativa</b>.</li>
          <li>Adicione <b>Obter Conteúdo do URL</b>: URL = o link pessoal abaixo, Método <b>POST</b>, Corpo <b>JSON</b> com os campos: <code>esporte</code> = Tipo, <code>minutos</code> = Duração, <code>kcal</code> = Energia Ativa.
            {perfil.id === e.sessao?.usuario.perfilId ? (
              <div>
                {linkAtalho ? <><code className="quebra">{linkAtalho}</code><button className="sec pequeno" onClick={() => navigator.clipboard?.writeText(linkAtalho)}>Copiar link</button></> : (
                  <button className="sec" onClick={async () => { try { setLinkAtalho(`${location.origin}/api/treino-externo?chave=${await chaveAtalho()}`) } catch (x) { alert((x as Error).message) } }}>Gerar meu link pessoal</button>
                )}
                <p className="nota">Esse link é só seu: não compartilhe. Gerar outro desliga o anterior.</p>
              </div>
            ) : <p className="nota">O link é gerado na conta de {perfil.nome.split(' ')[0]}, no celular dele(a).</p>}
          </li>
          <li>Salve e faça um treino curto de teste no relógio.</li>
        </ol>
        <p className="nota">Os nomes das ações podem variar um pouco conforme a versão do iOS. Se não achar algum, me avise.</p>
      </details>}

      {d.treinos.length > 0 && (
        <div className="cartao">
          <h3>Histórico</h3>
          {[...d.treinos].reverse().slice(0, 20).map((t) => (
            <div key={t.id} className="item-refeicao">
              {t.foto && <img src={t.foto} alt="" title="Toque para apagar a foto" onClick={() => { if (confirm('Apagar a foto deste treino?')) acoes.atualizarDados(perfil.id, (x) => ({ ...x, treinos: x.treinos.map((y) => (y.id === t.id ? { ...y, foto: undefined } : y)) })) }} />}
              <div><b>{t.modalidade}</b> · {new Date(t.data + 'T12:00').toLocaleDateString('pt-BR')}<p className="nota">{t.minutos} min · {t.kcal} kcal · {t.intensidade}{t.obs ? ` · ${t.obs}` : ''}</p></div>
              <button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, treinos: x.treinos.filter((y) => y.id !== t.id) }))}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
