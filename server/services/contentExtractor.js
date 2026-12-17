import dns from "node:dns/promises";
import net from "node:net";
import path from "node:path";
import * as cheerio from "cheerio";
import { PDFParse } from "pdf-parse";

const MAX_CONTENT_CHARS = 25000;
const MIN_CONTENT_CHARS = 20;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const ALLOWED_DOC_EXTENSIONS = new Set([".txt", ".pdf"]);

export class ContentExtractionError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "ContentExtractionError";
    this.statusCode = statusCode;
  }
}

export function normalizeText(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.slice(0, MAX_CONTENT_CHARS);
}

export function extractFromText(rawText) {
  const text = normalizeText(rawText);
  if (text.length < MIN_CONTENT_CHARS) {
    throw new ContentExtractionError(
      `Study content must be at least ${MIN_CONTENT_CHARS} characters.`
    );
  }
  return {
    title: text.split(/\n+/)[0].slice(0, 80),
    text,
    inputType: "text"
  };
}

export function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  const normalized = ip.toLowerCase();

  if (normalized.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (
      normalized === "::" ||
      normalized === "::1" ||
      normalized.startsWith("fe80:") ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafeExternalUrl(
  urlString,
  dnsLookup = (hostname) => dns.lookup(hostname, { all: true })
) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new ContentExtractionError("Invalid URL format.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ContentExtractionError("Only http and https URLs are supported.");
  }

  if (parsed.username || parsed.password) {
    throw new ContentExtractionError("URLs with embedded credentials are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new ContentExtractionError("Access to local or internal URLs is blocked.");
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ContentExtractionError("Access to private or reserved IP addresses is blocked.");
    }
    return parsed;
  }

  let records;
  try {
    records = await dnsLookup(hostname);
  } catch {
    throw new ContentExtractionError(`Could not resolve host: ${hostname}`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new ContentExtractionError(`Could not resolve host: ${hostname}`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ContentExtractionError(
        "URL resolves to a private or reserved network address."
      );
    }
  }

  return parsed;
}

export function extractTextFromHtml(html) {
  const $ = cheerio.load(html);
  const title = normalizeText($("title").first().text()).slice(0, 120);
  $(
    "script, style, noscript, svg, iframe, nav, footer, header, aside, form"
  ).remove();

  const mainNode = $("article").first().length
    ? $("article").first()
    : $("main").first().length
      ? $("main").first()
      : $("body");

  const text = normalizeText(mainNode.text());
  return { title, text };
}

export async function extractFromUrl(
  urlString,
  { fetchImpl = fetch, dnsLookup } = {}
) {
  const safeUrl = await assertSafeExternalUrl(urlString, dnsLookup);

  let response;
  try {
    response = await fetchImpl(safeUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        "User-Agent": "REVTOP-Learning-Assistant/1.0"
      }
    });
  } catch (error) {
    throw new ContentExtractionError(
      `Failed to fetch URL content: ${error.message}`,
      502
    );
  }

  if (!response.ok) {
    throw new ContentExtractionError(
      `URL returned HTTP ${response.status}.`,
      502
    );
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (
    contentType &&
    !contentType.includes("text/html") &&
    !contentType.includes("text/plain") &&
    !contentType.includes("application/xhtml+xml")
  ) {
    throw new ContentExtractionError(
      `Unsupported URL content type: ${contentType}`
    );
  }

  const rawBody = await response.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_HTML_BYTES) {
    throw new ContentExtractionError("URL content exceeds maximum 2MB limit.");
  }

  const extracted = contentType.includes("text/plain")
    ? { title: safeUrl.hostname, text: normalizeText(rawBody) }
    : extractTextFromHtml(rawBody);

  if (extracted.text.length < MIN_CONTENT_CHARS) {
    throw new ContentExtractionError(
      "Could not extract enough readable text from the provided URL."
    );
  }

  return {
    title: extracted.title || safeUrl.hostname,
    text: extracted.text,
    inputType: "url"
  };
}

export async function extractFromDocument(file) {
  if (!file || !file.buffer) {
    throw new ContentExtractionError("Please upload a .txt or .pdf document.");
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
    throw new ContentExtractionError("Only .txt and .pdf files are supported.");
  }

  let extractedText = "";
  if (ext === ".txt") {
    extractedText = normalizeText(file.buffer.toString("utf8"));
  } else if (ext === ".pdf") {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      extractedText = normalizeText(result?.text || "");
    } catch (error) {
      throw new ContentExtractionError(
        `Failed to parse PDF document: ${error.message}`
      );
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (extractedText.length < MIN_CONTENT_CHARS) {
    throw new ContentExtractionError(
      "Uploaded document does not contain enough readable text."
    );
  }

  return {
    title: file.originalname,
    text: extractedText,
    inputType: "document"
  };
}
