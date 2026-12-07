export interface TourProduct {
  name: string;
  language: string;
  sku: string;
  image: string;
  description?: string;
}

interface Placement { refid: string; ath: number; atv: number }
export interface ProductManifest {
  products: Record<string, TourProduct>;
  scenes: Record<string, Placement[]>;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export async function fetchProductManifest(signal: AbortSignal, language: string): Promise<ProductManifest> {
  const response = await fetch('/tour/products.json', { signal });
  if (!response.ok) throw new Error('Product manifest unavailable');
  const data: unknown = await response.json();
  if (!record(data) || !record(data.products) || !record(data.scenes)) throw new Error('Invalid product manifest');

  const products: ProductManifest['products'] = Object.create(null);
  for (const [refid, info] of Object.entries(data.products)) {
    if (!record(info) || typeof info.name !== 'string' || !info.name.trim() ||
        typeof info.sku !== 'string' || typeof info.image !== 'string') continue;
    if (!info.image.trim()) continue;
    let image: URL;
    try { image = new URL(info.image, document.baseURI); } catch { continue; }
    if (image.origin !== window.location.origin || !/^https?:$/.test(image.protocol)) continue;
    const translated = record(info.translations) ? info.translations[language] : undefined;
    let name = info.name;
    let description = typeof info.description === 'string' ? info.description : undefined;
    let textLanguage = 'en';
    if (record(translated) && typeof translated.name === 'string' && translated.name.trim() &&
        (!description || typeof translated.description === 'string' && translated.description.trim())) {
      name = translated.name;
      if (description) description = translated.description as string;
      textLanguage = language;
    }
    products[refid] = { name, description, language: textLanguage, sku: info.sku, image: image.pathname + image.search };
  }
  const scenes: ProductManifest['scenes'] = Object.create(null);
  for (const [name, entries] of Object.entries(data.scenes)) {
    if (!Array.isArray(entries)) continue;
    scenes[name] = [];
    for (const entry of entries) {
      if (!record(entry) || typeof entry.refid !== 'string' || !products[entry.refid] ||
          typeof entry.ath !== 'number' || !Number.isFinite(entry.ath) || typeof entry.atv !== 'number' ||
          !Number.isFinite(entry.atv) || Math.abs(entry.atv) > 90) continue;
      scenes[name].push({ refid: entry.refid, ath: entry.ath, atv: entry.atv });
    }
  }
  return { products, scenes };
}

export function productCardHtml(template: HTMLTemplateElement, product: TourProduct) {
  const card = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const title = card.querySelector<HTMLElement>('[data-product-name]')!;
  title.textContent = product.name;
  title.lang = product.language;
  card.querySelector('[data-product-sku]')!.textContent = product.sku;
  const description = card.querySelector<HTMLElement>('[data-product-description]')!;
  if (product.description) {
    description.textContent = product.description;
    description.lang = product.language;
  }
  else description.remove();
  const image = card.querySelector<HTMLImageElement>('[data-product-image]')!;
  image.setAttribute('src', product.image);
  image.alt = product.name;
  image.lang = product.language;
  return card.outerHTML;
}
