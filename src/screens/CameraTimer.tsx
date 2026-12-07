import { useEffect, useRef, useState } from 'react'
import { reduzirFoto } from '../lib/store'

/**
 * Câmera em tela cheia com temporizador, para tirar as fotos de evolução sozinho:
 * apoie o celular, escolha 5 ou 10 segundos e se posicione.
 */
export function CameraTimer({ pose, aoCapturar, aoFechar }: { pose: string; aoCapturar: (url: string) => void; aoFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [frontal, setFrontal] = useState(false)
  const [segundos, setSegundos] = useState(10)
  const [contagem, setContagem] = useState<number>()
  const [erro, setErro] = useState<string>()

  useEffect(() => {
    let stream: MediaStream | undefined
    let cancelado = false
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: frontal ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false })
      .then((s) => {
        if (cancelado) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}) }
        setErro(undefined)
      })
      .catch(() => setErro('Não consegui abrir a câmera. Permita o acesso à câmera para o MetaFit nos Ajustes do iPhone, ou escolha uma foto da galeria.'))
    return () => { cancelado = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [frontal])

  useEffect(() => {
    if (contagem === undefined) return
    if (contagem === 0) { capturar(); return }
    bip(contagem <= 3 ? 880 : 660)
    const t = setTimeout(() => setContagem(contagem - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contagem])

  function capturar() {
    const v = video.current
    if (!v || !v.videoWidth) return
    bip(1320, 0.25)
    const escala = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * escala)
    c.height = Math.round(v.videoHeight * escala)
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
    setContagem(undefined)
    aoCapturar(c.toDataURL('image/jpeg', 0.8))
  }

  return (
    <div className="camera">
      <video ref={video} playsInline muted className={frontal ? 'espelho' : ''} />
      <div className="camera-topo">
        <button className="sec pequeno" onClick={aoFechar}>✕ Fechar</button>
        <b>Foto: {pose}</b>
        <button className="sec pequeno" disabled={contagem !== undefined} onClick={() => setFrontal(!frontal)}>🔄 {frontal ? 'Traseira' : 'Frontal'}</button>
      </div>
      {contagem !== undefined && contagem > 0 && <div className="contagem">{contagem}</div>}
      {erro && <p className="erro camera-erro">{erro}</p>}
      <div className="camera-base">
        {contagem === undefined ? (
          <>
            <div className="opcoes">
              {[3, 5, 10, 15].map((s) => <button key={s} className={segundos === s ? 'sel' : ''} onClick={() => setSegundos(s)}>{s}s</button>)}
            </div>
            <button disabled={!!erro} onClick={() => { desbloquearSom(); setContagem(segundos) }}>⏱️ Iniciar temporizador</button>
            <label className="botao-foto">🖼️ Escolher da galeria
              <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) aoCapturar(await reduzirFoto(f, 900, 0.8)) }} />
            </label>
          </>
        ) : <button className="sec" onClick={() => setContagem(undefined)}>Cancelar</button>}
      </div>
    </div>
  )
}

let audio: AudioContext | undefined
function desbloquearSom() {
  try { audio ??= new AudioContext(); audio.resume() } catch { /* sem som */ }
}
function bip(freq: number, dur = 0.12) {
  if (!audio) return
  const o = audio.createOscillator()
  const g = audio.createGain()
  o.frequency.value = freq
  g.gain.value = 0.2
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(audio.currentTime + dur)
}
