/* Notificações do ParFit (carregado pelo service worker gerado pelo vite-plugin-pwa). */
self.addEventListener('push', (event) => {
  let dados = { titulo: 'ParFit', corpo: '', url: '/' }
  try { dados = { ...dados, ...event.data.json() } } catch (e) { dados.corpo = event.data ? event.data.text() : '' }
  event.waitUntil(self.registration.showNotification(dados.titulo, { body: dados.corpo, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: dados.url }, ...(dados.tag ? { tag: dados.tag } : {}) }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
      for (const c of lista) if ('focus' in c) return c.focus()
      return self.clients.openWindow(url)
    }),
  )
})
