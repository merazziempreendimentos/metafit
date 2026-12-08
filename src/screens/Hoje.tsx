import { useState } from 'react'
import { acoes, agoraHora, dadosDe, diaDe, hojeISO, useEstado } from '../lib/store'
import { macros, metaAguaMl, metaCalorica, situacaoMedicao, treinosDeHoje } from '../lib/calc'
import { contextoPerfil, pedirIA, registrarAplicador } from '../lib/ia'
import type { Coach, Perfil, Refeicao } from '../lib/types'
import { planoDaPessoa } from '../lib/cardapio'
import { BotaoFoto, Carregando, diasEntre, Erro, miniatura, useIA } from './comum'

const TIPOS = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia', 'Beliscada']

function tipoPelaHora(): string {
  const h = new Date().getHours()
  if (h < 10) return 'Café da manhã'
  if (h < 12) return 'Lanche da manhã'
  if (h < 15) return 'Almoço'
  if (h < 18) return 'Lanche da tarde'
  if (h < 22) return 'Jantar'
  return 'Ceia'
}

registrarAplicador<Omit<Coach, 'data'>, { perfilId: string; hoje: string }>('coach', (r, d) => {
  acoes.atualizarDados(d.perfilId, (x) => ({ ...x, coach: { ...r, data: d.hoje } }))
})

type RespostaPrato = Omit<Refeicao, 'id' | 'data' | 'hora' | 'tipo' | 'foto'>

export function pendencias(p: Perfil, e: ReturnType<typeof useEstado>) {
  const hoje = hojeISO()
  const d = dadosDe(e, p.id)
  const dia = diaDe(e, p.id)
  const lista: { texto: string; feito: boolean }[] = []
  const refeicoesHoje = d.refeicoes.filter((r) => r.data === hoje && r.tipo !== 'Beliscada').length
  const alvoRef = p.alimentacao?.refeicoesPorDia ?? 4
  lista.push({ texto: `Fotografar as refeições (${Math.min(refeicoesHoje, alvoRef)}/${alvoRef})`, feito: refeicoesHoje >= alvoRef })
  lista.push({ texto: `Beber ${metaAguaMl(p)} ml de água`, feito: dia.aguaMl >= metaAguaMl(p) })
  const med = situacaoMedicao(p, hoje)
  if (med.devida || med.feitaHoje) lista.push({ texto: 'Pesar e tirar as medidas (a cada 14 dias)', feito: med.feitaHoje })
  const ultimoTreino = d.treinos.map((t) => t.data).sort().at(-1)
  const treinouHoje = ultimoTreino === hoje
  const semTreino = ultimoTreino ? diasEntre(ultimoTreino, hoje) : 99
  const agendados = treinosDeHoje(p.treinos)
  if (agendados.length) {
    const nomes = agendados.map((a) => `${a.nome === 'Outro esporte' ? p.treinos?.outroEsporte || a.nome : a.nome}${a.cfg.horario ? ` às ${a.cfg.horario}` : ''}`).join(' e ')
    lista.push({ texto: `Treino de hoje: ${nomes}`, feito: treinouHoje })
  } else if (treinouHoje || semTreino >= 2) lista.push({ texto: semTreino >= 2 && !treinouHoje ? `Treinar hoje (${semTreino > 30 ? 'nenhum treino registrado' : `${semTreino} dias sem treino`})` : 'Treino registrado', feito: treinouHoje })
  const ultimaFoto = p.fotos.map((f) => f.data).sort().at(-1)
  if (!ultimaFoto || diasEntre(ultimaFoto, hoje) >= 14) lista.push({ texto: 'Tirar fotos de evolução (a cada 14 dias)', feito: false })
  if (!planoDaPessoa(e, p)) lista.push({ texto: 'Gerar o cardápio da semana', feito: false })
  return lista
}

export function Hoje({ perfil, irParaPerfil, irParaChat }: { perfil: Perfil; irParaPerfil: () => void; irParaChat: () => void }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const dia = diaDe(e, perfil.id)
  const hoje = hojeISO()
  const meta = metaCalorica(perfil)
  const mac = macros(perfil, meta.kcal)
  const agua = metaAguaMl(perfil)
  const refeicoes = d.refeicoes.filter((r) => r.data === hoje).sort((a, b) => a.hora.localeCompare(b.hora))
  const soma = refeicoes.reduce((s, r) => ({ kcal: s.kcal + r.kcal, p: s.p + r.proteina, c: s.c + r.carbo, g: s.g + r.gordura }), { kcal: 0, p: 0, c: 0, g: 0 })
  const restante = meta.kcal - soma.kcal
  const pend = pendencias(perfil, e)
  const ajusteHoje = d.ajusteDia?.data === hoje ? d.ajusteDia : undefined

  const [foto, setFoto] = useState<string>()
  const [tipo, setTipo] = useState(tipoPelaHora())
  const [obs, setObs] = useState('')
  const [resultado, setResultado] = useState<RespostaPrato>()
  const ia = useIA()
  const iaCoach = useIA('coach', (d) => d?.perfilId === perfil.id)
  const iaFora = useIA()
  const [lugar, setLugar] = useState('')
  const [fotoMenu, setFotoMenu] = useState<string>()
  const [fora, setFora] = useState<{ sugestoes: { prato: string; porque: string; kcalEstimada: number; ajustes: string }[]; evitar: string[]; bebida: string; restoDoDia: string; dica: string }>()

  async function comerFora() {
    const r = await iaFora.rodar(() => pedirIA<NonNullable<typeof fora>>('restaurante', {
      pessoa: contextoPerfil(perfil), lugar, refeicao: tipo, horario: agoraHora(),
      jaComeuHoje: refeicoes.map((x) => ({ tipo: x.tipo, descricao: x.descricao, kcal: x.kcal })), consumidoHoje: soma, kcalRestantes: meta.kcal - soma.kcal,
    }, { imagens: fotoMenu ? [fotoMenu] : [], texto: lugar }))
    if (r) setFora(r)
  }

  async function analisar() {
    const r = await ia.rodar(() =>
      pedirIA<RespostaPrato>('prato', {
        pessoa: contextoPerfil(perfil),
        tipoRefeicao: tipo,
        horario: agoraHora(),
        jaComeuHoje: refeicoes.map((x) => ({ tipo: x.tipo, descricao: x.descricao, kcal: x.kcal })),
        consumidoHoje: soma,
        refeicaoPlanejada: planoDaPessoa(e, perfil)?.dias[(new Date().getDay() + 6) % 7]?.refeicoes.find((x) => x.tipo.toLowerCase().includes(tipo.split(' ')[0].toLowerCase())),
      }, { imagens: foto ? [foto] : [], texto: obs || undefined }),
    )
    if (r) setResultado(r)
  }

  async function salvarRefeicao() {
    if (!resultado) return
    const ref: Refeicao = { ...resultado, id: crypto.randomUUID(), data: hoje, hora: agoraHora(), tipo, foto: foto ? await miniatura(foto) : undefined }
    acoes.atualizarDados(perfil.id, (x) => ({ ...x, refeicoes: [...x.refeicoes, ref] }))
    setFoto(undefined); setObs(''); setResultado(undefined)
  }

  async function chamarCoach() {
    const ultimos7 = d.refeicoes.filter((r) => diasEntre(r.data, hoje) < 7)
    await iaCoach.rodar(() =>
      pedirIA<Omit<Coach, 'data'>>('coach', {
        pessoa: contextoPerfil(perfil),
        hora: agoraHora(),
        hoje: { refeicoes: refeicoes.map((x) => ({ tipo: x.tipo, kcal: x.kcal, dentroDoPlano: x.dentroDoPlano })), consumido: soma, aguaMl: dia.aguaMl, pesoAtualKg: perfil.pesoKg, ultimaPesagem: med.ultima },
        pendencias: pend,
        ultimos7Dias: { refeicoes: ultimos7.length, foraDoPlano: ultimos7.filter((r) => !r.dentroDoPlano).length, treinos: d.treinos.filter((t) => diasEntre(t.data, hoje) < 7).length },
      }, { aplicar: { nome: 'coach', dados: { perfilId: perfil.id, hoje } } }),
    )
  }

  const med = situacaoMedicao(perfil, hoje)

  const coach = d.coach?.data === hoje ? d.coach : undefined

  return (
    <div className="tela">
      <h1>Olá, {perfil.nome.split(' ')[0]}!</h1>

      <div className="cartao destaque">
        <div className="linha-entre"><h3>Calorias de hoje</h3><span className="nota">meta {meta.kcal} kcal</span></div>
        <p className="grande">{restante >= 0 ? restante : `+${-restante}`} <small>{restante >= 0 ? 'kcal restantes' : 'kcal acima'}</small></p>
        <div className="barra"><div style={{ width: `${Math.min(100, (soma.kcal / meta.kcal) * 100)}%`, background: restante < 0 ? '#f87171' : undefined }} /></div>
        <p className="nota">Proteína {Math.round(soma.p)}/{mac.proteina} g · Carbo {Math.round(soma.c)}/{mac.carbo} g · Gordura {Math.round(soma.g)}/{mac.gordura} g</p>
        <button className="botao-coach" onClick={irParaChat}>💬 Contar ao coach o que comi / treinei</button>
      </div>

      {ajusteHoje && (
        <div className="cartao">
          <div className="linha-entre"><h3>🔁 Resto de hoje (ajustado)</h3><button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, ajusteDia: undefined }))}>Descartar</button></div>
          <p className="nota">{ajusteHoje.motivo}</p>
          {ajusteHoje.refeicoes.map((r) => (
            <div key={r.tipo + r.horario} className="porcao"><h4>{r.tipo} · {r.horario} · {r.kcal} kcal</h4><ul>{r.itens.map((i) => <li key={i.nome}>{i.nome}: <b>{i.quantidade}</b></li>)}</ul></div>
          ))}
        </div>
      )}

      <div className="cartao">
        <div className="linha-entre"><h3>🤖 Seu coach</h3><button className="pequeno" disabled={iaCoach.carregando} onClick={chamarCoach}>{coach ? 'Atualizar' : 'Como estou hoje?'}</button></div>
        {iaCoach.carregando && <p className="nota"><span className="spinner" /> Analisando seu dia…</p>}
        <Erro texto={iaCoach.erro} />
        {coach ? (
          <>
            <p><b>{coach.titulo}</b> <span className="selo">{coach.nota}/10</span></p>
            <p>{coach.mensagem}</p>
            <ol>{coach.acoes.map((a) => <li key={a}>{a}</li>)}</ol>
          </>
        ) : null}
        <h4>Pendências de hoje</h4>
        <ul className="pendencias">{pend.map((x) => <li key={x.texto} className={x.feito ? 'feito' : ''}>{x.feito ? '✅' : '⏳'} {x.texto}</li>)}</ul>
      </div>

      <div className="cartao">
        <h3>📸 Registrar refeição</h3>
        <select value={tipo} onChange={(ev) => setTipo(ev.target.value)}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
        {foto ? <img className="foto-prato" src={foto} alt="prato" /> : null}
        <div className="opcoes">
          <BotaoFoto rotulo={foto ? 'Trocar foto' : 'Tirar / escolher foto do prato'} aoEscolher={(u) => { setFoto(u); setResultado(undefined) }} />
          {foto && <button className="sec" onClick={() => { setFoto(undefined); setResultado(undefined) }}>🗑️ Remover foto</button>}
        </div>
        <textarea placeholder="Opcional: descreva (ex.: churrascaria, 2 pratos, 1 lata de refri)" value={obs} onChange={(ev) => setObs(ev.target.value)} />
        {!resultado && <button disabled={(!foto && !obs) || ia.carregando} onClick={analisar}>{ia.carregando ? 'Analisando…' : 'Calcular calorias'}</button>}
        <Erro texto={ia.erro} />
        {resultado && (
          <div className="resultado">
            <p className="grande">{resultado.kcal} kcal <small>confiança {resultado.confianca}</small></p>
            <p>{resultado.descricao}</p>
            <ul>{resultado.itens.map((i) => <li key={i.nome}>{i.nome} ({i.porcao}): {i.kcal} kcal</li>)}</ul>
            <p className="nota">P {resultado.proteina} g · C {resultado.carbo} g · G {resultado.gordura} g</p>
            <p>{resultado.avaliacao}</p>
            <p className="dica-box">🧭 <b>Resto do dia:</b> {resultado.restoDoDia}</p>
            <label className="check"><input type="checkbox" checked={resultado.dentroDoPlano} onChange={(ev) => setResultado({ ...resultado, dentroDoPlano: ev.target.checked })} /> Segui o cardápio nesta refeição</label>
            <div className="linha"><button className="sec" onClick={() => setResultado(undefined)}>Descartar</button><button onClick={salvarRefeicao}>Salvar refeição</button></div>
          </div>
        )}
      </div>

      <details className="cartao">
        <summary><b>🍽️ Vou comer fora</b></summary>
        <p className="nota">Diga onde vai comer (e, se puder, fotografe o cardápio). A IA indica o que pedir para não sair do plano.</p>
        <input placeholder="Ex.: churrascaria, Outback, japonês, iFood de hambúrguer" value={lugar} onChange={(ev) => setLugar(ev.target.value)} />
        {fotoMenu && <img className="foto-prato" src={fotoMenu} alt="cardápio" />}
        <div className="opcoes"><BotaoFoto max={1400} rotulo={fotoMenu ? 'Trocar foto do cardápio' : '📷 Foto do cardápio (opcional)'} aoEscolher={setFotoMenu} />{fotoMenu && <button className="sec" onClick={() => setFotoMenu(undefined)}>🗑️ Remover foto</button>}</div>
        <button disabled={!lugar || iaFora.carregando} onClick={comerFora}>{iaFora.carregando ? 'Pensando…' : 'O que eu peço?'}</button>
        <Erro texto={iaFora.erro} />
        {fora && (
          <div className="resultado">
            {fora.sugestoes.map((x) => <div key={x.prato} className="sugestao"><b>{x.prato}</b> <span className="nota">~{x.kcalEstimada} kcal</span><p>{x.porque}</p>{x.ajustes && <p className="nota">✂️ {x.ajustes}</p>}</div>)}
            {fora.evitar.length > 0 && <><h4>Evite</h4><ul>{fora.evitar.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {fora.bebida && <p>🥤 {fora.bebida}</p>}
            <p className="dica-box">🧭 <b>Resto do dia:</b> {fora.restoDoDia}</p>
            {fora.dica && <p className="nota">💡 {fora.dica}</p>}
          </div>
        )}
      </details>

      <div className="cartao">
        <h3>💧 Água</h3>
        <div className="barra"><div style={{ width: `${Math.min(100, (dia.aguaMl / agua) * 100)}%` }} /></div>
        <p>{dia.aguaMl} ml de {agua} ml</p>
        <div className="opcoes">
          {[200, 300, 500].map((ml) => <button key={ml} onClick={() => acoes.atualizarDia(perfil.id, (x) => ({ ...x, aguaMl: x.aguaMl + ml }))}>+{ml} ml</button>)}
          <button className="sec" onClick={() => acoes.atualizarDia(perfil.id, (x) => ({ ...x, aguaMl: Math.max(0, x.aguaMl - 200) }))}>Desfazer</button>
        </div>
      </div>

      <div className="cartao">
        <h3>⚖️ Peso e medidas</h3>
        {med.feitaHoje ? <p>Registrados hoje ✅ Próxima vez: {new Date(med.proxima + 'T12:00').toLocaleDateString('pt-BR')}.</p>
          : med.devida ? (<><p>Está na hora de se pesar e tirar as medidas{med.dias !== undefined ? ` (última vez há ${med.dias} dias)` : ''}.</p><button onClick={irParaPerfil}>Registrar agora</button></>)
          : <p className="nota">Última vez há {med.dias} dias. Próxima: {new Date(med.proxima + 'T12:00').toLocaleDateString('pt-BR')} (a cada 14 dias).</p>}
      </div>

      {refeicoes.length > 0 && (
        <div className="cartao">
          <h3>🍽️ Refeições de hoje</h3>
          {refeicoes.map((r) => (
            <div key={r.id} className="item-refeicao">
              {r.foto && <img src={r.foto} alt="" title="Toque para apagar a foto" onClick={() => { if (confirm('Apagar a foto desta refeição? A refeição continua registrada.')) acoes.atualizarDados(perfil.id, (x) => ({ ...x, refeicoes: x.refeicoes.map((y) => (y.id === r.id ? { ...y, foto: undefined } : y)) })) }} />}
              <div>
                <b>{r.tipo}</b> · {r.hora} · {r.kcal} kcal {r.dentroDoPlano ? '' : <span className="selo alerta">fora do plano</span>}
                <p className="nota">{r.descricao}</p>
              </div>
              <button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, refeicoes: x.refeicoes.filter((y) => y.id !== r.id) }))}>✕</button>
            </div>
          ))}
        </div>
      )}
      {ia.carregando && <Carregando texto="A IA está analisando seu prato…" />}
    </div>
  )
}
