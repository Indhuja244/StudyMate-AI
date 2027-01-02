import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { CONFIG } from './server/config.ts';
import { chatRouter } from './server/routes/chat.ts';
import { pdfRouter } from './server/routes/pdf.ts';
import { notesRouter, quizRouter } from './server/routes/studyTools.ts';
import { plannerRouter } from './server/routes/planner.ts';

function gzipJsonMiddleware(req: Request, res: Response, next: NextFunction) {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!/\bgzip\b/i.test(acceptEncoding)) {
    next();
    return;
  }

  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    const jsonString = JSON.stringify(body);
    if (jsonString.length < 1024 || res.headersSent) {
      return origJson(body);
    }
    zlib.gzip(Buffer.from(jsonString, 'utf8'), (err, compressed) => {
      if (err || res.headersSent) {
        if (!res.headersSent) origJson(body);
        return;
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', String(compressed.length));
      res.end(compressed);
    });
    return res;
  }) as Response['json'];

  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', gzipJsonMiddleware);

  // API Routes
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'StudyMate AI',
      geminiConfigured: Boolean(CONFIG.geminiApiKey),
      model: CONFIG.geminiModel,
    });
  });

  app.use('/api/chat', chatRouter);
  app.use('/api/pdf', pdfRouter);
  app.use('/api/quiz', quizRouter);
  app.use('/api/notes', notesRouter);
  app.use('/api/planner', plannerRouter);

  // Unknown API route handler
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend middleware / static production build
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = CONFIG.nodeEnv === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use(
    (err: Error, _req: Request, res: Response, _next: NextFunction) => {
      console.error('[server] unhandled error:', err.message);
      if (res.headersSent) return;
      res.status(500).json({ error: 'Internal server error.' });
    }
  );

  app.listen(CONFIG.port, '0.0.0.0', () => {
    console.log(
      `StudyMate AI server running on http://localhost:${CONFIG.port} (${isProd ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyMate AI server:', err);
  process.exit(1);
});
