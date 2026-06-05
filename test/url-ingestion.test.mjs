import assert from "node:assert/strict";
import test from "node:test";
import { buildUrlSimulationRequest, extractPageContent, extractUrls, ingestUrl } from "../src/url-ingestion.ts";

test("extractUrls finds unique http URLs in natural language", () => {
  assert.deepEqual(extractUrls("review https://shoppingboost.io/ and https://shoppingboost.io/."), ["https://shoppingboost.io/"]);
  assert.deepEqual(extractUrls("no url here"), []);
});

test("extractPageContent pulls title, meta, headings, ctas, and readable text", () => {
  const page = extractPageContent(`<!doctype html>
    <html><head><title>ShoppingBoost</title><meta name="description" content="Profitable Google Shopping decisions"></head>
    <body>
      <h1>Smarter Optimization Starts with Smarter Segmentation</h1>
      <h2>Start With Clarity</h2>
      <a href="/login">Run Free Analysis</a>
      <button>Book demo</button>
      <p>ShoppingBoost helps e-commerce companies make profitable advertising decisions by connecting ads data with margins and inventory.</p>
    </body></html>`, "https://shoppingboost.io/");

  assert.equal(page.title, "ShoppingBoost");
  assert.equal(page.description, "Profitable Google Shopping decisions");
  assert.deepEqual(page.headings, ["Smarter Optimization Starts with Smarter Segmentation", "Start With Clarity"]);
  assert.deepEqual(page.ctas, ["Run Free Analysis", "Book demo"]);
  assert.match(page.text, /profitable advertising decisions/);
});

test("ingestUrl fetches and extracts page content with injectable fetch", async () => {
  const page = await ingestUrl("https://example.com/", {
    fetch: async () => ({
      ok: true,
      status: 200,
      url: "https://example.com/final",
      text: async () => "<title>Example</title><body><h1>Hello</h1><a>Get started</a><p>This is enough readable landing page text for extraction.</p></body>",
    }),
  });

  assert.equal(page.finalUrl, "https://example.com/final");
  assert.equal(page.title, "Example");
  assert.deepEqual(page.headings, ["Hello"]);
});

test("buildUrlSimulationRequest prevents URL-only critique", () => {
  const request = buildUrlSimulationRequest("review https://example.com", {
    url: "https://example.com/",
    finalUrl: "https://example.com/",
    title: "Example",
    description: "Demo page",
    headings: ["Hero headline"],
    ctas: ["Start trial"],
    snippets: ["A useful proof snippet from the page."],
    text: "Hero headline\nStart trial\nA useful proof snippet from the page.",
  });

  assert.match(request, /Use the extracted page content below/);
  assert.match(request, /Hero headline/);
  assert.match(request, /Start trial/);
  assert.match(request, /do not evaluate the URL string alone/);
});
