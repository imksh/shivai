import axios from "axios";
import { appLog } from "../store/useLogStore";

const GREETING_OR_SMALLTALK_PATTERN =
  /^(?:hi+|he+y+|hello+|hola+|yo+|namaste|namaskar|pranam|sup|hru|gm|gn|ok(?:ay)?|k+|yes+|no+|yeah|yep|nope|sure|thanks?|thank\s+you|thx|ty|cool|nice|great|awesome|lol|lmao|haha+|bye+|goodbye|see\s+ya|see\s+you)(?:[\s,!?.]+(?:bro|mate|friend|buddy|ai|assistant|sakhi|shivai|there))?[\s!?.]*$/i;

const CONVERSATIONAL_PHRASE_PATTERN =
  /^(?:good\s+(?:morning|afternoon|evening|night)|how\s+(?:are|r)\s+(?:you|u)|how\s+is\s+it\s+going|what'?s\s+up|wassup|nice\s+to\s+meet\s+(?:you|u)|who\s+are\s+(?:you|u)|what\s+is\s+your\s+name|i\s+(?:am|'m)\s+greeting\s+(?:you|u)|just\s+saying\s+(?:hi+|hello|hey)|let'?s\s+(?:chat|talk)|can\s+we\s+(?:chat|talk)|i\s+(?:love|like)\s+(?:you|u))/i;

const FOLLOWUP_OR_CONTEXT_ONLY_PATTERN =
  /^(?:explain\s+(?:this|that|it|more|again)|summarize\s+(?:this|that|it)|translate\s+(?:this|that|it)|simplify\s+(?:this|that|it)|rewrite\s+(?:this|that|it)|elaborate|continue|go\s+on|tell\s+me\s+more|more\s+details|why\??|how\??|really\??|fix\s+(?:this|my)\s+code|debug\s+(?:this|it)|make\s+it\s+(?:shorter|longer|simpler|better))[\s!?.]*$/i;

const EXPLICIT_WEB_TRIGGER_PATTERN =
  /\b(?:latest|today|todays|today's|yesterday|tomorrow|current|currently|recent|recently|news|headlines?|current\s+affairs|breaking|weather|forecast|temperature|price|cost|stock|crypto|bitcoin|score|match|winner|won|released?|launched?|release\s+date|schedule|updates?|202[4-9]|203\d|who\s+is|when\s+did|where\s+is|population\s+of|capital\s+of)\b/i;

const NEWS_INTENT_PATTERN =
  /\b(?:news|headlines?|breaking|current\s+affairs|top\s+stories|samachar|khabar|taza|taaza|what\s+happened\s+today)\b/i;

const GENERIC_NEWS_FILLER_WORDS = new Set([
  "give",
  "me",
  "tell",
  "show",
  "get",
  "find",
  "what",
  "whats",
  "is",
  "are",
  "the",
  "a",
  "an",
  "of",
  "in",
  "on",
  "for",
  "about",
  "with",
  "to",
  "latest",
  "today",
  "todays",
  "today's",
  "recent",
  "recently",
  "current",
  "currently",
  "affairs",
  "affair",
  "breaking",
  "top",
  "major",
  "new",
  "news",
  "headline",
  "headlines",
  "update",
  "updates",
  "story",
  "stories",
  "samachar",
  "khabar",
  "taza",
  "taaza",
  "happened",
  "please",
]);

const PURE_CODING_OR_MATH_PATTERN =
  /^(?:write|create|build|make|implement|generate|solve|calculate|compute|factor|differentiate|integrate|convert|debug|refactor)\b/i;

const PURE_LOCAL_DATETIME_PATTERN =
  /^(?:(?:what(?:'s|\s+is)?|tell\s+me|give\s+me|show\s+me|which)\s+)?(?:the\s+)?(?:current\s+)?(?:today'?s?\s+)?(?:date(?:\s+and\s+(?:day|time))?|day(?:\s+and\s+date)?|time|tarikh|tareekh|din|samay)(?:\s+(?:is\s+it|is\s+today|(?:of\s+)?today|right\s+now|now))*[\s?!.]*$/i;

const FOLLOWUP_REFERENCE_PATTERN =
  /\b(?:it|its|it's|that|this|they|them|their|those|these|talking\s+about|that\s+model|the\s+model|more\s+about)\b/i;

const QUERY_NOISE_WORDS = new Set([
  "i",
  "am",
  "im",
  "me",
  "my",
  "we",
  "you",
  "your",
  "it",
  "its",
  "they",
  "them",
  "their",
  "this",
  "that",
  "these",
  "those",
  "the",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "has",
  "have",
  "had",
  "do",
  "does",
  "did",
  "can",
  "could",
  "will",
  "would",
  "should",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "from",
  "with",
  "about",
  "which",
  "what",
  "when",
  "where",
  "who",
  "whom",
  "whose",
  "why",
  "how",
  "talking",
  "tell",
  "give",
  "details",
  "detail",
  "please",
  "explain",
  "recently",
  "launched",
  "launch",
  "released",
  "model",
  "models",
]);

function cleanHtmlEntityText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolves follow-up pronouns (e.g. "I am talking about its voice open source ai")
 * by carrying topic anchors from recent user messages so web searches stay grounded.
 */
export function buildSearchQueryWithContext(
  currentQuery: string,
  previousUserQueries: string[] = [],
): string {
  const trimmed = currentQuery.trim();
  if (!trimmed) return "";

  const currentTokens = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !QUERY_NOISE_WORDS.has(w));

  const needsContext =
    previousUserQueries.length > 0 &&
    (FOLLOWUP_REFERENCE_PATTERN.test(trimmed) || currentTokens.length <= 2);

  if (needsContext) {
    const contextAnchors: string[] = [];
    const seen = new Set(currentTokens);

    for (let i = previousUserQueries.length - 1; i >= 0; i--) {
      const prev = previousUserQueries[i] || "";
      const prevTokens = prev
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !QUERY_NOISE_WORDS.has(w));

      for (const token of prevTokens) {
        if (!seen.has(token)) {
          seen.add(token);
          contextAnchors.push(token);
          if (contextAnchors.length >= 3) break;
        }
      }
      if (contextAnchors.length >= 3) break;
    }

    if (contextAnchors.length > 0 && currentTokens.length > 0) {
      return [...contextAnchors, ...currentTokens].slice(0, 8).join(" ");
    }
  }

  // Strip conversational filler from verbose follow-ups when still searchable
  if (FOLLOWUP_REFERENCE_PATTERN.test(trimmed) && currentTokens.length >= 2) {
    return currentTokens.slice(0, 8).join(" ");
  }

  return trimmed;
}

/**
 * Determines whether a user prompt warrants a live web lookup.
 * Filters out greetings, small talk, context-only follow-ups, and pure code/math tasks.
 */
export function shouldRunWebSearch(rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return false;

  const cleaned = trimmed
    .replace(/[^\p{L}\p{N}\s'?-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return false;

  const strippedGreetingPrefix = cleaned
    .replace(
      /^(?:(?:hi+|hii+|he+y+|hello+|hola+|namaste|namaskar|yo+)[\s,]+)+/i,
      "",
    )
    .trim();

  if (
    GREETING_OR_SMALLTALK_PATTERN.test(cleaned) ||
    CONVERSATIONAL_PHRASE_PATTERN.test(cleaned) ||
    (strippedGreetingPrefix &&
      (GREETING_OR_SMALLTALK_PATTERN.test(strippedGreetingPrefix) ||
        CONVERSATIONAL_PHRASE_PATTERN.test(strippedGreetingPrefix))) ||
    FOLLOWUP_OR_CONTEXT_ONLY_PATTERN.test(cleaned) ||
    PURE_LOCAL_DATETIME_PATTERN.test(cleaned)
  ) {
    return false;
  }

  // Strip leading greeting chatter if the entire message is essentially a greeting (e.g. "i am greeting you hii")
  const withoutGreetingWords = cleaned
    .replace(
      /\b(?:i|am|im|just|saying|greeting|you|u|hi+|hii+|hey+|hello+|bro|friend|sakhi|shivai)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!withoutGreetingWords) {
    return false;
  }

  if (EXPLICIT_WEB_TRIGGER_PATTERN.test(cleaned)) {
    return true;
  }

  if (PURE_CODING_OR_MATH_PATTERN.test(cleaned)) {
    return false;
  }

  const wordCount = cleaned.split(/\s+/).length;
  if (wordCount === 1 && !trimmed.includes("?")) {
    return false;
  }

  return wordCount >= 2 || trimmed.includes("?");
}

function decodeXmlCdata(raw: string): string {
  return cleanHtmlEntityText(
    raw.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1"),
  );
}

function extractNewsTopic(query: string): string {
  const words = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !GENERIC_NEWS_FILLER_WORDS.has(w));
  return words.join(" ").trim();
}

function parseGoogleNewsRss(xml: string, limit: number = 6): string {
  const items: string[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(block);
    const pubDateMatch = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block);
    const sourceMatch = /<source[^>]*>([\s\S]*?)<\/source>/i.exec(block);

    if (!titleMatch) continue;
    let headline = decodeXmlCdata(titleMatch[1]);
    const source = sourceMatch ? decodeXmlCdata(sourceMatch[1]) : "";
    const pubDateRaw = pubDateMatch ? decodeXmlCdata(pubDateMatch[1]) : "";

    if (source && headline.endsWith(` - ${source}`)) {
      headline = headline.slice(0, -` - ${source}`.length).trim();
    }

    let shortDate = "";
    if (pubDateRaw) {
      const parsed = new Date(pubDateRaw);
      if (!Number.isNaN(parsed.getTime())) {
        shortDate = parsed.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      }
    }

    const meta = [source, shortDate].filter(Boolean).join(", ");
    items.push(meta ? `- ${headline} (${meta})` : `- ${headline}`);
  }

  return items.join("\n");
}

class WebSearchService {
  async search(
    query: string,
    previousUserQueries: string[] = [],
  ): Promise<string> {
    if (!shouldRunWebSearch(query)) {
      return "";
    }

    const searchQuery = buildSearchQueryWithContext(query, previousUserQueries);
    const isNewsQuery = NEWS_INTENT_PATTERN.test(searchQuery);
    appLog.info("WebSearch", `Searching web for "${searchQuery}"`, {
      rawQuery: query,
      usedContext: searchQuery !== query.trim(),
      isNewsQuery,
    });

    // News & Current Affairs: fetch timestamped headlines directly from Google News RSS
    // instead of getting generic news website homepages from DuckDuckGo.
    if (isNewsQuery) {
      try {
        const newsResult = await this.searchGoogleNewsRss(searchQuery);
        if (newsResult) {
          appLog.info("WebSearch", "Google News RSS returned live headlines", {
            query: searchQuery,
            chars: newsResult.length,
          });
          return newsResult;
        }
      } catch (err: any) {
        appLog.warn(
          "WebSearch",
          `Google News RSS failed: ${err?.message || "Unknown"}`,
        );
      }
    }

    try {
      // 1. Try DuckDuckGo HTML Search
      const ddgResult = await this.searchDuckDuckGoHtml(searchQuery);
      if (ddgResult) {
        appLog.info("WebSearch", "DuckDuckGo HTML returned results", {
          query: searchQuery,
          chars: ddgResult.length,
        });
        return ddgResult;
      }
    } catch (err: any) {
      appLog.warn(
        "WebSearch",
        `DuckDuckGo HTML failed: ${err?.message || "Unknown"}`,
      );
    }

    try {
      // 2. Try DuckDuckGo Lite Fallback
      const liteResult = await this.searchDuckDuckGoLite(searchQuery);
      if (liteResult) {
        appLog.info("WebSearch", "DuckDuckGo Lite returned results", {
          query: searchQuery,
          chars: liteResult.length,
        });
        return liteResult;
      }
    } catch (err: any) {
      appLog.warn(
        "WebSearch",
        `DuckDuckGo Lite failed: ${err?.message || "Unknown"}`,
      );
    }

    // 3. Fallback to Google News RSS for recent/temporal queries before Wikipedia
    if (!isNewsQuery && EXPLICIT_WEB_TRIGGER_PATTERN.test(searchQuery)) {
      try {
        const newsFallback = await this.searchGoogleNewsRss(searchQuery);
        if (newsFallback) {
          appLog.info(
            "WebSearch",
            "Google News RSS fallback returned results",
            {
              query: searchQuery,
            },
          );
          return newsFallback;
        }
      } catch {
        // Continue to Wikipedia fallback
      }
    }

    // 4. Fallback to Wikipedia
    const wikiResult = await this.searchWikipedia(searchQuery);
    appLog.info(
      "WebSearch",
      wikiResult
        ? "Wikipedia fallback returned results"
        : "No web results found",
      { query: searchQuery },
    );
    return wikiResult;
  }

  private async searchGoogleNewsRss(query: string): Promise<string> {
    const topic = extractNewsTopic(query);
    const isWorldOnly = /\b(?:world|global|international)\b/i.test(query);

    let url = "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en";
    if (isWorldOnly && topic === "world") {
      url =
        "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en";
    } else if (topic) {
      url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:7d`)}&hl=en-IN&gl=IN&ceid=IN:en`;
    }

    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
      timeout: 6000,
    });

    const parsed = parseGoogleNewsRss(String(response.data || ""), 6);
    if (parsed || !topic) {
      return parsed;
    }

    // If narrow topic search came back empty, fall back to top headlines
    const topResponse = await axios.get(
      "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en",
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        timeout: 6000,
      },
    );
    return parseGoogleNewsRss(String(topResponse.data || ""), 6);
  }

  private async searchDuckDuckGoHtml(query: string): Promise<string> {
    const data = `q=${encodeURIComponent(query)}`;
    const response = await axios.post(
      "https://html.duckduckgo.com/html/",
      data,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          // Full desktop Chrome UA triggers DuckDuckGo's 202 anomaly.js anti-bot challenge
          "User-Agent": "Mozilla/5.0",
        },
        timeout: 6000,
      },
    );

    const html = String(response.data || "");

    if (
      response.status !== 200 ||
      html.includes("anomaly.js") ||
      html.includes("captcha")
    ) {
      return "";
    }

    const titleRegex = /<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/g;
    const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;

    const titles: string[] = [];
    const snippets: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = titleRegex.exec(html)) !== null && titles.length < 4) {
      titles.push(cleanHtmlEntityText(match[1]));
    }
    while ((match = snippetRegex.exec(html)) !== null && snippets.length < 4) {
      snippets.push(cleanHtmlEntityText(match[1]));
    }

    if (snippets.length === 0) return "";

    return snippets
      .map((snippet, i) => {
        const title = titles[i] ? `${titles[i]} — ` : "";
        return `- ${title}${snippet}`;
      })
      .join("\n");
  }

  private async searchDuckDuckGoLite(query: string): Promise<string> {
    const data = `q=${encodeURIComponent(query)}`;
    const response = await axios.post(
      "https://lite.duckduckgo.com/lite/",
      data,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0",
        },
        timeout: 6000,
      },
    );

    const html = String(response.data || "");
    if (
      response.status !== 200 ||
      html.includes("anomaly.js") ||
      html.includes("captcha")
    ) {
      return "";
    }

    const linkRegex = /<a[^>]*class="result-link"[^>]*>([\s\S]*?)<\/a>/g;
    const snippetRegex =
      /<td[^>]*class="result-snippet"[^>]*>([\s\S]*?)<\/td>/g;

    const titles: string[] = [];
    const snippets: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = linkRegex.exec(html)) !== null && titles.length < 4) {
      titles.push(cleanHtmlEntityText(match[1]));
    }
    while ((match = snippetRegex.exec(html)) !== null && snippets.length < 4) {
      snippets.push(cleanHtmlEntityText(match[1]));
    }

    if (snippets.length === 0) return "";

    return snippets
      .map((snippet, i) => {
        const title = titles[i] ? `${titles[i]} — ` : "";
        return `- ${title}${snippet}`;
      })
      .join("\n");
  }

  private async searchWikipedia(query: string): Promise<string> {
    try {
      const response = await axios.get(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json`,
        {
          headers: {
            "User-Agent": "ShivAi Local Assistant / 1.0",
          },
          timeout: 5000,
        },
      );

      const searchResults = (response.data as any)?.query?.search || [];

      if (searchResults.length === 0) {
        return "";
      }

      return searchResults
        .slice(0, 3)
        .map((s: any) => {
          const title = cleanHtmlEntityText(s.title || "Wikipedia");
          const snippet = cleanHtmlEntityText(s.snippet || "");
          return `- ${title}: ${snippet}`;
        })
        .join("\n");
    } catch (error) {
      console.error("Wikipedia search error:", error);
      return "";
    }
  }
}

export const webSearchService = new WebSearchService();
