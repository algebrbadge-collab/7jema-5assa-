// Vercel serverless entry point: the whole Express API runs as one function.
// All /api/* requests are rewritten here (see vercel.json); Express routes them.
import app from '../backend/server.js';

export default app;
