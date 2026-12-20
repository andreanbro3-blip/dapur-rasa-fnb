import serverless from 'serverless-http';
import { app } from '../../server/app.mjs';

export const handler = serverless(app);
