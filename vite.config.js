import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: `${root}index.html`,
        contact: `${root}contact/index.html`,
        about: `${root}about/index.html`,
        skills: `${root}skills/index.html`,
        startupSkills: `${root}startup-skills/index.html`,
        immersive3d: `${root}3d/index.html`,
        starterKit: `${root}starter-kit/index.html`,
        automationBuddy: `${root}automationbuddy/index.html`,
        agentify: `${root}agentify/index.html`,
        store: `${root}store/index.html`,
        storeGuide: `${root}store/shot-guide/index.html`,
        privacyPolicy: `${root}privacy-policy/index.html`,
        termsAndConditions: `${root}terms-and-conditions/index.html`,
      },
    },
  },
});
