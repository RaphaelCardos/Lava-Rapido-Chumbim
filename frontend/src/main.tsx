import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/archivo/800-italic.css'
import '@fontsource/archivo/900-italic.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import './index.css'
import App from './App.tsx'
import { FundoAnimado } from './FundoAnimado.tsx'
import { ligarMovimentos } from './movimento.ts'
import { SessaoProvider } from './sessao.tsx'

ligarMovimentos()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessaoProvider>
      <FundoAnimado />
      <App />
    </SessaoProvider>
  </StrictMode>,
)
