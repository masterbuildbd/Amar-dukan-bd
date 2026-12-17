import { readJsonBody, sendJson, type VercelLikeRequest, type VercelLikeResponse } from '../_utils';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const mobile = body.mobile;
  const message = body.message;
  if (typeof mobile !== 'string' || !mobile.trim() || mobile.length > 32) {
    sendJson(res, 400, { error: 'Valid mobile number is required.' });
    return;
  }
  if (typeof message !== 'string' || !message.trim() || message.length > 640) {
    sendJson(res, 400, { error: 'SMS message must be between 1 and 640 characters.' });
    return;
  }

  const gatewayUrl = process.env.SMS_GATEWAY_URL?.trim();
  const gatewayKey = process.env.SMS_GATEWAY_API_KEY?.trim();
  const senderId = process.env.SMS_SENDER_ID?.trim() || 'DokanOS';

  if (gatewayUrl && gatewayKey) {
    try {
      const url = new URL(gatewayUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        sendJson(res, 400, { error: 'Invalid SMS gateway protocol.' });
        return;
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
        sendJson(res, 502, { error: `SMS gateway responded with status ${response.status}` });
        return;
      }
      sendJson(res, 200, { status: 'sent', mode: 'gateway', sentAt: new Date().toISOString() });
      return;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'SMS gateway error';
      sendJson(res, 502, { error: errMsg });
      return;
    }
  }

  sendJson(res, 200, {
    status: 'logged_sandbox',
    mode: 'sandbox',
    sentAt: new Date().toISOString(),
    note: 'Logged in shop SMS ledger. Configure SMS_GATEWAY_URL & SMS_GATEWAY_API_KEY in environment variables to enable live carrier dispatch.',
  });
}
