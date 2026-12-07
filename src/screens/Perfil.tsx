import { NO_CLAUDE } from '../lib/claude'
import { useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { gastoTotal, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica, semanasEstimadas, situacaoMedicao, tmb } from '../lib/calc'
import { contextoPerfil, pedirIA } from '../lib/ia'
import { DICAS_FOTOS, DICAS_GERAIS, MEDIDAS } from '../lib/medidas'
import type { AvaliacaoCorpo, FotoRegistro, Medidas, Perfil as TPerfil } from '../lib/types'
import { Carregando, Erro, useIA } from './comum'
import { CameraTimer } from './CameraTimer'
import { ativarNotificacoes, permissaoAtual, suporteNotificacoes } from '../lib/notificacoes'

export function Perfil({ perfil, aoEditar }: { perfil: TPerfil; aoEditar: () => void }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const meta = metaCalorica(perfil)
  const mac = macros(perfil, meta.kcal)
  const bf = gorduraMarinha(perfil)
  const sem = perfil.metas?.pesoAlvo ? semanasEstimadas(perfil.pesoKg, perfil.metas.pesoAlvo, meta.deficitDia) : undefined
  const [codigo, setCodigo] = useState(e.codigoIA ?? '')
  const [fotos, setFotos] = useState<FotoRegistro>({ data: hojeISO() })
  const ia = useIA()
  const ultimaAval = d.avaliacoes.at(-1)
  const ultimasFotos = perfil.fotos.at(-1)
  const hoje = hojeISO()
  const med = situacaoMedicao(perfil, hoje)
  const [camera, setCamera] = useState<'frente' | 'lado' | 'costas'>()
  const [notif, setNotif] = useState<string>()
  const [notifErro, setNotifErro] = useState<string>()
  const suporte = suporteNotificacoes()
  const [novoPeso, setNovoPeso] = useState('')
  const [novasMedidas, setNovasMedidas] = useState<Medidas>({})
  const historico = [...(perfil.historicoMedidas ?? [])].sort((a, b) => b.data.localeCompare(a.data))
  const num = (v: string) => Number(v.replace(',', '.')) || undefined

  function salvarMedicao() {
    const peso = num(novoPeso)
    if (!peso) return
    const medidas = { ...perfil.medidas, ...Object.fromEntries(Object.entries(novasMedidas).filter(([, v]) => v)) }
    const hist = [...(perfil.historicoMedidas ?? []).filter((h) => h.data !== hoje), { data: hoje, pesoKg: peso, medidas }]
    acoes.salvarPerfil({ ...perfil, pesoKg: peso, medidas, historicoMedidas: hist })
    acoes.atualizarDia(perfil.id, (x) => ({ ...x, pesoKg: peso }))
    setNovoPeso(''); setNovasMedidas({})
  }

  async function avaliar() {
    const imgs = [fotos.frente, fotos.lado, fotos.costas].filter(Boolean) as string[]
    const r = await ia.rodar(() => pedirIA<Omit<AvaliacaoCorpo, 'data'>>('corpo', {
      pessoa: contextoPerfil(perfil),
      avaliacaoAnterior: ultimaAval,
      ordemDasFotos: ['frente', 'lado', 'costas'].filter((_, i) => [fotos.frente, fotos.lado, fotos.costas][i]),
    }, { imagens: imgs }))
    if (r) {
      acoes.atualizarDados(perfil.id, (x) => ({ ...x, avaliacoes: [...x.avaliacoes, { ...r, data: hojeISO() }] }))
      acoes.salvarPerfil({ ...perfil, fotos: [...perfil.fotos.filter((f) => f.data !== fotos.data), fotos] })
      setFotos({ data: hojeISO() })
    }
  }

  return (
    <div className="tela">
      <div className="linha-entre">
        <div><h1>{perfil.nome}</h1><p className="nota">{idade(perfil.nascimento)} anos · {perfil.alturaCm} cm · {perfil.pesoKg} kg</p></div>
        <button className="sec" onClick={aoEditar}>Editar</button>
      </div>

      <div className="cartao destaque">
        <h3>Meta diária</h3>
        <p className="grande">{meta.kcal} kcal</p>
        <p>Proteína {mac.proteina} g · Carbo {mac.carbo} g · Gordura {mac.gordura} g · Água {metaAguaMl(perfil)} ml</p>
        {meta.aviso && <p className="aviso">⚠️ {meta.aviso}</p>}
      </div>

      <div className="cartao">
        <h3>📊 Seus números</h3>
        <ul className="numeros">
          <li><span>Metabolismo basal</span><b>{tmb(perfil)} kcal</b></li>
          <li><span>Gasto total estimado</span><b>{gastoTotal(perfil)} kcal/dia</b></li>
          <li><span>IMC</span><b>{imc(perfil)}</b></li>
          {bf !== undefined && <li><span>Gordura (fita)</span><b>{bf}%</b></li>}
          {ultimaAval && <li><span>Gordura (foto, IA)</span><b>{ultimaAval.faixa}</b></li>}
          {sem && <li><span>Prazo estimado p/ meta</span><b>{sem} semanas</b></li>}
        </ul>
      </div>

      <div className="cartao" id="medidas">
        <h3>⚖️ Peso e medidas (a cada 14 dias)</h3>
        <p className="nota">{med.ultima ? `Última vez: ${new Date(med.ultima + 'T12:00').toLocaleDateString('pt-BR')}. ` : ''}{med.devida ? 'Está na hora de registrar!' : `Próxima: ${new Date(med.proxima + 'T12:00').toLocaleDateString('pt-BR')}.`}</p>
        <details><summary>Como medir corretamente</summary><ul>{DICAS_GERAIS.map((x) => <li key={x}>{x}</li>)}</ul></details>
        <label>Peso (kg)<input inputMode="decimal" value={novoPeso} onChange={(ev) => setNovoPeso(ev.target.value)} placeholder={String(perfil.pesoKg)} /></label>
        {MEDIDAS.map((m) => (
          <details key={m.chave} className="medida-linha">
            <summary>{m.nome}: <input inputMode="decimal" value={novasMedidas[m.chave] ?? ''} placeholder={perfil.medidas[m.chave] ? `${perfil.medidas[m.chave]} cm` : 'cm'} onClick={(ev) => ev.stopPropagation()} onChange={(ev) => setNovasMedidas((x) => ({ ...x, [m.chave]: num(ev.target.value) }))} /></summary>
            <p className="onde">📍 {m.onde}</p>{m.dica && <p className="dica">💡 {m.dica}</p>}
          </details>
        ))}
        <p className="nota">Toque no nome da medida para ver onde medir. Campos vazios mantêm a medida anterior.</p>
        <button disabled={!num(novoPeso)} onClick={salvarMedicao}>Salvar peso e medidas</button>
        {historico.length > 0 && (
          <table className="historico">
            <thead><tr><th>Data</th><th>Peso</th><th>Cintura</th><th>Quadril</th></tr></thead>
            <tbody>{historico.slice(0, 12).map((h, i) => {
              const ant = historico[i + 1]
              const dif = ant ? Math.round((h.pesoKg - ant.pesoKg) * 10) / 10 : undefined
              return <tr key={h.data}><td>{new Date(h.data + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</td><td>{h.pesoKg} kg{dif ? <small className={dif < 0 ? 'desceu' : 'subiu'}> {dif > 0 ? '+' : ''}{dif}</small> : null}</td><td>{h.medidas.cintura ?? '-'}</td><td>{h.medidas.quadril ?? '-'}</td></tr>
            })}</tbody>
          </table>
        )}
      </div>

      <div className="cartao">
        <h3>📷 Fotos de evolução e gordura corporal</h3>
        <p className="nota">Toque em cada pose para abrir a câmera com temporizador: apoie o celular, escolha os segundos e se posicione. {ultimasFotos ? `Últimas fotos: ${new Date(ultimasFotos.data + 'T12:00').toLocaleDateString('pt-BR')}. ` : ''}Repita a cada 14 dias.</p>
        <details><summary>Como tirar as fotos</summary><ul>{DICAS_FOTOS.map((x) => <li key={x}>{x}</li>)}</ul></details>
        <div className="fotos">
          {(['frente', 'lado', 'costas'] as const).map((l) => (
            <div key={l} className="foto-slot">
              <button className="foto" onClick={() => setCamera(l)}>{fotos[l] ? <img src={fotos[l]} alt={l} /> : <span>📷 {l}</span>}</button>
              {fotos[l] && <button className="foto-x" aria-label={`Remover foto ${l}`} onClick={() => setFotos((x) => ({ ...x, [l]: undefined }))}>✕</button>}
            </div>
          ))}
        </div>
        {perfil.fotos.some((f) => f.frente || f.lado || f.costas) && (
          <details>
            <summary>Fotos salvas</summary>
            {[...perfil.fotos].filter((f) => f.frente || f.lado || f.costas).reverse().map((f) => (
              <div key={f.data} className="item-refeicao">
                {[f.frente, f.lado, f.costas].filter(Boolean).map((u, i) => <img key={i} src={u} alt="" />)}
                <div><b>{new Date(f.data + 'T12:00').toLocaleDateString('pt-BR')}</b></div>
                <button className="sec pequeno" aria-label="Apagar estas fotos" onClick={() => { if (confirm('Apagar as fotos deste dia? Não dá para desfazer.')) acoes.salvarPerfil({ ...perfil, fotos: perfil.fotos.filter((x) => x.data !== f.data) }) }}>🗑️</button>
              </div>
            ))}
          </details>
        )}
        <button disabled={!fotos.frente || ia.carregando} onClick={avaliar}>{ia.carregando ? 'Analisando…' : 'Salvar fotos e estimar gordura'}</button>
        <Erro texto={ia.erro} />
        {ultimaAval && (
          <div className="resultado">
            <p className="grande">{ultimaAval.faixa} <small>confiança {ultimaAval.confianca}</small></p>
            <p>{ultimaAval.comentario}</p>
            {ultimaAval.pontosFortes.length > 0 && <><h4>Pontos fortes</h4><ul>{ultimaAval.pontosFortes.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {ultimaAval.focos.length > 0 && <><h4>Onde focar</h4><ul>{ultimaAval.focos.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {ultimaAval.dicasFoto && <p className="nota">📸 {ultimaAval.dicasFoto}</p>}
          </div>
        )}
      </div>
      {ia.carregando && <Carregando texto="A IA está analisando suas fotos…" />}
      {camera && <CameraTimer pose={camera} aoFechar={() => setCamera(undefined)} aoCapturar={(u) => { setFotos((f) => ({ ...f, [camera]: u })); setCamera(undefined) }} />}

      {!NO_CLAUDE && <div className="cartao">
        <h3>🔔 Lembretes no celular</h3>
        <p className="nota">Água a cada 2 horas (se estiver atrasado), foto das refeições nos horários do cardápio, pré-treino 90 min antes e registro depois do treino, peso, medidas e fotos a cada 14 dias, e um resumo às 21h30.</p>
        {!suporte.ok ? <p className="aviso">{suporte.motivo}</p> : (
          <>
            <button onClick={async () => { setNotif(undefined); setNotifErro(undefined); try { setNotif(await ativarNotificacoes(perfil.id)) } catch (e) { setNotifErro((e as Error).message) } }}>
              {permissaoAtual() === 'granted' ? `Reativar lembretes de ${perfil.nome.split(' ')[0]} neste celular` : `Ativar lembretes de ${perfil.nome.split(' ')[0]} neste celular`}
            </button>
            {notif && <p>✅ {notif}</p>}
            <Erro texto={notifErro} />
          </>
        )}
      </div>}

      {!NO_CLAUDE && <div className="cartao">
        <h3>🔑 Código da casa e IA</h3>
        <p className="nota">O mesmo código nos dois celulares: libera a IA e junta os perfis do casal (um acompanha o outro, cardápio e mercado da casa).</p>
        <div className="linha">
          <input type="password" value={codigo} onChange={(ev) => setCodigo(ev.target.value)} placeholder="código" />
          <button onClick={() => acoes.setCodigoIA(codigo)}>{e.codigoIA && e.codigoIA === codigo.trim() ? 'Salvo ✓' : 'Salvar'}</button>
        </div>
      </div>}
    </div>
  )
}
