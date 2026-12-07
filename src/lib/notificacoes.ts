import { estadoAtual } from './store'

const instalado = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function suporteNotificacoes(): { ok: boolean; motivo?: string } {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, motivo: instalado() ? 'Este iPhone não suporta notificações de apps da web. Atualize o iOS para 16.4 ou mais novo.' : 'Abra o MetaFit pelo ícone da tela de início (não pelo Safari) para ativar as notificações.' }
  }
  return { ok: true }
}

export const permissaoAtual = () => ('Notification' in window ? Notification.permission : 'default')

function chaveParaBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const bin = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** Pede permissão, assina as notificações e registra no servidor para a pessoa. */
export async function ativarNotificacoes(pessoaId: string): Promise<string> {
  const s = suporteNotificacoes()
  if (!s.ok) throw new Error(s.motivo)
  const codigo = estadoAtual().codigoIA
  if (!codigo) throw new Error('Salve primeiro o código da casa (abaixo, em Código da casa e IA).')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Permissão negada. Libere em Ajustes → Notificações → MetaFit.')
  const cab = { 'content-type': 'application/json', 'x-metafit-codigo': codigo }
  const { publicKey } = await (await fetch('/api/push', { headers: cab })).json()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(publicKey) }))
  const r = await fetch('/api/push', { method: 'POST', headers: cab, body: JSON.stringify({ pessoaId, subscription: sub.toJSON(), teste: true }) })
  if (!r.ok) throw new Error('Não consegui registrar no servidor. Tente de novo.')
  return 'Pronto! Você deve receber uma notificação de teste agora.'
}
