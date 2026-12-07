const destination = 'info@virtualshop.me';
const sender = 'contact@notify.virtualshop.me';
const bodyLimit = 48 * 1024;

const copy = {
  fr: {
    sent: 'Votre demande a été transmise à Virtualshop.me.',
    preview: 'Prévisualisation locale. Votre demande est valide. L’envoi par e-mail sera disponible sur le site publié.',
    invalid: 'Vérifiez votre nom, votre adresse e-mail et votre message.',
    rate_limited: 'Plusieurs demandes ont déjà été reçues. Veuillez réessayer dans une minute.',
    unavailable: 'Le service d’envoi est temporairement indisponible. Veuillez réessayer.',
    blocked: 'Veuillez utiliser le formulaire de contact de Virtualshop.me.',
    too_large: 'Le message est trop long. Veuillez le raccourcir.',
    method: 'Veuillez soumettre le formulaire de contact.', back: 'Revenir au contact',
  },
  en: {
    sent: 'Your enquiry has been sent to Virtualshop.me.',
    preview: 'Local preview. Your enquiry is valid. Email delivery will be available on the published site.',
    invalid: 'Please check your name, email address and message.',
    rate_limited: 'Several enquiries have already been received. Please try again in a minute.',
    unavailable: 'Email delivery is temporarily unavailable. Please try again.',
    blocked: 'Please use the contact form on Virtualshop.me.',
    too_large: 'Your message is too long. Please shorten it.',
    method: 'Please submit the contact form.', back: 'Back to contact',
  },
  ja: {
    sent: 'お問い合わせをVirtualshop.meに送信しました。',
    preview: 'ローカルプレビューです。入力内容を確認しました。メール送信はサイト公開後にご利用いただけます。',
    invalid: 'お名前、メールアドレス、お問い合わせ内容をご確認ください。',
    rate_limited: '短時間に複数のお問い合わせを受け付けました。1分ほど経ってからお試しください。',
    unavailable: '現在メールを送信できません。しばらくしてからもう一度お試しください。',
    blocked: 'Virtualshop.meのお問い合わせフォームをご利用ください。',
    too_large: 'お問い合わせ内容が長すぎます。短くしてから送信してください。',
    method: 'お問い合わせフォームから送信してください。', back: 'お問い合わせに戻る',
  },
};

function result(request, lang, status, httpStatus) {
  const message = copy[lang][status];
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (httpStatus === 429) headers['Retry-After'] = '60';
  if (httpStatus === 405) headers.Allow = 'POST';
  if (request.headers.get('Accept')?.includes('application/json')) {
    return Response.json({ status, message }, { status: httpStatus, headers });
  }
  headers['Content-Type'] = 'text/html; charset=utf-8';
  const page = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Virtualshop.me</title><link rel="icon" href="/media/virtualshop-mark.svg">
    <link rel="stylesheet" href="/contact-result.css"></head>
    <body><main><h1><img src="/media/virtualshop-logo.webp" alt="Virtualshop.me" width="650" height="144"></h1>
    <p>${message}</p><a href="/${lang}/contact/">${copy[lang].back}</a></main></body></html>`;
  return new Response(page, { status: httpStatus, headers });
}

// Limit bytes before decoding; a client need not supply a Content-Length.
async function readFields(request) {
  if (Number(request.headers.get('Content-Length')) > bodyLimit) return null;
  const reader = request.body?.getReader();
  if (!reader) return new URLSearchParams();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > bodyLimit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return new URLSearchParams(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export async function handleContact(request, env, preview = false) {
  const url = new URL(request.url);
  let lang = url.searchParams.get('lang') || 'en';
  if (!Object.hasOwn(copy, lang)) lang = 'en';
  const reply = (status, code) => result(request, lang, status, code);
  if (request.method !== 'POST') return reply('method', 405);
  if (request.headers.get('Origin') !== url.origin) return reply('blocked', 403);
  const mediaType = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/x-www-form-urlencoded') return reply('invalid', 415);

  const fields = await readFields(request);
  if (!fields) return reply('too_large', 413);
  if (Object.hasOwn(copy, fields.get('lang'))) lang = fields.get('lang');
  if (fields.get('website')) return reply('blocked', 400);
  const name = (fields.get('name') || '').trim();
  const email = (fields.get('email') || '').trim();
  const company = (fields.get('company') || '').trim();
  const message = (fields.get('message') || '').replace(/\r\n?/g, '\n').trim();
  const invalidEmail = !/^[^\s@<>,;:"\\()[\]]+@[^\s@<>,;:"\\()[\]]+\.[^\s@<>,;:"\\()[\]]+$/u.test(email);
  if (!name || name.length > 100 || company.length > 150 || invalidEmail || email.length > 254
      || /[\u0000-\u001f\u007f]/u.test(name + company + email) || !message || message.length > 3000) {
    return reply('invalid', 422);
  }
  if (preview) return reply('preview', 200);
  try {
    const key = request.headers.get('CF-Connecting-IP');
    if (!key) return reply('unavailable', 503);
    const limit = await env.CONTACT_LIMIT.limit({ key });
    if (!limit.success) return reply('rate_limited', 429);
    const lines = [name, email, company, '', message].join('\n');
    const response = await env.EMAIL.send({
      from: { email: sender, name: 'Virtualshop.me' },
      to: destination,
      replyTo: email,
      subject: 'Virtualshop.me — ' + ({ fr: 'Demande de démonstration', en: 'Demo enquiry', ja: 'デモのお問い合わせ' })[lang],
      text: lines,
      html: '<p>' + escapeHtml(lines).replace(/\n/g, '<br>') + '</p>',
    });
    if (!response?.messageId) return reply('unavailable', 503);
    return reply('sent', 200);
  } catch {
    return reply('unavailable', 503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/contact') return env.ASSETS.fetch(request);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return handleContact(request, env, local);
  },
};
