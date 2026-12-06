import serverless from 'serverless-http';
import { app } from '../app.mjs';

export const handler=serverless(app,{basePath:'/.netlify/functions/api',request:{morganaHosted:true},binary:['image/*']});
