import { BlueprintProvider, FocusStyleManager } from '@blueprintjs/core'
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'

import App from './App.tsx'
import ContextProvider from './Context.tsx'

import '@blueprintjs/core/lib/css/blueprint.css'
import './styles.css'

const primary = '#0080d4'
const primaryActive = '#006db4' // color-mix(in srgb, var(--primary), black 15%)
const danger = '#dc3545'

FocusStyleManager.onlyShowFocusOnTabs()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ContextProvider>
      <BlueprintProvider
        theme={{
          version: 1,
          colors: {
            primary: {
              background: {
                rest: { light: primary, dark: primary },
                hover: { light: primary, dark: primary },
                active: { light: primaryActive, dark: primaryActive },
              },
            },
            danger: {
              background: {
                rest: { light: danger, dark: danger },
                hover: { light: danger, dark: danger },
                active: { light: danger, dark: danger },
              },
            },
          },
        }}
      >
        <App />
      </BlueprintProvider>
    </ContextProvider>
  </StrictMode>,
)
