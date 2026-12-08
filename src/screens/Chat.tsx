import { useEffect, useRef, useState } from 'react'
import { acoes, agoraHora, dadosDe, diaDe, hojeISO, reduzirFoto, useEstado } from '../lib/store'
import { diaSemanaHoje, treinosDeHoje } from '../lib/calc'
import { contextoPerfil, ErroIA, pedirIA, registrarAplicador, useTarefas } from '../lib/ia'
import { planoDaPessoa } from '../lib/cardapio'
import type { Confianca, MsgChat, Perfil, Refeicao, RefeicaoPlano, TreinoFeito } from '../lib/types'
import { diasEntre, miniatura } from './comum'

type RespostaChat = {
  resposta: string
  registrarRefeicoes?: { tipo: string; descricao: string; itens: { nome: string; porcao: string; kcal: number }[]; kcal: number; proteina: number; carbo: number; gordura: number; confianca?: Confianca; dentroDoPlano: boolean }[]
  registrarTreinos?: { modalidade: string; minutos: number; intensidade: TreinoFeito['intensidade']; kcal: number; obs?: string }[]
  aguaMl?: number
  ajusteDoDia?: { motivo: string; refeicoes: RefeicaoPlano[] } | null
  memoria?: string[]
  esquecer?: string[]
}

const SUGESTOES = [
  'O pessoal do trabalho levou uma cuca, comi um pedaço. Ajusta o resto do meu dia?',
  'Tenho na geladeira: ovos, frango, arroz e brócolis. O que faço no jantar?',
  'Estou com vontade de comer algo doce. O que posso?',
  'Como estou hoje? Estou cumprindo a dieta e os treinos?',
]

// A resposta do coach é aplicada mesmo se chegar com o app reaberto.
function aplicarChat(r: RespostaChat, { perfilId, hoje, foto }: { perfilId: string; hoje: string; foto?: string }) {
  const agora = agoraHora()
  const registros: NonNullable<MsgChat['registros']> = []
  const novasRef: Refeicao[] = (r.registrarRefeicoes ?? []).filter((x) => x && x.kcal >= 0).map((x, _i, l) => ({
    id: crypto.randomUUID(), data: hoje, hora: agora, tipo: x.tipo || 'Beliscada', descricao: x.descricao, itens: x.itens ?? [],
    kcal: Math.round(x.kcal), proteina: Math.round(x.proteina ?? 0), carbo: Math.round(x.carbo ?? 0), gordura: Math.round(x.gordura ?? 0),
    confianca: x.confianca, dentroDoPlano: !!x.dentroDoPlano, foto: l.length === 1 ? foto : undefined, avaliacao: 'Registrado pelo coach no chat',
  }))
  novasRef.forEach((x) => registros.push({ tipo: 'refeicao', id: x.id, rotulo: `🍽️ ${x.tipo}: ${x.kcal} kcal` }))
  const novosTr: TreinoFeito[] = (r.registrarTreinos ?? []).filter((x) => x && x.minutos > 0).map((x) => ({
    id: crypto.randomUUID(), data: hoje, modalidade: x.modalidade, minutos: Math.round(x.minutos), intensidade: x.intensidade ?? 'moderada', kcal: Math.round(x.kcal ?? 0), obs: x.obs || undefined,
  }))
  novosTr.forEach((x) => registros.push({ tipo: 'treino', id: x.id, rotulo: `🏋️ ${x.modalidade} ${x.minutos} min` }))
  const agua = Math.round(r.aguaMl ?? 0)
  if (agua > 0 && agua <= 3000) {
    acoes.atualizarDia(perfilId, (x) => ({ ...x, aguaMl: x.aguaMl + agua }))
    registros.push({ tipo: 'agua', ml: agua, rotulo: `💧 +${agua} ml` })
  }
  const resposta: MsgChat = { id: crypto.randomUUID(), de: 'coach', texto: r.resposta || 'Ok!', em: Date.now(), registros: registros.length ? registros : undefined }
  acoes.atualizarDados(perfilId, (x) => {
    const esquecer = (r.esquecer ?? []).map((f) => f.toLowerCase())
    const mem = (x.memoria ?? []).filter((m) => !esquecer.some((f) => m.toLowerCase().includes(f) || f.includes(m.toLowerCase())))
    for (const m of r.memoria ?? []) if (m && !mem.some((y) => y.toLowerCase() === m.toLowerCase())) mem.push(m)
    return {
      ...x,
      refeicoes: [...x.refeicoes, ...novasRef],
      treinos: [...x.treinos, ...novosTr],
      memoria: mem.slice(-60),
      ajusteDia: r.ajusteDoDia?.refeicoes?.length ? { data: hoje, motivo: r.ajusteDoDia.motivo, refeicoes: r.ajusteDoDia.refeicoes } : x.ajusteDia,
      chat: [...(x.chat ?? []), resposta].slice(-80),
    }
  })
}
registrarAplicador<RespostaChat, { perfilId: string; hoje: string; foto?: string }>('chat', aplicarChat)

/** Pedidos em andamento continuam mesmo se a pessoa trocar de aba. */
const enviando = new Set<string>()

export function Chat({ perfil }: { perfil: Perfil }) {
  const e = useEstado()
  const d = dadosDe(e, perfil.id)
  const msgs = d.chat ?? []
  const hoje = hojeISO()
  const ajuste = d.ajusteDia?.data === hoje ? d.ajusteDia : undefined
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState<string[]>([])
  const [, forcar] = useState(0)
  const tarefas = useTarefas()
  const ocupado = enviando.has(perfil.id) || tarefas.some((t) => t.acao === 'chat' && (t.aplicar?.dados as { perfilId?: string } | undefined)?.perfilId === perfil.id)
  const fim = useRef<HTMLDivElement>(null)

  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs.length, ocupado])

  function contexto() {
    const atual = dadosDe(e, perfil.id)
    const refs = atual.refeicoes.filter((r) => r.data === hoje).sort((a, b) => a.hora.localeCompare(b.hora))
    const soma = refs.reduce((s, r) => ({ kcal: s.kcal + r.kcal, proteina: s.proteina + r.proteina, carbo: s.carbo + r.carbo, gordura: s.gordura + r.gordura }), { kcal: 0, proteina: 0, carbo: 0, gordura: 0 })
    const plano = planoDaPessoa(e, perfil)?.dias[(new Date().getDay() + 6) % 7]
    const ultimos7 = atual.refeicoes.filter((r) => diasEntre(r.data, hoje) < 7 && r.data !== hoje)
    return {
      pessoa: contextoPerfil(perfil),
      agora: `${diaSemanaHoje()}, ${new Date().toLocaleDateString('pt-BR')}, ${agoraHora()}`,
      hoje: {
        refeicoes: refs.map((r) => ({ tipo: r.tipo, hora: r.hora, descricao: r.descricao, kcal: r.kcal, proteina: r.proteina, dentroDoPlano: r.dentroDoPlano })),
        consumido: { kcal: Math.round(soma.kcal), proteina: Math.round(soma.proteina), carbo: Math.round(soma.carbo), gordura: Math.round(soma.gordura) },
        aguaMl: diaDe(e, perfil.id).aguaMl,
        treinosFeitos: atual.treinos.filter((t) => t.data === hoje).map((t) => `${t.modalidade} ${t.minutos} min (${t.kcal} kcal)`),
        treinosAgendados: treinosDeHoje(perfil.treinos).map((t) => `${t.nome}${t.cfg.horario ? ` às ${t.cfg.horario}` : ''}`),
      },
      planoDeHoje: atual.ajusteDia?.data === hoje
        ? { ajustadoPeloCoach: true, motivo: atual.ajusteDia.motivo, refeicoes: atual.ajusteDia.refeicoes }
        : plano?.refeicoes.map((r) => ({ tipo: r.tipo, horario: r.horario, kcal: r.kcal, itens: r.itens.map((i) => `${i.nome} ${i.quantidade}`) })),
      ultimos7Dias: {
        refeicoesRegistradas: ultimos7.length,
        foraDoPlano: ultimos7.filter((r) => !r.dentroDoPlano).length,
        treinos: atual.treinos.filter((t) => diasEntre(t.data, hoje) < 7).map((t) => `${t.data} ${t.modalidade}`),
      },
      memoria: atual.memoria ?? [],
      conversaRecente: (atual.chat ?? []).slice(-12).map((m) => ({ de: m.de === 'eu' ? 'pessoa' : 'coach', texto: m.texto.slice(0, 600) })),
    }
  }

  async function enviar(t = texto) {
    const msg = t.trim()
    if ((!msg && !fotos.length) || ocupado) return
    const imagens = fotos
    const minis = await Promise.all(imagens.map(miniatura))
    const minha: MsgChat = { id: crypto.randomUUID(), de: 'eu', texto: msg, em: Date.now(), fotos: minis.length ? minis : undefined }
    const ctx = contexto()
    acoes.atualizarDados(perfil.id, (x) => ({ ...x, chat: [...(x.chat ?? []), minha].slice(-80) }))
    setTexto(''); setFotos([])
    enviando.add(perfil.id); forcar((n) => n + 1)
    try {
      await pedirIA<RespostaChat>('chat', ctx, { texto: msg || '(mandou foto)', imagens, aplicar: { nome: 'chat', dados: { perfilId: perfil.id, hoje, foto: minis[0] } } })
    } catch (err) {
      const erro: MsgChat = { id: crypto.randomUUID(), de: 'coach', texto: err instanceof ErroIA ? err.message : 'Não consegui responder agora. Tente de novo.', em: Date.now(), erro: true }
      acoes.atualizarDados(perfil.id, (x) => ({ ...x, chat: [...(x.chat ?? []), erro].slice(-80) }))
    } finally {
      enviando.delete(perfil.id); forcar((n) => n + 1)
    }
  }

  function desfazer(msgId: string, idx: number) {
    const m = msgs.find((x) => x.id === msgId)
    const reg = m?.registros?.[idx]
    if (!m || !reg || reg.desfeito) return
    if (reg.tipo === 'agua' && reg.ml) acoes.atualizarDia(perfil.id, (x) => ({ ...x, aguaMl: Math.max(0, x.aguaMl - reg.ml!) }))
    acoes.atualizarDados(perfil.id, (x) => ({
      ...x,
      refeicoes: reg.tipo === 'refeicao' ? x.refeicoes.filter((y) => y.id !== reg.id) : x.refeicoes,
      treinos: reg.tipo === 'treino' ? x.treinos.filter((y) => y.id !== reg.id) : x.treinos,
      chat: (x.chat ?? []).map((y) => (y.id === msgId ? { ...y, registros: y.registros?.map((z, j) => (j === idx ? { ...z, desfeito: true } : z)) } : y)),
    }))
  }

  async function escolherFotos(lista: FileList | null) {
    if (!lista) return
    const novas = await Promise.all([...lista].slice(0, 3 - fotos.length).map((f) => reduzirFoto(f, 1024, 0.75)))
    setFotos((f) => [...f, ...novas].slice(0, 3))
  }

  return (
    <div className="tela chat-tela">
      <div className="linha-entre"><h1>Coach</h1>{msgs.length > 0 && <button className="sec pequeno" onClick={() => { if (confirm('Apagar a conversa? O que o coach aprendeu sobre você continua guardado.')) acoes.atualizarDados(perfil.id, (x) => ({ ...x, chat: [] })) }}>Limpar conversa</button>}</div>
      <p className="nota">Conte o que comeu, mande foto do prato, do rótulo ou do treino, diga o que tem na geladeira. O coach registra tudo e ajusta o resto do seu dia.</p>

      {ajuste && (
        <details className="cartao destaque" open>
          <summary><b>🔁 Resto de hoje (ajustado)</b></summary>
          <p className="nota">{ajuste.motivo}</p>
          {ajuste.refeicoes.map((r) => (
            <div key={r.tipo + r.horario} className="porcao"><h4>{r.tipo} · {r.horario} · {r.kcal} kcal</h4><ul>{r.itens.map((i) => <li key={i.nome}>{i.nome}: <b>{i.quantidade}</b></li>)}</ul></div>
          ))}
          <button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, ajusteDia: undefined }))}>Voltar ao plano original</button>
        </details>
      )}

      <details className="cartao">
        <summary><b>🧠 O que o coach sabe sobre você ({d.memoria?.length ?? 0})</b></summary>
        {!d.memoria?.length && <p className="nota">Nada ainda. Conforme vocês conversam, ele guarda sua rotina, gostos e combinados aqui.</p>}
        <ul className="memoria">{d.memoria?.map((m) => <li key={m}><span>{m}</span><button className="sec pequeno" onClick={() => acoes.atualizarDados(perfil.id, (x) => ({ ...x, memoria: (x.memoria ?? []).filter((y) => y !== m) }))}>✕</button></li>)}</ul>
      </details>

      <div className="conversa">
        {!msgs.length && (
          <div className="sugestoes">
            {SUGESTOES.map((s) => <button key={s} className="sec" onClick={() => setTexto(s)}>{s}</button>)}
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={`bolha ${m.de} ${m.erro ? 'erro-bolha' : ''}`}>
            {m.fotos?.map((f, i) => <img key={i} src={f} alt="" />)}
            {m.texto && <p>{m.texto}</p>}
            {m.registros && (
              <div className="registros">
                {m.registros.map((r, i) => (
                  <span key={i} className={`selo-reg ${r.desfeito ? 'desfeito' : ''}`}>
                    {r.desfeito ? <s>{r.rotulo}</s> : <>✅ {r.rotulo} <button onClick={() => desfazer(m.id, i)}>desfazer</button></>}
                  </span>
                ))}
              </div>
            )}
            <span className="hora">{new Date(m.em).toTimeString().slice(0, 5)}</span>
          </div>
        ))}
        {ocupado && <div className="bolha coach"><p><span className="spinner" /> pensando…</p></div>}
        <div ref={fim} />
      </div>

      <div className="caixa-chat">
        {fotos.length > 0 && (
          <div className="previas">{fotos.map((f, i) => <div key={i}><img src={f} alt="" /><button onClick={() => setFotos(fotos.filter((_, j) => j !== i))}>✕</button></div>)}</div>
        )}
        <div className="linha-chat">
          <label className="clip" aria-label="Adicionar foto">📷<input type="file" accept="image/*" multiple hidden onChange={(ev) => { escolherFotos(ev.target.files); ev.target.value = '' }} /></label>
          <textarea rows={1} placeholder="Escreva para o coach…" value={texto} onChange={(ev) => setTexto(ev.target.value)} />
          <button disabled={ocupado || (!texto.trim() && !fotos.length)} onClick={() => enviar()}>➤</button>
        </div>
      </div>
    </div>
  )
}
