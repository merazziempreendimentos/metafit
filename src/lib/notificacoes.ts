import { cabecalhoConta } from './conta'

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
export async function ativarNotificacoes(): Promise<string> {
  const s = suporteNotificacoes()
  if (!s.ok) throw new Error(s.motivo)
  const cab = cabecalhoConta()
  if (!cab) throw new Error('Entre na sua conta primeiro.')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Permissão negada. Libere em Ajustes → Notificações → MetaFit.')
  const { publicKey } = await (await fetch('/api/push', { headers: cab })).json()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(publicKey) }))
  const r = await fetch('/api/push', { method: 'POST', headers: cab, body: JSON.stringify({ subscription: sub.toJSON(), teste: true }) })
  if (!r.ok) throw new Error('Não consegui registrar no servidor. Tente de novo.')
  return 'Pronto! Você deve receber uma notificação de teste agora.'
}
