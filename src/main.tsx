import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App.tsx'
import './ui/styles.css'

// Browsers keep a separate closet for each address, so always use the same one.
if (location.hostname === 'localhost') location.replace(location.href.replace('//localhost', '//127.0.0.1'))
else createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
