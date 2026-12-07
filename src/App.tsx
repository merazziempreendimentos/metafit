import { useState } from 'react'
import { acoes, useEstado } from './lib/store'
import { Onboarding } from './screens/Onboarding'
import { Hoje } from './screens/Hoje'
import { Cardapio } from './screens/Cardapio'
import { Mercado } from './screens/Mercado'
import { Treinos } from './screens/Treinos'
import { Perfil } from './screens/Perfil'

const ABAS = [
  { id: 'hoje', nome: 'Hoje', icone: '🏠' },
  { id: 'cardapio', nome: 'Cardápio', icone: '🥗' },
  { id: 'mercado', nome: 'Mercado', icone: '🛒' },
  { id: 'treinos', nome: 'Treinos', icone: '🏋️' },
  { id: 'perfil', nome: 'Perfil', icone: '👤' },
] as const
type Aba = (typeof ABAS)[number]['id']

export default function App() {
  const e = useEstado()
  const [editando, setEditando] = useState<'novo' | 'atual' | null>(null)
  const [aba, setAba] = useState<Aba>('hoje')
  const ativo = e.perfis.find((p) => p.id === e.ativoId)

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
      <nav className="perfis">
        {e.perfis.map((p) => (
          <button key={p.id} className={p.id === ativo.id ? 'sel' : ''} onClick={() => acoes.ativar(p.id)}>{p.nome.split(' ')[0]}</button>
        ))}
        <button className="sec" onClick={() => setEditando('novo')}>+ Pessoa</button>
      </nav>
      {aba === 'hoje' && <Hoje key={ativo.id} perfil={ativo} irParaPerfil={() => { setAba('perfil'); setTimeout(() => document.getElementById('medidas')?.scrollIntoView(), 50) }} />}
      {aba === 'cardapio' && <Cardapio key={ativo.id} perfil={ativo} />}
      {aba === 'mercado' && <Mercado key={ativo.id} perfil={ativo} />}
      {aba === 'treinos' && <Treinos key={ativo.id} perfil={ativo} />}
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
