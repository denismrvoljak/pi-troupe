export interface IngestedPage {
  url: string;
  finalUrl: string;
  title?: string;
  description?: string;
  headings: string[];
  ctas: string[];
  snippets: string[];
  text: string;
  warning?: string;
}

export interface FetchLikeResponse {
  ok: boolean;
  status: number;
  url?: string;
  text(): Promise<string>;
}

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<FetchLikeResponse>;

const MAX_TEXT_CHARS = 12000;
const URL_RE = /https?:\/\/[^\s)\]}>"']+/gi;

export function extractUrls(input: string): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const match of input.matchAll(URL_RE)) {
    const raw = match[0].replace(/[.,;:!?]+$/, "");
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        urls.push(normalized);
      }
    } catch {
      // Ignore malformed URL-like text.
    }
  }
  return urls;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCharCode(Number(code)));
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function attrValue(tag: string, name: string): string | undefined {
  const re = new RegExp(`${name}\\s*=\\s*(["'])(.*?)\\1`, "i");
  return tag.match(re)?.[2]?.trim();
}

function unique(values: string[], limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values.map((item) => item.replace(/\s+/g, " ").trim()).filter(Boolean)) {
    const key = value.toLowerCase();
    if (value.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}

export function extractPageContent(html: string, url: string, finalUrl = url): IngestedPage {
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ");

  const title = stripTags(withoutNoise.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || undefined;
  const descriptionTag = [...withoutNoise.matchAll(/<meta\b[^>]*>/gi)].find((match) => attrValue(match[0], "name")?.toLowerCase() === "description" || attrValue(match[0], "property")?.toLowerCase() === "og:description")?.[0];
  const description = descriptionTag ? decodeEntities(attrValue(descriptionTag, "content") ?? "").trim() || undefined : undefined;

  const headings = unique([...withoutNoise.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((match) => stripTags(match[1])), 20);
  const ctas = unique([
    ...[...withoutNoise.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((match) => stripTags(match[1])),
    ...[...withoutNoise.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)].map((match) => stripTags(match[1])),
  ].filter((value) => /\b(start|try|buy|book|get|run|contact|demo|sign|login|analysis|learn|view|case|pricing)\b/i.test(value)), 20);

  const body = withoutNoise.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? withoutNoise;
  const text = stripTags(body).slice(0, MAX_TEXT_CHARS);
  const sentences = text.split(/(?<=[.!?])\s+/).filter((line) => line.length >= 40 && line.length <= 240);
  const snippets = unique(sentences, 18);

  return { url, finalUrl, title, description, headings, ctas, snippets, text };
}

export async function ingestUrl(url: string, options: { fetch?: FetchLike; signal?: AbortSignal } = {}): Promise<IngestedPage> {
  const fetcher = options.fetch ?? globalThis.fetch;
  if (!fetcher) throw new Error("URL fetch is unavailable in this runtime.");
  const response = await fetcher(url, {
    signal: options.signal,
    headers: { "user-agent": "pi-troupe-url-ingestion/0.2" },
  });
  if (!response.ok) throw new Error(`Failed to fetch URL (${response.status}).`);
  const html = await response.text();
  const page = extractPageContent(html, url, response.url || url);
  if (!page.title && page.headings.length === 0 && page.text.length < 80) {
    page.warning = "Fetched page, but extracted very little readable text. A screenshot or pasted copy may give better results.";
  }
  return page;
}

export function buildUrlSimulationRequest(userRequest: string, page: IngestedPage): string {
  const lines = [
    `The user asked Pi Troupe to review a URL. Use the extracted page content below; do not evaluate the URL string alone.`,
    `Original request: ${userRequest}`,
    `URL: ${page.url}`,
    page.finalUrl !== page.url ? `Final URL: ${page.finalUrl}` : undefined,
    page.title ? `Title: ${page.title}` : undefined,
    page.description ? `Meta description: ${page.description}` : undefined,
    page.warning ? `Extraction warning: ${page.warning}` : undefined,
    `Screenshot: not captured by this run. Review page copy and structure only; ask for a screenshot for visual hierarchy critique if needed.`,
    page.headings.length ? `Headings:\n${page.headings.map((item) => `- ${item}`).join("\n")}` : undefined,
    page.ctas.length ? `CTA/link text:\n${page.ctas.map((item) => `- ${item}`).join("\n")}` : undefined,
    page.snippets.length ? `Useful page snippets:\n${page.snippets.map((item) => `- ${item}`).join("\n")}` : undefined,
    `Extracted page text:\n${page.text}`,
    `Run a landing page/ad creative style critique. Focus on clarity, offer, audience fit, trust, objections, CTA, pricing/proof gaps, and concrete copy/design next steps.`,
  ].filter((line): line is string => Boolean(line));
  return lines.join("\n\n");
}
