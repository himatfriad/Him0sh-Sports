import type { IncomingMessage, ServerResponse } from 'node:http';
import { getApiApp } from '../server.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const app = getApiApp();
  return app(
    req as unknown as Parameters<typeof app>[0],
    res as unknown as Parameters<typeof app>[1]
  );
}
