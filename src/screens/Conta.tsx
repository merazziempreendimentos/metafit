import { useState } from 'react'
import { adminSenha, adminUsuarios, atualizarConta, entrarNaCasa, excluirConta, gerarConvite, sair, trocarSenha } from '../lib/conta'
import { useEstado } from '../lib/store'
import { Erro } from './comum'

/** Conta, casa (convite) e administração, no fim da aba Perfil. */
export function ContaCartao() {
  const e = useEstado()
  const s = e.sessao
  const [erro, setErro] = useState<string>()
  const [ok, setOk] = useState<string>()
  const [codigo, setCodigo] = useState('')
  const [senhaAtual, setSenhaAtual] = useState('')
  const [senhaNova, setSenhaNova] = useState('')
  const [usuarios, setUsuarios] = useState<{ nome: string; email: string; criadoEm: number; admin: boolean }[]>()
  const [admEmail, setAdmEmail] = useState('')
  const [admSenha, setAdmSenha] = useState('')
  const [senhaExcluir, setSenhaExcluir] = useState('')
  if (!s) return null

  const tentar = (f: () => Promise<unknown>, msg?: string) => async () => {
    setErro(undefined); setOk(undefined)
    try { await f(); if (msg) setOk(msg) } catch (x) { setErro((x as Error).message) }
  }
  const linkConvite = s.casa?.convite ? `${location.origin}/?convite=${s.casa.convite}` : undefined

  return (
    <>
      <div className="cartao">
        <h3>👤 Sua conta</h3>
        <p>{s.usuario.nome} · <span className="nota">{s.usuario.email}</span>{s.usuario.admin && <span className="selo"> admin</span>}</p>
        <p className="nota">Entre com este e-mail e senha no iPhone ou no computador: os dados aparecem nos dois. As fotos ficam só no aparelho em que foram tiradas.</p>
        <details>
          <summary>Trocar senha</summary>
          <label>Senha atual<input type="password" value={senhaAtual} onChange={(ev) => setSenhaAtual(ev.target.value)} autoComplete="current-password" /></label>
          <label>Nova senha<input type="password" value={senhaNova} onChange={(ev) => setSenhaNova(ev.target.value)} autoComplete="new-password" minLength={6} /></label>
          <button onClick={tentar(async () => { await trocarSenha(senhaAtual, senhaNova); setSenhaAtual(''); setSenhaNova('') }, 'Senha trocada ✓')}>Salvar nova senha</button>
        </details>
        <details>
          <summary>Excluir minha conta</summary>
          <p className="nota">Apaga sua conta e seus dados do servidor. Não dá para desfazer.</p>
          <label>Digite sua senha para confirmar<input type="password" value={senhaExcluir} onChange={(ev) => setSenhaExcluir(ev.target.value)} autoComplete="current-password" /></label>
          <button className="sec" onClick={tentar(async () => { if (confirm('Excluir sua conta e todos os seus dados? Não dá para desfazer.')) await excluirConta(senhaExcluir) })}>Excluir conta para sempre</button>
        </details>
        <button className="sec" onClick={() => { if (confirm('Sair da conta neste aparelho? Os dados continuam salvos na conta, mas as fotos deste aparelho serão apagadas.')) sair() }}>Sair da conta</button>
      </div>

      <div className="cartao">
        <h3>🏠 Sua casa</h3>
        <p className="nota">Quem está na mesma casa acompanha um ao outro e divide o cardápio e a lista de mercado.</p>
        <p>{s.casa?.membros.map((m) => m.nome).join(', ') || 'Só você, por enquanto.'}</p>
        {linkConvite ? (
          <>
            <p className="nota">Código de convite:</p>
            <p className="codigo-convite">{s.casa?.convite}</p>
            <div className="opcoes">
              <button onClick={tentar(async () => {
                if (navigator.share) await navigator.share({ title: 'MetaFit', text: 'Entra na nossa casa no MetaFit:', url: linkConvite })
                else { await navigator.clipboard.writeText(linkConvite); setOk('Link copiado ✓') }
              })}>Compartilhar convite</button>
            </div>
          </>
        ) : (
          <button onClick={tentar(gerarConvite)}>Convidar alguém para a casa</button>
        )}
        <details>
          <summary>Entrar na casa de outra pessoa</summary>
          <label>Código de convite<input value={codigo} onChange={(ev) => setCodigo(ev.target.value.toUpperCase())} placeholder="ex.: K7PQ2M" /></label>
          <button onClick={tentar(async () => { await entrarNaCasa(codigo); setCodigo('') }, 'Pronto, você entrou na casa ✓')}>Entrar na casa</button>
        </details>
        <button className="sec" onClick={tentar(atualizarConta)}>Atualizar</button>
      </div>

      {s.usuario.admin && (
        <div className="cartao">
          <h3>🛠️ Administração</h3>
          <button className="sec" onClick={tentar(async () => setUsuarios(await adminUsuarios()))}>Ver contas</button>
          {usuarios && <ul>{usuarios.map((u) => <li key={u.email}>{u.nome} · <span className="nota">{u.email} · {new Date(u.criadoEm).toLocaleDateString('pt-BR')}</span></li>)}</ul>}
          <details>
            <summary>Criar nova senha para alguém que esqueceu</summary>
            <label>E-mail da pessoa<input type="email" value={admEmail} onChange={(ev) => setAdmEmail(ev.target.value)} /></label>
            <label>Nova senha (passe para a pessoa)<input value={admSenha} onChange={(ev) => setAdmSenha(ev.target.value)} minLength={6} /></label>
            <button onClick={tentar(async () => { await adminSenha(admEmail, admSenha); setAdmSenha('') }, 'Senha alterada ✓')}>Salvar</button>
          </details>
        </div>
      )}
      {ok && <p>✅ {ok}</p>}
      <Erro texto={erro} />
    </>
  )
}
