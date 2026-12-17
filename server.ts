import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '2mb' }));

// Lazy Gemini client initialized on server only
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/hash-password', (req, res) => {
  const { password } = req.body ?? {};
  if (typeof password !== 'string' || password.length < 4 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 4 and 128 characters.' });
  }
  const hash = hashPasswordScrypt(password);
  return res.json({ hash });
});

app.post('/api/auth/verify-password', (req, res) => {
  const { password, hash } = req.body ?? {};
  if (typeof password !== 'string' || typeof hash !== 'string' || password.length > 128 || hash.length > 256) {
    return res.status(400).json({ error: 'Invalid credentials payload.' });
  }
  const valid = verifyPasswordScrypt(password, hash);
  return res.json({ valid });
});

app.post('/api/ai/translate-bn', async (req, res) => {
  const { englishName, category } = req.body ?? {};
  if (typeof englishName !== 'string' || !englishName.trim() || englishName.length > 200) {
    return res.status(400).json({ error: 'Provide a valid English product name (max 200 characters).' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
  }

  try {
    const prompt = `Translate this retail/wholesale product name used in a Bangladeshi shop into natural, clear Bengali suitable for POS receipts and product labels.
English product name: "${englishName.trim()}"
${typeof category === 'string' && category.trim() ? `Category: "${category.trim()}"` : ''}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: 'You are a Bangladeshi retail localization expert. Return accurate, concise Bengali product names in Unicode Bangla script.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nameBn: {
              type: Type.STRING,
              description: 'Natural Bengali product name for Bangladeshi retail receipts.',
            },
            transliterationNote: {
              type: Type.STRING,
              description: 'Brief note or alternate local Bangladeshi market name.',
            },
          },
          required: ['nameBn'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json({
      nameBn: typeof parsed.nameBn === 'string' ? parsed.nameBn : '',
      transliterationNote: typeof parsed.transliterationNote === 'string' ? parsed.transliterationNote : '',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Translation request failed.';
    return res.status(502).json({ error: message });
  }
});

app.post('/api/sms/send', async (req, res) => {
  const { mobile, message } = req.body ?? {};
  if (typeof mobile !== 'string' || !mobile.trim() || mobile.length > 32) {
    return res.status(400).json({ error: 'Valid mobile number is required.' });
  }
  if (typeof message !== 'string' || !message.trim() || message.length > 640) {
    return res.status(400).json({ error: 'SMS message must be between 1 and 640 characters.' });
  }

  const gatewayUrl = process.env.SMS_GATEWAY_URL?.trim();
  const gatewayKey = process.env.SMS_GATEWAY_API_KEY?.trim();
  const senderId = process.env.SMS_SENDER_ID?.trim() || 'DokanOS';

  if (gatewayUrl && gatewayKey) {
    try {
      const url = new URL(gatewayUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        return res.status(400).json({ error: 'Invalid SMS gateway protocol.' });
      }
      const response = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gatewayKey}`,
        },
        body: JSON.stringify({
          to: mobile.trim(),
          sender_id: senderId,
          message: message.trim(),
        }),
      });
      if (!response.ok) {
        return res.status(502).json({ error: `SMS gateway responded with status ${response.status}` });
      }
      return res.json({ status: 'sent', mode: 'gateway', sentAt: new Date().toISOString() });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'SMS gateway error';
      return res.status(502).json({ error: errMsg });
    }
  }

  return res.json({
    status: 'logged_sandbox',
    mode: 'sandbox',
    sentAt: new Date().toISOString(),
    note: 'Logged in shop SMS ledger. Configure SMS_GATEWAY_URL & SMS_GATEWAY_API_KEY in Secrets to enable live carrier dispatch.',
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DokanOS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
