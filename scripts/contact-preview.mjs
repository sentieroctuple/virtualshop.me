import { Readable } from 'node:stream';
import { handleContact } from '../worker/contact.mjs';

// Use the Worker validation during Astro development without transmitting
// or retaining preview enquiries.
function install(server) {
  server.middlewares.use(async (incoming, outgoing, next) => {
    const url = new URL(incoming.url || '/', 'http://' + (incoming.headers.host || 'localhost'));
    if (url.pathname !== '/api/contact') return next();
    try {
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        body: incoming.method === 'POST' ? Readable.toWeb(incoming) : undefined,
        duplex: 'half',
      });
      const response = await handleContact(request, {}, true);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    } catch (error) {
      next(error);
    }
  });
}

export const contactPreview = {
  name: 'virtualshop-contact-preview',
  configureServer: install,
};
