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
  compareDocumentsWithGemini,
  extractPdfPages,
  extractStructuredDataWithGemini,
  extractTxtPages,
  generateChunkEmbeddings,
  generateGroundedAnswer,
  generateQueryEmbedding,
  generateReportWithGemini,
  ocrImageWithGemini,
  ocrPdfWithGemini,
  type RetrievedChunkInput,
} from './server/rag.ts';
import {
  applyVerifiedWebhookUpgrade,
  assertAiQuota,
  assertUploadQuota,
  downgradeToFree,
  getEffectivePlan,
  getRollingDailyAnalytics,
  getStripeConfigurationStatus,
  getTodayAiCount,
  getUserRecord,
  markCheckoutPending,
  PLAN_CATALOG,
  recordUsageEvent,
  verifyStripeSignatureHeader,
  type PlanId,
} from './server/plans.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per file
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
        error: 'Email verification is required before accessing document features.',
      });
      return;
    }
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

function handleApiError(res: Response, error: unknown, fallbackMessage: string): void {
  const err = error as Error & { code?: string; status?: number };
  if (err?.code === 'MISSING_API_KEY') {
    res.status(503).json({ error: err.message, code: 'MISSING_API_KEY' });
    return;
  }
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: err.message });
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

  // Stripe Webhook MUST receive raw body BEFORE express.json()
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
      const signature = req.headers['stripe-signature'];
      const sigStr = Array.isArray(signature) ? signature[0] : signature;

      if (!webhookSecret) {
        res.status(503).json({
          error: 'STRIPE_WEBHOOK_SECRET is not configured on the server.',
        });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (!verifyStripeSignatureHeader(rawBody, sigStr, webhookSecret)) {
        res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
        return;
      }

      try {
        const event = JSON.parse(rawBody.toString('utf8')) as {
          id?: string;
          type?: string;
          data?: {
            object?: {
              customer?: string;
              metadata?: { uid?: string; planId?: string };
            };
          };
        };

        if (
          (event.type === 'checkout.session.completed' ||
            event.type === 'invoice.payment_succeeded') &&
          event.data?.object?.metadata?.uid
        ) {
          const targetPlan = event.data.object.metadata.planId;
          if (targetPlan === 'pro' || targetPlan === 'business') {
            applyVerifiedWebhookUpgrade({
              eventId: event.id || `evt_${Date.now()}`,
              uid: event.data.object.metadata.uid,
              planId: targetPlan,
              customerId: event.data.object.customer ?? null,
            });
          }
        }
        res.json({ received: true });
      } catch (err) {
        console.error('Webhook payload parse failed:', err);
        res.status(400).json({ error: 'Malformed webhook payload.' });
      }
    }
  );

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const stripeStatus = getStripeConfigurationStatus();
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      stripeConfigured: stripeStatus.configured,
    });
  });

  // Billing & Analytics Status
  app.get('/api/billing/status', requireVerifiedAuth, (req: AuthenticatedRequest, res: Response) => {
    const uid = req.uid!;
    const record = getUserRecord(uid);
    const activePlan = getEffectivePlan(uid);
    const stripeStatus = getStripeConfigurationStatus();

    res.json({
      plan: activePlan,
      subscriptionStatus: record.status,
      pendingPlanId: record.pendingPlanId,
      verifiedAt: record.verifiedAt,
      usedAiToday: getTodayAiCount(uid),
      totals: record.totals,
      dailyAnalytics: getRollingDailyAnalytics(uid, 14),
      plans: Object.values(PLAN_CATALOG),
      stripeConfigured: stripeStatus.configured,
      missingStripeEnv: stripeStatus.missingEnv,
    });
  });

  app.post('/api/billing/checkout', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.uid!;
      const { planId } = req.body as { planId?: unknown };
      if (planId !== 'pro' && planId !== 'business') {
        res.status(400).json({ error: 'Select a valid paid plan (pro or business).' });
        return;
      }

      const stripeStatus = getStripeConfigurationStatus();
      if (!stripeStatus.configured) {
        res.status(503).json({
          configured: false,
          missingEnv: stripeStatus.missingEnv,
          error:
            'Payment checkout is not yet active because Stripe secrets are not configured on the server. Add STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRO_PRICE_ID, and STRIPE_BUSINESS_PRICE_ID in Settings > Secrets. Plan status remains Free until a verified payment webhook confirms payment.',
        });
        return;
      }

      const stripeSecret = process.env.STRIPE_SECRET_KEY!.trim();
      const priceId =
        planId === 'pro'
          ? process.env.STRIPE_PRO_PRICE_ID!.trim()
          : process.env.STRIPE_BUSINESS_PRICE_ID!.trim();

      const appUrl =
        process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;

      const params = new URLSearchParams({
        mode: 'subscription',
        'line_items[0][price]': priceId,
        'line_items[0][quantity]': '1',
        success_url: `${appUrl}/#workspace`,
        cancel_url: `${appUrl}/#workspace`,
        'metadata[uid]': uid,
        'metadata[planId]': planId,
      });
      if (req.userEmail) {
        params.set('customer_email', req.userEmail);
      }

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const session = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };
      if (!stripeRes.ok || !session.id || !session.url) {
        res.status(502).json({
          error: session.error?.message || 'Failed to create Stripe checkout session.',
        });
        return;
      }

      markCheckoutPending(uid, planId as PlanId, session.id);
      res.json({
        checkoutUrl: session.url,
        sessionId: session.id,
        status: 'pending_webhook',
        message:
          'Checkout session created. Your subscription will upgrade automatically once the verified Stripe webhook confirms payment.',
      });
    } catch (error) {
      handleApiError(res, error, 'Failed to initiate billing checkout.');
    }
  });

  app.post('/api/billing/downgrade', requireVerifiedAuth, (req: AuthenticatedRequest, res: Response) => {
    const uid = req.uid!;
    const updated = downgradeToFree(uid);
    res.json({
      plan: PLAN_CATALOG[updated.planId],
      subscriptionStatus: updated.status,
    });
  });

  // Document Ingestion + Automatic/Manual OCR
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
        const uid = req.uid!;
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'No file provided.' });
          return;
        }

        const currentDocCount = Number(req.body?.currentDocCount ?? 0);
        const currentBytesUsed = Number(req.body?.currentBytesUsed ?? 0);
        const forceOcr = req.body?.forceOcr === 'true';

        assertUploadQuota(
          uid,
          Number.isFinite(currentDocCount) ? currentDocCount : 0,
          Number.isFinite(currentBytesUsed) ? currentBytesUsed : 0,
          file.size
        );

        const originalName = file.originalname.trim();
        const lowerName = originalName.toLowerCase();

        const isPdf = lowerName.endsWith('.pdf') || file.mimetype === 'application/pdf';
        const isTxt =
          lowerName.endsWith('.txt') ||
          file.mimetype === 'text/plain' ||
          file.mimetype === 'text/markdown';
        const isPng = lowerName.endsWith('.png') || file.mimetype === 'image/png';
        const isJpg =
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg') ||
          file.mimetype === 'image/jpeg';
        const isWebp = lowerName.endsWith('.webp') || file.mimetype === 'image/webp';

        if (!isPdf && !isTxt && !isPng && !isJpg && !isWebp) {
          res.status(400).json({
            error:
              'Unsupported format. Supported formats: PDF (.pdf), Plain Text (.txt), and scanned document images (.png, .jpg, .jpeg, .webp).',
          });
          return;
        }

        if (file.size === 0) {
          res.status(400).json({ error: 'The uploaded file is empty (0 bytes).' });
          return;
        }

        const plan = getEffectivePlan(uid);
        let pages: Array<{ pageNumber: number; text: string }> = [];
        let ocrApplied = false;
        let detectedFileType: 'pdf' | 'txt' | 'png' | 'jpg' | 'jpeg' | 'webp' = 'txt';

        if (isTxt) {
          detectedFileType = 'txt';
          pages = extractTxtPages(file.buffer);
        } else if (isPng || isJpg || isWebp) {
          detectedFileType = isPng ? 'png' : isWebp ? 'webp' : lowerName.endsWith('.jpeg') ? 'jpeg' : 'jpg';
          const mimeType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
          ocrApplied = true;
          pages = await ocrImageWithGemini(file.buffer, mimeType);
        } else {
          detectedFileType = 'pdf';
          const extracted = await extractPdfPages(file.buffer);
          const embeddedChars = extracted.pages.reduce((acc, p) => acc + p.text.length, 0);

          if (!forceOcr && embeddedChars >= 25) {
            pages = extracted.pages;
          } else {
            // Scanned or image-based PDF -> run Gemini Vision OCR
            if (extracted.totalPdfPages > plan.ocrMaxPages) {
              res.status(400).json({
                error: `This scanned PDF has ${extracted.totalPdfPages} pages, which exceeds your ${plan.name} plan OCR limit of ${plan.ocrMaxPages} pages per document.`,
              });
              return;
            }
            ocrApplied = true;
            pages = await ocrPdfWithGemini(file.buffer, plan.ocrMaxPages);
          }
        }

        const totalChars = pages.reduce((acc, p) => acc + p.text.length, 0);
        if (pages.length === 0 || totalChars < 10) {
          res.status(400).json({
            error: ocrApplied
              ? 'OCR processing could not detect readable text in this scan or image. Ensure the scan is legible and contains text.'
              : 'No readable text could be extracted from this document.',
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

        recordUsageEvent(uid, 'uploads');
        if (ocrApplied) {
          recordUsageEvent(uid, 'ocrRuns');
        }

        res.json({
          fileType: detectedFileType,
          pageCount: pages.length,
          chunkCount: embeddedChunks.length,
          ocrApplied,
          processingMethod: ocrApplied ? 'ocr' : 'text',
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

  // Query Embedding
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

  // Grounded Multi-Document Chat Answer
  app.post('/api/chat/answer', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.uid!;
      assertAiQuota(uid);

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
            .slice(0, 12)
        : [];

      const result = await generateGroundedAnswer(question.trim(), safeHistory, safeChunks);
      recordUsageEvent(uid, 'aiQueries');
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Failed to generate AI response.');
    }
  });

  // Document Comparison
  app.post('/api/documents/compare', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.uid!;
      assertAiQuota(uid);

      const { docAName, docAChunks, docBName, docBChunks } = req.body as {
        docAName?: string;
        docAChunks?: Array<{ pageNumber: number; chunkText: string }>;
        docBName?: string;
        docBChunks?: Array<{ pageNumber: number; chunkText: string }>;
      };

      if (
        !docAName ||
        !docBName ||
        !Array.isArray(docAChunks) ||
        !Array.isArray(docBChunks) ||
        docAChunks.length === 0 ||
        docBChunks.length === 0
      ) {
        res.status(400).json({
          error: 'Both documents must be indexed and contain readable text to run a comparison.',
        });
        return;
      }

      const result = await compareDocumentsWithGemini({
        docAName: String(docAName).slice(0, 200),
        docAChunks: docAChunks.slice(0, 50),
        docBName: String(docBName).slice(0, 200),
        docBChunks: docBChunks.slice(0, 50),
      });

      recordUsageEvent(uid, 'comparisons');
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Failed to compare documents.');
    }
  });

  // Advanced Structured Extraction
  app.post('/api/documents/extract', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.uid!;
      assertAiQuota(uid);

      const { documentName, chunks } = req.body as {
        documentName?: string;
        chunks?: Array<{ pageNumber: number; chunkText: string }>;
      };

      if (!documentName || !Array.isArray(chunks) || chunks.length === 0) {
        res.status(400).json({ error: 'Selected document has no indexed chunks for extraction.' });
        return;
      }

      const result = await extractStructuredDataWithGemini({
        documentName: String(documentName).slice(0, 200),
        chunks: chunks.slice(0, 60),
      });

      recordUsageEvent(uid, 'extractions');
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Failed to extract structured data.');
    }
  });

  // AI Report Generation
  app.post('/api/reports/generate', requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.uid!;
      assertAiQuota(uid);

      const { template, focusTopic, chunks } = req.body as {
        template?: 'executive_summary' | 'key_findings' | 'action_items' | 'audit_brief';
        focusTopic?: string;
        chunks?: Array<{
          chunkId: string;
          documentId: string;
          fileName: string;
          pageNumber: number;
          chunkText: string;
        }>;
      };

      if (!Array.isArray(chunks) || chunks.length === 0) {
        res.status(400).json({
          error: 'At least one indexed document with content is required to generate a report.',
        });
        return;
      }

      const validTemplates = ['executive_summary', 'key_findings', 'action_items', 'audit_brief'] as const;
      const safeTemplate = validTemplates.includes(template as (typeof validTemplates)[number])
        ? (template as (typeof validTemplates)[number])
        : 'executive_summary';

      const report = await generateReportWithGemini({
        template: safeTemplate,
        focusTopic: typeof focusTopic === 'string' ? focusTopic.trim().slice(0, 300) : undefined,
        chunks: chunks.slice(0, 65),
      });

      recordUsageEvent(uid, 'reports');
      res.json(report);
    } catch (error) {
      handleApiError(res, error, 'Failed to generate AI report.');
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
