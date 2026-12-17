import { sendJson, type VercelLikeRequest, type VercelLikeResponse } from './_utils';

export default function handler(_req: VercelLikeRequest, res: VercelLikeResponse): void {
  sendJson(res, 200, { ok: true });
}
