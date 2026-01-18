import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'
import renderer from 'vite-plugin-electron-renderer'

export default defineConfig(async ({ mode }) => {
  const isWeb = mode === 'web'
  const plugins = [react()]

  if (!isWeb) {
    const electronPlugins = await electron({
      main: {
        entry: 'electron/main.ts',
      },
      preload: {
        input: 'electron/preload.ts',
      },
      renderer: {},
    })
    
    plugins.push(electronPlugins)
    plugins.push([renderer()])
  }

  return {
    base: './',
    plugins,
  }
})

