import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ChatBot from './components/ChatBot'
import './styles.css'
import './redesign.css'
import './dark.css'
createRoot(document.getElementById('root')!).render(
  <StrictMode><App /><ChatBot /></StrictMode>,
)
