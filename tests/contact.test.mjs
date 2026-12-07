import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { handleContact } from '../worker/contact.mjs';

const origin = 'https://virtualshop.me';
const form = { lang: 'fr', name: 'Test', email: 'test@example.org', message: 'Un <projet> à Tokyo.' };
function request(fields = form, headers = {}) {
  return new Request(origin + '/api/contact', {
    method: 'POST',
    headers: { Origin: origin, Accept: 'application/json', 'CF-Connecting-IP': '192.0.2.5', ...headers },
    body: new URLSearchParams(fields),
  });
}
function bindings(send) {
  return { EMAIL: { send }, CONTACT_LIMIT: { limit: async () => ({ success: true }) } };
}

test('cloud email is sent to the company and uses the visitor only for replies', async () => {
  let envelope;
  const env = bindings(async value => { envelope = value; return { messageId: 'local-fixture' }; });
  const response = await worker.fetch(request({ ...form, to: 'wrong@example.org' }), env);
  assert.equal((await response.json()).status, 'sent');
  assert.equal(envelope.to, 'info@virtualshop.me');
  assert.equal(envelope.replyTo, form.email);
  assert.match(envelope.from.email, /@notify\.virtualshop\.me$/);
  assert.match(envelope.html, /&lt;projet&gt;/);
  assert.match(envelope.text, /<projet>/);
});

test('a local preview accepts Japanese text without an email binding', async () => {
  const response = await handleContact(request({ ...form, lang: 'ja', message: '見積もりをお願いします。' }), {}, true);
  const result = await response.json();
  assert.equal(result.status, 'preview');
  assert.match(result.message, /プレビュー/);
});

test('the native form also returns a localized HTML result', async () => {
  const response = await handleContact(request(form, { Accept: 'text/html' }), {}, true);
  assert.match(response.headers.get('Content-Type'), /text\/html/);
  const html = await response.text();
  assert.match(html, /rel="stylesheet" href="\/contact-result\.css"/);
  assert.match(html, /src="\/media\/virtualshop-logo\.webp" alt="Virtualshop\.me"/);
  assert.match(html, /href="\/fr\/contact\/"/);
});

test('a rejection before the form body is read uses the page language', async () => {
  for (const lang of ['fr', 'en', 'ja']) {
    const tooLarge = new Request(`${origin}/api/contact?lang=${lang}`, {
      method: 'POST',
      headers: { Origin: origin, Accept: 'text/html' },
      body: new URLSearchParams({ message: 'x'.repeat(50_000) }),
    });
    const response = await handleContact(tooLarge, {}, true);
    assert.equal(response.status, 413);
    assert.ok((await response.text()).includes(`<html lang="${lang}">`));
  }
});

test('invalid values, a cross-site submission and oversized bodies cannot reach email', async () => {
  for (const [req, status] of [
    [request({ ...form, email: 'bad@' }), 422],
    [request({ ...form, name: 'one\ntwo' }), 422],
    [request({ ...form, website: 'bot' }), 400],
    [request(form, { Origin: 'https://example.org' }), 403],
    [request({ ...form, message: 'x'.repeat(50_000) }), 413],
    [request(form, { 'Content-Type': 'text/plain' }), 415],
  ]) assert.equal((await handleContact(req, {})).status, status);
});

test('rate limiting and provider errors never display a success message', async () => {
  const limited = await handleContact(request(), { CONTACT_LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '60');
  for (const send of [async () => { throw Error('upstream error'); }, async () => ({})]) {
    const response = await handleContact(request(), bindings(send));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).status, 'unavailable');
  }
});
