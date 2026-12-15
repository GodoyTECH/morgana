import express from 'express';
import { createServer } from 'vite';
import { app } from './app.mjs';

export async function startServer() {
  const port=Number(process.env.PORT||3000);
  const server=express();
  server.disable('x-powered-by');
  server.use(app);
  if(process.env.SERVE_BUILD==='1') {
    server.use(express.static('dist'));
    server.get(/^\/app\/(gestao|zelador|limpeza|morador)(?:\/.*)?$/,(req,res)=>res.sendFile('app/'+req.params[0]+'/index.html',{root:'dist'}));
    server.get(/.*/,(_req,res)=>res.sendFile('index.html',{root:'dist'}));
  } else {
    const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'spa'});
    server.use((req,_res,next)=>{
      const entry=/^\/app\/(gestao|zelador|limpeza|morador)(?:\/|$)/.exec(req.path);
      if(entry && req.method==='GET' && req.accepts('html'))req.url='/app/'+entry[1]+'/index.html';
      next();
    });
    server.use(vite.middlewares);
  }
  const listener=server.listen(port,'0.0.0.0',()=>console.log('Morgana Kitnets na porta '+port));
  return listener;
}
if(process.argv[1]?.endsWith('/local.mjs')) await startServer();
