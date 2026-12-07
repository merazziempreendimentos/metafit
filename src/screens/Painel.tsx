import { useState } from 'react'
import { acoes, diaDe, useEstado } from '../lib/store'
import { gastoTotal, gastoTreino, gorduraMarinha, idade, imc, macros, metaAguaMl, metaCalorica, METS, semanasEstimadas, tmb } from '../lib/calc'
import type { Perfil } from '../lib/types'

export function Painel({ perfil, aoEditar }: { perfil: Perfil; aoEditar: () => void }) {
  const e = useEstado()
  const dia = diaDe(e, perfil.id)
  const [peso, setPeso] = useState('')
  const meta = metaCalorica(perfil)
  const mac = macros(perfil, meta.kcal)
  const agua = metaAguaMl(perfil)
  const bf = gorduraMarinha(perfil)
  const sem = perfil.metas?.pesoAlvo ? semanasEstimadas(perfil.pesoKg, perfil.metas.pesoAlvo, meta.deficitDia) : undefined
  const tr = perfil.treinos
  const metMedio = tr?.modalidades.length ? tr.modalidades.reduce((s, m) => s + (METS[m] ?? 5), 0) / tr.modalidades.length : 5
  const kcalTreino = tr ? gastoTreino(perfil.pesoKg, tr.minutosPorTreino, metMedio) : 0
  const pctAgua = Math.min(100, Math.round((dia.aguaMl / agua) * 100))

  function registrarPeso() {
    const v = Number(peso.replace(',', '.'))
    if (!v) return
    acoes.atualizarDia(perfil.id, (d) => ({ ...d, pesoKg: v }))
    acoes.salvarPerfil({ ...perfil, pesoKg: v })
    setPeso('')
  }

  return (
    <div className="tela">
      <header className="topo">
        <div>
          <h1>Olá, {perfil.nome.split(' ')[0]}!</h1>
          <p className="nota">{idade(perfil.nascimento)} anos · {perfil.alturaCm} cm · {perfil.pesoKg} kg</p>
        </div>
        <button className="sec" onClick={aoEditar}>Editar</button>
      </header>

      <div className="cartao destaque">
        <h3>Meta diária</h3>
        <p className="grande">{meta.kcal} kcal</p>
        <p>Proteína {mac.proteina} g · Carbo {mac.carbo} g · Gordura {mac.gordura} g</p>
        {meta.aviso && <p className="aviso">⚠️ {meta.aviso}</p>}
      </div>

      <div className="cartao">
        <h3>💧 Água hoje</h3>
        <div className="barra"><div style={{ width: `${pctAgua}%` }} /></div>
        <p>{dia.aguaMl} ml de {agua} ml</p>
        <div className="opcoes">
          {[200, 300, 500].map((ml) => (
            <button key={ml} onClick={() => acoes.atualizarDia(perfil.id, (d) => ({ ...d, aguaMl: d.aguaMl + ml }))}>+{ml} ml</button>
          ))}
          <button className="sec" onClick={() => acoes.atualizarDia(perfil.id, (d) => ({ ...d, aguaMl: Math.max(0, d.aguaMl - 200) }))}>Desfazer</button>
        </div>
      </div>

      <div className="cartao">
        <h3>⚖️ Peso de hoje</h3>
        {dia.pesoKg ? <p>Registrado: {dia.pesoKg} kg ✅</p> : (
          <div className="linha">
            <input inputMode="decimal" placeholder="kg" value={peso} onChange={(ev) => setPeso(ev.target.value)} />
            <button onClick={registrarPeso}>Salvar</button>
          </div>
        )}
      </div>

      <div className="cartao">
        <h3>📊 Seus números</h3>
        <ul className="numeros">
          <li><span>Metabolismo basal</span><b>{tmb(perfil)} kcal</b></li>
          <li><span>Gasto total estimado</span><b>{gastoTotal(perfil)} kcal/dia</b></li>
          {tr && <li><span>Gasto por treino</span><b>~{kcalTreino} kcal</b></li>}
          <li><span>IMC</span><b>{imc(perfil)}</b></li>
          {bf !== undefined && <li><span>Gordura (fita)</span><b>{bf}%</b></li>}
          {sem && <li><span>Prazo estimado p/ meta</span><b>{sem} semanas</b></li>}
        </ul>
      </div>

      <p className="nota">Em breve: cardápio semanal, lista de mercado, foto do prato e da nota fiscal, treinos e relatório mensal.</p>
    </div>
  )
}
