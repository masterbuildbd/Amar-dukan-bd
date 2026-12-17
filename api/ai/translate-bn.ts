import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { readJsonBody, sendJson, type VercelLikeRequest, type VercelLikeResponse } from '../_utils';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const englishName = body.englishName;
  const category = body.category;
  if (typeof englishName !== 'string' || !englishName.trim() || englishName.length > 200) {
    sendJson(res, 400, { error: 'Provide a valid English product name (max 200 characters).' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    sendJson(res, 503, { error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `Translate this retail/wholesale product name used in a Bangladeshi shop into natural, clear Bengali suitable for POS receipts and product labels.
English product name: "${englishName.trim()}"
${typeof category === 'string' && category.trim() ? `Category: "${category.trim()}"` : ''}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a Bangladeshi retail localization expert. Return accurate, concise Bengali product names in Unicode Bangla script.',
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
    sendJson(res, 200, {
      nameBn: typeof parsed.nameBn === 'string' ? parsed.nameBn : '',
      transliterationNote: typeof parsed.transliterationNote === 'string' ? parsed.transliterationNote : '',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Translation request failed.';
    sendJson(res, 502, { error: message });
  }
}
