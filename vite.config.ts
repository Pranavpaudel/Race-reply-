import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A relative base lets the built site be hosted from any folder.
export default defineConfig({ base: './', plugins: [react()] })
