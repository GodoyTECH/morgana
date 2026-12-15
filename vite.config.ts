import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins:[react()],
  build:{
    target:'es2022',
    rollupOptions:{input:['index.html','app/gestao/index.html','app/zelador/index.html','app/limpeza/index.html','app/morador/index.html']}
  }
});
