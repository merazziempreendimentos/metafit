import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { iniciarSincronizacao } from './lib/sync'
import { NO_CLAUDE } from './lib/claude'
import { iniciarNuvem } from './lib/nuvem'
import { iniciarTarefas } from './lib/ia'

if (NO_CLAUDE) {
  // Dentro do Claude não há janelas de confirmação/alerta: confirma direto.
  window.confirm = () => true
  window.alert = (m?: unknown) => console.warn(m)
  iniciarNuvem()
} else {
  iniciarSincronizacao()
  iniciarTarefas()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
