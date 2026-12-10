import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { FundoAnimado } from './FundoAnimado.tsx'
import { SessaoProvider } from './sessao.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessaoProvider>
      <FundoAnimado />
      <App />
    </SessaoProvider>
  </StrictMode>,
)
