import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  chunkPages,
  extractPdfPages,
  extractTxtPages,
  generateChunkEmbeddings,
  generateGroundedAnswer,
  generateQueryEmbedding,
  type RetrievedChunkInput,
} from './server/rag.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  uid?: string;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per document
    files: 1,
  },
});

async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'Email verification is required before uploading or querying documents.',
      });
      return;
    }
    req.uid = decoded.uid;
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

function handleApiError(res: Response, error: unknown, fallbackMessage: string): void {
  const err = error as Error & { code?: string; status?: number };
  if (err?.code === 'MISSING_API_KEY') {
    res.status(503).json({
      error: err.message,
      code: 'MISSING_API_KEY',
    });
    return;
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    res.status(502).json({
      error: 'The AI service key is invalid or unauthorized. Please check Settings > Secrets.',
      code: 'AI_AUTH_ERROR',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'AI processing rate limit reached. Please wait a moment and try again.',
      code: 'RATE_LIMIT',
    });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: message || fallbackMessage });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post(
    '/api/documents/process',
    requireVerifiedAuth,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'File exceeds the 10 MB maximum upload limit.' });
            return;
          }
          res.status(400).json({ error: `Upload error: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: 'Failed to read uploaded file.' });
          return;
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'No file provided.' });
          return;
        }

        const originalName = file.originalname.trim();
        const lowerName = originalName.toLowerCase();
        const isPdf = lowerName.endsWith('.pdf') || file.mimetype === 'application/pdf';
        const isTxt =
          lowerName.endsWith('.txt') ||
          file.mimetype === 'text/plain' ||
          file.mimetype === 'text/markdown';

        if (!isPdf && !isTxt) {
          res.status(400).json({
            error: 'Unsupported file format. Only PDF (.pdf) and Plain Text (.txt) documents are supported.',
          });
          return;
        }

        if (file.size === 0) {
          res.status(400).json({ error: 'The uploaded file is empty (0 bytes).' });
          return;
        }

        const pages = isPdf
          ? await extractPdfPages(file.buffer)
          : extractTxtPages(file.buffer);

        const totalChars = pages.reduce((acc, p) => acc + p.text.length, 0);
        if (pages.length === 0 || totalChars < 10) {
          res.status(400).json({
            error:
              'No readable text could be extracted from this document. Empty documents or scanned image-only PDFs are not supported.',
          });
          return;
        }

        const chunks = chunkPages(pages);
        if (chunks.length === 0) {
          res.status(400).json({ error: 'Document produced zero indexable text chunks.' });
          return;
        }

        const embeddedChunks = await generateChunkEmbeddings(chunks);
        const rawTextPreview = pages
          .slice(0, 2)
          .map((p) => p.text)
          .join('\n\n')
          .slice(0, 750);

        res.json({
          fileType: isPdf ? 'pdf' : 'txt',
          pageCount: pages.length,
          chunkCount: embeddedChunks.length,
          rawTextPreview,
          chunks: embeddedChunks,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Document processing failed.';
        if (
          message.includes('Invalid PDF') ||
          message.includes('binary data') ||
          message.includes('Password')
        ) {
          res.status(400).json({ error: message });
          return;
        }
        handleApiError(res, error, 'Failed to process document.');
      }
    }
  );

  app.post('/api/embeddings/query', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { query } = req.body as { query?: unknown };
      if (typeof query !== 'string' || query.trim().length === 0 || query.length > 2000) {
        res.status(400).json({ error: 'Query must be a non-empty string under 2,000 characters.' });
        return;
      }
      const embedding = await generateQueryEmbedding(query.trim());
      res.json({ embedding });
    } catch (error) {
      handleApiError(res, error, 'Failed to generate search embedding.');
    }
  });

  app.post('/api/chat/answer', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { question, history, retrievedChunks } = req.body as {
        question?: unknown;
        history?: unknown;
        retrievedChunks?: unknown;
      };

      if (typeof question !== 'string' || question.trim().length === 0 || question.length > 2000) {
        res.status(400).json({ error: 'Question must be a non-empty string under 2,000 characters.' });
        return;
      }

      const safeHistory: Array<{ role: 'user' | 'assistant'; content: string }> = Array.isArray(history)
        ? history
            .filter(
              (item): item is { role: 'user' | 'assistant'; content: string } =>
                typeof item === 'object' &&
                item !== null &&
                ((item as { role?: unknown }).role === 'user' ||
                  (item as { role?: unknown }).role === 'assistant') &&
                typeof (item as { content?: unknown }).content === 'string'
            )
            .slice(-8)
        : [];

      const safeChunks: RetrievedChunkInput[] = Array.isArray(retrievedChunks)
        ? retrievedChunks
            .filter(
              (item): item is RetrievedChunkInput =>
                typeof item === 'object' &&
                item !== null &&
                typeof (item as { chunkId?: unknown }).chunkId === 'string' &&
                typeof (item as { documentId?: unknown }).documentId === 'string' &&
                typeof (item as { fileName?: unknown }).fileName === 'string' &&
                typeof (item as { pageNumber?: unknown }).pageNumber === 'number' &&
                typeof (item as { chunkText?: unknown }).chunkText === 'string' &&
                typeof (item as { score?: unknown }).score === 'number'
            )
            .slice(0, 8)
        : [];

      const result = await generateGroundedAnswer(question.trim(), safeHistory, safeChunks);
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Failed to generate AI response.');
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`DocuMind AI server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
