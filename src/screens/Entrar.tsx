import { useEffect, useState } from 'react'
import { cadastrar, entrar, ErroConta, vincularPerfil } from '../lib/conta'
import { useEstado } from '../lib/store'
import { sincronizar } from '../lib/sync'
import { Erro } from './comum'

/** Tela de entrada: entrar na conta ou criar uma (iPhone ou computador). */
export function Entrar() {
  const e = useEstado()
  const [modo, setModo] = useState<'entrar' | 'criar'>(e.perfis.length ? 'criar' : 'entrar')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [convite, setConvite] = useState(() => new URLSearchParams(location.search).get('convite') ?? '')
  const [perfilId, setPerfilId] = useState(e.perfis[0]?.id ?? '')
  const [erro, setErro] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (convite) setModo('criar')
  }, [convite])

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault()
    setErro(undefined)
    setEnviando(true)
    try {
      if (modo === 'entrar') await entrar(email, senha)
      else {
        const meu = e.perfis.find((p) => p.id === perfilId)
        await cadastrar({ nome: nome || meu?.nome || '', email, senha, perfilId: meu?.id, convite: convite || undefined })
      }
      history.replaceState(null, '', location.pathname + location.hash)
      sincronizar()
    } catch (x) {
      setErro(x instanceof ErroConta ? x.message : 'Algo deu errado. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="tela-entrar">
      <h1 className="marca">Meta<span>Fit</span></h1>
      <p className="nota">Sua dieta, seus treinos e seu coach com IA, no iPhone e no computador.</p>
      <div className="opcoes">
        <button type="button" className={modo === 'entrar' ? 'sel' : ''} onClick={() => setModo('entrar')}>Entrar</button>
        <button type="button" className={modo === 'criar' ? 'sel' : ''} onClick={() => setModo('criar')}>Criar conta</button>
      </div>
      <form className="cartao" onSubmit={enviar}>
        {modo === 'criar' && e.perfis.length > 0 && (
          <label>Qual destes perfis deste aparelho é você?
            <select value={perfilId} onChange={(ev) => setPerfilId(ev.target.value)}>
              {e.perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              <option value="">Nenhum (vou criar um perfil novo)</option>
            </select>
          </label>
        )}
        {modo === 'criar' && (!e.perfis.length || !perfilId) && (
          <label>Seu nome<input value={nome} onChange={(ev) => setNome(ev.target.value)} autoComplete="name" required /></label>
        )}
        <label>E-mail<input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} autoComplete="email" inputMode="email" required /></label>
        <label>Senha{modo === 'criar' && ' (mínimo 6 caracteres)'}
          <input type="password" value={senha} onChange={(ev) => setSenha(ev.target.value)} autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} minLength={modo === 'criar' ? 6 : undefined} required />
        </label>
        {modo === 'criar' && !e.codigoIA && (
          <label>Código de convite (opcional)
            <input value={convite} onChange={(ev) => setConvite(ev.target.value.toUpperCase())} placeholder="ex.: K7PQ2M" />
            <span className="nota">Para entrar na casa de alguém (casal, família). Sem código, você começa a sua própria casa.</span>
          </label>
        )}
        {modo === 'criar' && e.codigoIA && <p className="nota">Seus dados deste aparelho e da casa vão junto para a conta.</p>}
        <button disabled={enviando}>{enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
        <Erro texto={erro} />
        {modo === 'entrar' && <p className="nota">Esqueceu a senha? Peça a quem administra o MetaFit para criar uma nova.</p>}
      </form>
    </div>
  )
}

/** Depois de entrar num aparelho: espera os dados da casa e descobre qual perfil é da pessoa. */
export function QuemSouEu({ aoCriarNovo }: { aoCriarNovo: () => void }) {
  const e = useEstado()
  const [erro, setErro] = useState<string>()
  const [esperou, setEsperou] = useState(false)
  useEffect(() => {
    sincronizar()
    const t = setTimeout(() => setEsperou(true), 6000)
    return () => clearTimeout(t)
  }, [])
  const donos = new Set(e.sessao?.casa?.membros.map((m) => m.perfilId))
  const semDono = e.perfis.filter((p) => !donos.has(p.id))

  if (!e.sincronizadoEm && !esperou) return <div className="tela-entrar"><p>Carregando sua conta…</p></div>
  if (!semDono.length) {
    setTimeout(aoCriarNovo, 0)
    return null
  }
  return (
    <div className="tela-entrar">
      <h2>Olá, {e.sessao?.usuario.nome.split(' ')[0]}!</h2>
      <p>Algum destes perfis da sua casa é você?</p>
      {semDono.map((p) => (
        <button key={p.id} className="sec" onClick={() => vincularPerfil(p.id).catch((x) => setErro((x as Error).message))}>Sou {p.nome}</button>
      ))}
      <button onClick={aoCriarNovo}>Nenhum, criar meu perfil</button>
      <Erro texto={erro} />
    </div>
  )
}
