import { useState } from 'react'
import { acoes, useEstado } from './lib/store'
import { Onboarding } from './screens/Onboarding'
import { Painel } from './screens/Painel'

export default function App() {
  const e = useEstado()
  const [editando, setEditando] = useState<'novo' | 'atual' | null>(null)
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
      <Painel perfil={ativo} aoEditar={() => setEditando('atual')} />
    </>
  )
}
