import { useState } from 'react'
import { acoes, dadosDe, hojeISO, useEstado } from '../lib/store'
import { gastoTotal, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica, semanasEstimadas, tmb } from '../lib/calc'
import { contextoPerfil, pedirIA } from '../lib/ia'
import { DICAS_FOTOS } from '../lib/medidas'
import type { AvaliacaoCorpo, FotoRegistro, Perfil as TPerfil } from '../lib/types'
import { BotaoFoto, Carregando, Erro, useIA } from './comum'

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

      <div className="cartao">
        <h3>📷 Fotos de evolução e gordura corporal</h3>
        <p className="nota">{ultimasFotos ? `Últimas fotos: ${new Date(ultimasFotos.data + 'T12:00').toLocaleDateString('pt-BR')}. ` : ''}Repita a cada 14 dias.</p>
        <details><summary>Como tirar as fotos</summary><ul>{DICAS_FOTOS.map((x) => <li key={x}>{x}</li>)}</ul></details>
        <div className="fotos">
          {(['frente', 'lado', 'costas'] as const).map((l) => (
            <BotaoFoto key={l} className="foto" max={900} rotulo={fotos[l] ? <img src={fotos[l]} alt={l} /> : <span>📷 {l}</span>} aoEscolher={(u) => setFotos((f) => ({ ...f, [l]: u }))} />
          ))}
        </div>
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

      <div className="cartao">
        <h3>🔑 Configurar IA</h3>
        <p className="nota">Digite o código de acesso do MetaFit (o mesmo nos dois celulares).</p>
        <div className="linha">
          <input type="password" value={codigo} onChange={(ev) => setCodigo(ev.target.value)} placeholder="código" />
          <button onClick={() => acoes.setCodigoIA(codigo)}>{e.codigoIA && e.codigoIA === codigo.trim() ? 'Salvo ✓' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  )
}
