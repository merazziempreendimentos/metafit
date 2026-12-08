import { useState } from 'react'
import { acoes, useEstado } from './lib/store'
import { Onboarding } from './screens/Onboarding'
import { Hoje } from './screens/Hoje'
import { Cardapio } from './screens/Cardapio'
import { Mercado } from './screens/Mercado'
import { Treinos } from './screens/Treinos'
import { Perfil } from './screens/Perfil'
import { Relatorio } from './screens/Relatorio'
import { Chat } from './screens/Chat'
import { Entrar, QuemSouEu } from './screens/Entrar'
import { NO_CLAUDE } from './lib/claude'
import { fecharAviso, useAvisosIA } from './lib/ia'

const ABAS = [
  { id: 'hoje', nome: 'Hoje', icone: '🏠' },
  { id: 'chat', nome: 'Coach', icone: '💬' },
  { id: 'cardapio', nome: 'Cardápio', icone: '🥗' },
  { id: 'mercado', nome: 'Mercado', icone: '🛒' },
  { id: 'treinos', nome: 'Treinos', icone: '🏋️' },
  { id: 'relatorio', nome: 'Relatório', icone: '📊' },
  { id: 'perfil', nome: 'Perfil', icone: '👤' },
] as const
type Aba = (typeof ABAS)[number]['id']

/** Pedidos à IA que terminaram enquanto o app estava fechado ou em segundo plano. */
function AvisosIA() {
  const lista = useAvisosIA()
  if (!lista.length) return null
  return (
    <div className="avisos-ia">
      {lista.map((a) => (
        <div key={a.id} className={`aviso-ia ${a.erro ? 'erro' : ''}`}>
          <span>{a.texto}</span>
          <button className="sec pequeno" onClick={() => fecharAviso(a.id)} aria-label="Fechar">✕</button>
        </div>
      ))}
    </div>
  )
}

export default function App() {
  const e = useEstado()
  const [editando, setEditando] = useState<'novo' | 'atual' | null>(null)
  const [aba, setAbaState] = useState<Aba>(() => (ABAS.some((a) => a.id === location.hash.slice(1)) ? (location.hash.slice(1) as Aba) : 'hoje'))
  const setAba = (a: Aba) => { setAbaState(a); history.replaceState(null, '', a === 'hoje' ? '/' : `#${a}`) }
  const ativo = e.perfis.find((p) => p.id === e.ativoId)
  const [criandoMeu, setCriandoMeu] = useState(false)

  // Fora do Claude, o app pede uma conta (os dados ficam no servidor, por conta).
  if (!NO_CLAUDE && !e.sessao) return <Entrar />
  const meuId = e.sessao?.usuario.perfilId
  if (!NO_CLAUDE && meuId && !e.perfis.some((p) => p.id === meuId)) {
    if (!criandoMeu) return <QuemSouEu aoCriarNovo={() => setCriandoMeu(true)} />
    return <Onboarding key={meuId} idNovo={meuId} aoTerminar={() => setCriandoMeu(false)} />
  }

  if (editando || !ativo) {
    return (
      <>
        {e.perfis.length > 0 && <button className="voltar" onClick={() => setEditando(null)}>✕</button>}
        <Onboarding key={editando ?? 'novo'} inicial={editando === 'atual' ? ativo : undefined} aoTerminar={() => setEditando(null)} />
      </>
    )
  }

  return (
    <>
      <AvisosIA />
      <nav className="perfis">
        {e.perfis.map((p) => (
          <button key={p.id} className={p.id === ativo.id ? 'sel' : ''} onClick={() => acoes.ativar(p.id)}>{p.nome.split(' ')[0]}</button>
        ))}
        <button className="sec" onClick={() => setEditando('novo')}>+ Pessoa</button>
      </nav>
      {aba === 'hoje' && <Hoje key={ativo.id} perfil={ativo} irParaPerfil={() => { setAba('perfil'); setTimeout(() => document.getElementById('medidas')?.scrollIntoView(), 50) }} irParaChat={() => { setAba('chat'); window.scrollTo(0, 0) }} />}
      {aba === 'chat' && <Chat key={ativo.id} perfil={ativo} />}
      {aba === 'cardapio' && <Cardapio key={ativo.id} perfil={ativo} />}
      {aba === 'mercado' && <Mercado key={ativo.id} perfil={ativo} />}
      {aba === 'treinos' && <Treinos key={ativo.id} perfil={ativo} />}
      {aba === 'relatorio' && <Relatorio key={ativo.id} perfil={ativo} />}
      {aba === 'perfil' && <Perfil key={ativo.id} perfil={ativo} aoEditar={() => setEditando('atual')} />}
      <nav className="abas">
        {ABAS.map((a) => (
          <button key={a.id} className={aba === a.id ? 'sel' : ''} onClick={() => { setAba(a.id); window.scrollTo(0, 0) }}>
            <span>{a.icone}</span>{a.nome}
          </button>
        ))}
      </nav>
    </>
  )
}
