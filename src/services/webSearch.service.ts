import axios from "axios";
import { appLog } from "../store/useLogStore";
import { type CachedUserLocation } from "../store/useProfileStore";
import { formatDistance, haversineDistanceMeters } from "./location.service";

const GREETING_OR_SMALLTALK_PATTERN =
  /^(?:hi+|he+y+|hello+|hola+|yo+|namaste|namaskar|pranam|sup|hru|gm|gn|ok(?:ay)?|k+|yes+|no+|yeah|yep|nope|sure|thanks?|thank\s+you|thx|ty|cool|nice|great|awesome|lol|lmao|haha+|bye+|goodbye|see\s+ya|see\s+you)(?:[\s,!?.]+(?:bro|mate|friend|buddy|ai|assistant|sakhi|shivai|there))?[\s!?.]*$/i;

const CONVERSATIONAL_PHRASE_PATTERN =
  /^(?:good\s+(?:morning|afternoon|evening|night)|how\s+(?:are|r)\s+(?:you|u)|how\s+is\s+it\s+going|what'?s\s+up|wassup|nice\s+to\s+meet\s+(?:you|u)|who\s+are\s+(?:you|u)|what\s+is\s+your\s+name|i\s+(?:am|'m)\s+greeting\s+(?:you|u)|just\s+saying\s+(?:hi+|hello|hey)|let'?s\s+(?:chat|talk)|can\s+we\s+(?:chat|talk)|i\s+(?:love|like)\s+(?:you|u))/i;

const FOLLOWUP_OR_CONTEXT_ONLY_PATTERN =
  /^(?:explain\s+(?:this|that|it|more|again)|summarize\s+(?:this|that|it)|translate\s+(?:this|that|it)|simplify\s+(?:this|that|it)|rewrite\s+(?:this|that|it)|elaborate|continue|go\s+on|tell\s+me\s+more|more\s+details|why\??|how\??|really\??|fix\s+(?:this|my)\s+code|debug\s+(?:this|it)|make\s+it\s+(?:shorter|longer|simpler|better))[\s!?.]*$/i;

const EXPLICIT_WEB_TRIGGER_PATTERN =
  /\b(?:latest|today|todays|today's|yesterday|tomorrow|current|currently|recent|recently|news|headlines?|current\s+affairs|breaking|weather|forecast|temperature|price|cost|stock|crypto|bitcoin|score|match|winner|won|released?|launched?|release\s+date|schedule|updates?|202[4-9]|203\d|who\s+is|when\s+did|where\s+is|population\s+of|capital\s+of)\b/i;

export const NEARBY_INTENT_PATTERN =
  /\b(?:near\s+me|nearby|around\s+me|close\s+to\s+me|closest|nearest|in\s+my\s+area|restaurants?|dhabas?|biryani|pizza|burger|cafes?|coffee\s+shops?|bakery|hotels?|hostels?|hospitals?|clinics?|doctors?|dentists?|pharmacy|pharmacies|chemist|petrol\s+pump|fuel|gas\s+station|ev\s+charging|atms?|banks?|supermarkets?|grocery|malls?|cinema|movie\s+theater|gym|parks?|temples?|metro\s+stations?|bus\s+stands?|railway\s+stations?|paas\s+mein|mere\s+paas|aas\s+paas|nazdeek)\b/i;

export const LOCAL_CONTEXT_PATTERN =
  /\b(?:weather|forecast|temperature|aqi|air\s+quality|rain|sunrise|sunset|traffic|local\s+news|pin\s*code|postal\s+code|where\s+am\s+i|my\s+location)\b/i;

export function isLocationRelevantQuery(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return (
    NEARBY_INTENT_PATTERN.test(trimmed) || LOCAL_CONTEXT_PATTERN.test(trimmed)
  );
}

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

const SHORT_FOLLOWUP_LIST_PATTERN =
  /^(?:(?:can\s+you\s+(?:give\s+)?(?:me\s+)?|give\s+me\s+|show\s+(?:me\s+)?)(?:their\s+|the\s+|a\s+)?(?:list|names?|google\s+maps?\s+links?|maps?\s+links?|location\s+links?|directions?)|list\s+(?:them|all|names)|name\s+them|tell\s+me\s+(?:their\s+)?names?|show\s+names?|any\s+(?:more|others)|more\s+(?:options|places|restaurants?)|only\s+veg|veg\s+only|top\s+\d+|which\s+ones)[\s?!.]*$/i;

export function isShortFollowUpQuery(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return (
    SHORT_FOLLOWUP_LIST_PATTERN.test(trimmed) ||
    FOLLOWUP_REFERENCE_PATTERN.test(trimmed)
  );
}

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
  "show",
  "find",
  "list",
  "name",
  "names",
  "options",
  "places",
  "near",
  "nearby",
  "around",
  "closest",
  "nearest",
  "top",
  "best",
  "good",
  "more",
  "google",
  "map",
  "maps",
  "link",
  "links",
  "direction",
  "directions",
  "route",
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

  if (
    EXPLICIT_WEB_TRIGGER_PATTERN.test(cleaned) ||
    NEARBY_INTENT_PATTERN.test(cleaned) ||
    LOCAL_CONTEXT_PATTERN.test(cleaned)
  ) {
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

const DIRECTORY_SPAM_PATTERN =
  /\b(?:zomato|justdial|swiggy|magicpin|tripadvisor|eazydiner|restaurant[\s-]?guru|google\s*maps|opentable|bookatable|yelp|dineout|nearbuy|sulekha)\b/i;

function decodeDdgHref(rawHref: string): string {
  const unescaped = rawHref.replace(/&amp;/g, "&").trim();
  const normalized = unescaped.startsWith("//")
    ? `https:${unescaped}`
    : unescaped;
  const uddgMatch = /[?&]uddg=([^&]+)/i.exec(normalized);
  if (uddgMatch) {
    try {
      return decodeURIComponent(uddgMatch[1]);
    } catch {
      return normalized;
    }
  }
  return normalized;
}

const SKIP_SCRAPE_DOMAIN_PATTERN =
  /(?:duckduckgo\.com|google\.com|zomato\.com|justdial\.com|swiggy\.com|facebook\.com|instagram\.com|youtube\.com|wikipedia\.org)/i;

const PREFERRED_LISTING_DOMAIN_PATTERN =
  /(?:yappe\.in|tripadvisor\.|wanderlog\.com|restaurant-guru\.|magicpin\.in|sluurpy\.)/i;

const PLACE_SCHEMA_TYPE_PATTERN =
  /^(?:LocalBusiness|Restaurant|FoodEstablishment|CafeOrCoffeeShop|FastFoodRestaurant|Bakery|BarOrPub|Hotel|LodgingBusiness|Hospital|MedicalClinic|Pharmacy|GasStation|BankOrCreditUnion|Store|Supermarket|ShoppingCenter|TouristAttraction|Place)$/i;

function extractJsonLdPlaceNames(html: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const pushName = (rawName: string, extra?: string) => {
    const cleaned = cleanHtmlEntityText(rawName);
    if (
      !cleaned ||
      cleaned.length < 2 ||
      cleaned.length > 80 ||
      cleaned.endsWith("?") ||
      /^(?:home|india|best\s*\d+|top\s*\d+|restaurants?|hotels?|cafes?|hospitals?)$/i.test(
        cleaned,
      )
    ) {
      return;
    }
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push(extra ? `${cleaned} (${extra})` : cleaned);
  };

  const walk = (node: any) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }

    const typeVal = String(node["@type"] || "");
    if (/^(?:BreadcrumbList|FAQPage|Question|Answer)$/i.test(typeVal)) {
      return;
    }

    if (typeVal === "ItemList" && Array.isArray(node.itemListElement)) {
      for (const entry of node.itemListElement) {
        const item = entry?.item || entry;
        if (typeof item?.name === "string") {
          const addr =
            item?.address?.streetAddress ||
            item?.address?.addressLocality ||
            "";
          pushName(item.name, typeof addr === "string" ? addr : undefined);
        }
      }
      return;
    }

    if (
      PLACE_SCHEMA_TYPE_PATTERN.test(typeVal) &&
      typeof node.name === "string"
    ) {
      const addr =
        node?.address?.streetAddress || node?.address?.addressLocality || "";
      pushName(node.name, typeof addr === "string" ? addr : undefined);
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") {
        walk(val);
      }
    }
  };

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      walk(parsed);
    } catch {
      // Skip malformed JSON-LD blocks
    }
  }

  return results.slice(0, 10);
}

function resolveNominatimCategoryTerm(query: string): string {
  const q = query.toLowerCase();
  if (
    /\b(?:restaurant|restaurants|food|dinner|lunch|breakfast|eat|dhaba|biryani|pizza|burger)\b/.test(
      q,
    )
  ) {
    return "restaurant";
  }
  if (/\b(?:cafe|cafes|coffee|tea|bakery)\b/.test(q)) return "cafe";
  if (
    /\b(?:hospital|hospitals|clinic|clinics|doctor|doctors|dentist)\b/.test(q)
  ) {
    return "hospital";
  }
  if (/\b(?:pharmacy|pharmacies|chemist|medical\s+store|medicine)\b/.test(q)) {
    return "pharmacy";
  }
  if (/\b(?:petrol|fuel|gas\s+station|diesel|cng|ev\s+charging)\b/.test(q)) {
    return "fuel";
  }
  if (/\b(?:atm|atms|bank|banks)\b/.test(q)) return "bank";
  if (/\b(?:hotel|hotels|hostel|hostels|stay|resort)\b/.test(q)) return "hotel";
  if (/\b(?:supermarket|grocery|mall|shopping|store)\b/.test(q)) {
    return "supermarket";
  }
  if (/\b(?:gym|fitness)\b/.test(q)) return "gym";
  if (/\b(?:park|parks|garden)\b/.test(q)) return "park";
  if (/\b(?:cinema|movie|theater|theatre)\b/.test(q)) return "cinema";
  if (/\b(?:metro|station|train|railway|bus)\b/.test(q)) return "station";
  if (/\b(?:temple|mandir|church|mosque)\b/.test(q)) return "temple";
  return query
    .replace(
      /\b(?:near\s+me|nearby|around\s+me|close\s+to\s+me|closest|nearest|best|top|good|find|show|give|me|paas\s+mein|mere\s+paas)\b/gi,
      "",
    )
    .trim();
}

function filterDirectorySpam(rawWebSnippet: string): string {
  if (!rawWebSnippet) return "";
  const kept = rawWebSnippet
    .split("\n")
    .filter((line) => line.trim() && !DIRECTORY_SPAM_PATTERN.test(line));
  return kept.join("\n").trim();
}

interface NearbyPlaceResult {
  name: string;
  category: string;
  address: string;
  hours?: string;
  distanceMeters: number;
  latitude?: number;
  longitude?: number;
}

function buildPlaceMapUrl(params: {
  name: string;
  areaOrCity?: string;
  latitude?: number;
  longitude?: number;
}): string {
  const cleanName =
    params.name.replace(/\s*\([^)]*\)\s*$/, "").trim() || params.name.trim();
  const cleanArea = params.areaOrCity?.replace(/\s*\([^)]*\)/g, "").trim();
  const q = cleanArea ? `${cleanName}, ${cleanArea}` : cleanName;
  const encoded = encodeURIComponent(q)
    .replace(/%20/g, "+")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
  if (
    typeof params.latitude === "number" &&
    typeof params.longitude === "number" &&
    !cleanArea
  ) {
    return `https://maps.google.com/?q=${params.latitude.toFixed(5)},${params.longitude.toFixed(5)}`;
  }
  return `https://maps.google.com/?q=${encoded}`;
}

function mergeNearbyPlaces(
  primary: NearbyPlaceResult[],
  secondary: NearbyPlaceResult[],
): NearbyPlaceResult[] {
  const seen = new Set<string>();
  const combined: NearbyPlaceResult[] = [];
  for (const item of [...primary, ...secondary]) {
    const key = item.name.toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    combined.push(item);
  }
  combined.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return combined.slice(0, 8);
}

function formatNearbyPlacesList(
  places: NearbyPlaceResult[],
  location?: CachedUserLocation | null,
): string {
  const locationLabel = location?.label;
  const areaHint =
    location?.city || location?.area || location?.region || undefined;
  const header = locationLabel
    ? `Nearby places around ${locationLabel}:`
    : "Nearby places:";
  const rows = places.map((p) => {
    const dist = formatDistance(p.distanceMeters);
    const details = [
      p.category,
      dist,
      p.address || undefined,
      p.hours ? `Hours: ${p.hours}` : undefined,
    ]
      .filter(Boolean)
      .join(" • ");
    const mapUrl = buildPlaceMapUrl({
      name: p.name,
      areaOrCity: p.address || areaHint,
      latitude: p.latitude,
      longitude: p.longitude,
    });
    return `- ${p.name} (${details}) — [Map](${mapUrl})`;
  });
  return `${header}\n${rows.join("\n")}`;
}

function resolveOverpassFilter(query: string): string | null {
  const q = query.toLowerCase();
  if (
    /\b(?:restaurant|restaurants|food|dinner|lunch|breakfast|eat|dhaba|biryani|pizza|burger)\b/.test(
      q,
    )
  ) {
    return '["amenity"~"restaurant|cafe|fast_food"]';
  }
  if (/\b(?:cafe|cafes|coffee|tea|bakery)\b/.test(q)) {
    return '["amenity"~"cafe|ice_cream"]["shop"!="convenience"]';
  }
  if (
    /\b(?:hospital|hospitals|clinic|clinics|doctor|doctors|dentist)\b/.test(q)
  ) {
    return '["amenity"~"hospital|clinic|doctors|dentist"]';
  }
  if (/\b(?:pharmacy|pharmacies|chemist|medical\s+store|medicine)\b/.test(q)) {
    return '["amenity"="pharmacy"]';
  }
  if (/\b(?:petrol|fuel|gas\s+station|diesel|cng|ev\s+charging)\b/.test(q)) {
    return '["amenity"~"fuel|charging_station"]';
  }
  if (/\b(?:atm|atms|bank|banks)\b/.test(q)) {
    return '["amenity"~"atm|bank"]';
  }
  if (/\b(?:hotel|hotels|hostel|hostels|stay|resort)\b/.test(q)) {
    return '["tourism"~"hotel|guest_house|hostel|motel"]';
  }
  if (/\b(?:supermarket|grocery|mall|shopping|store)\b/.test(q)) {
    return '["shop"~"supermarket|mall|department_store|convenience"]';
  }
  if (/\b(?:gym|fitness)\b/.test(q)) {
    return '["leisure"~"fitness_centre|sports_centre"]';
  }
  if (/\b(?:park|parks|garden)\b/.test(q)) {
    return '["leisure"="park"]';
  }
  if (/\b(?:cinema|movie|theater|theatre)\b/.test(q)) {
    return '["amenity"="cinema"]';
  }
  if (/\b(?:metro|station|train|railway|bus)\b/.test(q)) {
    return '["public_transport"~"station|platform"]';
  }
  if (/\b(?:temple|mandir|church|mosque)\b/.test(q)) {
    return '["amenity"="place_of_worship"]';
  }
  return null;
}

function rewriteQueryWithLocation(
  query: string,
  location?: CachedUserLocation | null,
): string {
  if (!location?.label) return query;
  const placeName =
    [location.area, location.city].filter(Boolean).join(", ") || location.label;

  let rewritten = query
    .replace(
      /\b(?:near\s+me|nearby|around\s+me|close\s+to\s+me|in\s+my\s+area|paas\s+mein|mere\s+paas|aas\s+paas|nazdeek)\b/gi,
      `in ${placeName}`,
    )
    .replace(/\s+/g, " ")
    .trim();

  if (
    (NEARBY_INTENT_PATTERN.test(query) || LOCAL_CONTEXT_PATTERN.test(query)) &&
    !rewritten.toLowerCase().includes(placeName.toLowerCase()) &&
    !(
      location.city &&
      rewritten.toLowerCase().includes(location.city.toLowerCase())
    )
  ) {
    rewritten = `${rewritten} in ${placeName}`;
  }

  return rewritten;
}

class WebSearchService {
  async search(
    query: string,
    previousUserQueries: string[] = [],
    location?: CachedUserLocation | null,
  ): Promise<string> {
    if (!shouldRunWebSearch(query)) {
      return "";
    }

    const baseQuery = buildSearchQueryWithContext(query, previousUserQueries);
    const isNearby = NEARBY_INTENT_PATTERN.test(baseQuery);
    const searchQuery = rewriteQueryWithLocation(baseQuery, location);
    const isNewsQuery = NEWS_INTENT_PATTERN.test(searchQuery);
    appLog.info("WebSearch", `Searching web for "${searchQuery}"`, {
      rawQuery: query,
      usedContext: baseQuery !== query.trim(),
      usedLocation: searchQuery !== baseQuery,
      isNearby,
      isNewsQuery,
    });

    // Nearby POIs: query OpenStreetMap Overpass + Nominatim bounded search around user's coordinates
    // and fall back to structured JSON-LD place listings for smaller towns sparse on OSM.
    if (isNearby && location?.label) {
      const [overpassPlaces, nominatimPlaces] =
        location.latitude && location.longitude
          ? await Promise.all([
              this.searchOverpassNearby(
                baseQuery,
                location.latitude,
                location.longitude,
              ).catch((err: any) => {
                appLog.warn(
                  "WebSearch",
                  `Overpass nearby search failed: ${err?.message || "Unknown"}`,
                );
                return [] as NearbyPlaceResult[];
              }),
              this.searchNominatimNearby(
                baseQuery,
                location.latitude,
                location.longitude,
              ).catch((err: any) => {
                appLog.warn(
                  "WebSearch",
                  `Nominatim nearby search failed: ${err?.message || "Unknown"}`,
                );
                return [] as NearbyPlaceResult[];
              }),
            ])
          : [[], []];

      const merged = mergeNearbyPlaces(overpassPlaces, nominatimPlaces);

      // For smaller towns where OSM has < 3 close matches, pull actual place names from web listing JSON-LD
      const closeEnoughCount = merged.filter(
        (p) => p.distanceMeters <= 8000,
      ).length;
      let listedPlaces: string[] = [];
      if (closeEnoughCount < 3) {
        listedPlaces = await this.searchNearbyListingsViaWeb(
          baseQuery,
          location,
        ).catch(() => []);
      }

      const parts: string[] = [];
      if (listedPlaces.length > 0) {
        const cityLabel =
          [location.area, location.city].filter(Boolean).join(", ") ||
          location.label;
        const mapArea =
          location.city || location.area || location.region || undefined;
        parts.push(
          `Known places near ${cityLabel}:\n${listedPlaces
            .map(
              (n) =>
                `- ${n} — [Map](${buildPlaceMapUrl({ name: n, areaOrCity: mapArea })})`,
            )
            .join("\n")}`,
        );
      }
      if (merged.length > 0) {
        parts.push(formatNearbyPlacesList(merged, location));
      }

      if (parts.length > 0) {
        appLog.info("WebSearch", "Nearby POI search completed", {
          overpassCount: overpassPlaces.length,
          nominatimCount: nominatimPlaces.length,
          listedCount: listedPlaces.length,
        });
        return parts.join("\n\n");
      }

      appLog.info("WebSearch", "No verified nearby POIs found", {
        location: location.label,
      });
      return `No mapped places found right inside ${location.label}.`;
    }

    // Never query DuckDuckGo for raw "restaurants near me" without any place anchor,
    // because DuckDuckGo returns directory homepages (Zomato/Justdial/Google Maps).
    if (
      isNearby &&
      !location?.label &&
      /\b(?:near\s+me|nearby|around\s+me|close\s+to\s+me|in\s+my\s+area|paas\s+mein|mere\s+paas|aas\s+paas|nazdeek)\b/i.test(
        baseQuery,
      )
    ) {
      appLog.info(
        "WebSearch",
        "Skipped unanchored nearby search because location is unavailable",
      );
      return "";
    }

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
      const rawDdg = await this.searchDuckDuckGoHtml(searchQuery);
      const ddgResult = isNearby ? filterDirectorySpam(rawDdg) : rawDdg;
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
      const rawLite = await this.searchDuckDuckGoLite(searchQuery);
      const liteResult = isNearby ? filterDirectorySpam(rawLite) : rawLite;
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

  private async searchOverpassNearby(
    query: string,
    latitude: number,
    longitude: number,
  ): Promise<NearbyPlaceResult[]> {
    const tagFilter = resolveOverpassFilter(query);
    if (!tagFilter) return [];

    const runRadius = async (radiusMeters: number) => {
      const overpassQl = `[out:json][timeout:6];(node${tagFilter}(around:${radiusMeters},${latitude},${longitude});way${tagFilter}(around:${radiusMeters},${latitude},${longitude}););out center 20;`;
      const response = await axios.post(
        "https://overpass-api.de/api/interpreter",
        `data=${encodeURIComponent(overpassQl)}`,
        {
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "ShivAi-Mobile-Assistant/1.0",
          },
          timeout: 6500,
        },
      );

      const elements: any[] = (response.data as any)?.elements || [];
      const places: NearbyPlaceResult[] = [];

      for (const el of elements) {
        const tags = el?.tags || {};
        const name = String(tags.name || "").trim();
        if (!name) continue;

        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        if (typeof elLat !== "number" || typeof elLon !== "number") continue;

        const distanceMeters = haversineDistanceMeters(
          latitude,
          longitude,
          elLat,
          elLon,
        );
        const category = String(
          tags.cuisine ||
            tags.amenity ||
            tags.tourism ||
            tags.shop ||
            tags.leisure ||
            "place",
        )
          .replace(/_/g, " ")
          .split(";")[0];
        const addressParts = [
          tags["addr:housenumber"],
          tags["addr:street"],
          tags["addr:suburb"] || tags["addr:neighbourhood"],
          tags["addr:city"],
        ].filter(Boolean);

        places.push({
          name,
          category,
          address: addressParts.join(", "),
          hours: tags.opening_hours ? String(tags.opening_hours) : undefined,
          distanceMeters,
          latitude: elLat,
          longitude: elLon,
        });
      }
      return places;
    };

    const closePlaces = await runRadius(5000);
    if (closePlaces.length > 0) return closePlaces;

    // For smaller towns with sparse local OSM tags, expand once to district radius (35 km)
    return runRadius(35000);
  }

  private async searchNearbyListingsViaWeb(
    baseQuery: string,
    location: CachedUserLocation,
  ): Promise<string[]> {
    const category = resolveNominatimCategoryTerm(baseQuery) || "places";
    const cityAnchor =
      location.city || location.area || location.region || location.label;
    const regionPart =
      location.region &&
      !cityAnchor.toLowerCase().includes(location.region.toLowerCase())
        ? ` ${location.region}`
        : "";
    const listingQuery =
      `best ${category} in ${cityAnchor}${regionPart}`.trim();

    const response = await axios.post(
      "https://html.duckduckgo.com/html/",
      `q=${encodeURIComponent(listingQuery)}`,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0",
        },
        timeout: 5500,
      },
    );

    const html = String(response.data || "");
    if (
      response.status !== 200 ||
      html.includes("anomaly.js") ||
      html.includes("captcha")
    ) {
      return [];
    }

    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"/gi;
    const candidateUrls: string[] = [];
    let match: RegExpExecArray | null;
    while (
      (match = linkRegex.exec(html)) !== null &&
      candidateUrls.length < 8
    ) {
      const url = decodeDdgHref(match[1]);
      if (
        /^https?:\/\//i.test(url) &&
        !SKIP_SCRAPE_DOMAIN_PATTERN.test(url) &&
        !candidateUrls.includes(url)
      ) {
        candidateUrls.push(url);
      }
    }

    if (candidateUrls.length === 0) return [];

    // Prioritize listing sites with structured JSON-LD item lists (e.g., yappe.in, tripadvisor)
    candidateUrls.sort((a, b) => {
      const aPref = PREFERRED_LISTING_DOMAIN_PATTERN.test(a) ? 0 : 1;
      const bPref = PREFERRED_LISTING_DOMAIN_PATTERN.test(b) ? 0 : 1;
      return aPref - bPref;
    });

    const pagesToFetch = candidateUrls.slice(0, 2);
    const extractedLists = await Promise.all(
      pagesToFetch.map(async (url) => {
        try {
          const pageRes = await axios.get(url, {
            headers: { "User-Agent": "Mozilla/5.0" },
            timeout: 4500,
          });
          return extractJsonLdPlaceNames(String(pageRes.data || ""));
        } catch {
          return [];
        }
      }),
    );

    const areaTokens = [
      location.area,
      location.city,
      location.region,
      location.area?.replace(/\s*\([^)]*\)/g, "").trim(),
      location.city?.replace(/\s*\([^)]*\)/g, "").trim(),
    ]
      .filter(Boolean)
      .map((t) => String(t).toLowerCase().replace(/\s+/g, ""));

    const combined: string[] = [];
    const seen = new Set<string>();
    for (const list of extractedLists) {
      for (const name of list) {
        const cleanBase = name.replace(/\s*\([^)]*\)/g, "").trim();
        const normalized = cleanBase.toLowerCase().replace(/\s+/g, "");
        if (
          !normalized ||
          areaTokens.some(
            (area) =>
              area === normalized ||
              (area.length >= 4 &&
                normalized.startsWith(area) &&
                normalized.length <= area.length + 3),
          )
        ) {
          continue;
        }
        const key = cleanBase.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(cleanBase);
        }
      }
    }
    return combined.slice(0, 6);
  }

  private async searchNominatimNearby(
    query: string,
    latitude: number,
    longitude: number,
  ): Promise<NearbyPlaceResult[]> {
    const term = resolveNominatimCategoryTerm(query);
    if (!term) return [];

    // ~5 km bounding box around approximate coordinates
    const deltaLat = 0.045;
    const deltaLon = 0.055;
    const viewbox = `${(longitude - deltaLon).toFixed(4)},${(latitude + deltaLat).toFixed(4)},${(longitude + deltaLon).toFixed(4)},${(latitude - deltaLat).toFixed(4)}`;

    const response = await axios.get(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term)}&format=jsonv2&addressdetails=1&bounded=1&viewbox=${viewbox}&limit=10`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "ShivAi-Mobile-Assistant/1.0",
        },
        timeout: 5500,
      },
    );

    const rows: any[] = Array.isArray(response.data) ? response.data : [];
    const places: NearbyPlaceResult[] = [];

    for (const row of rows) {
      if (
        /^(?:boundary|place|highway)$/i.test(String(row?.category || "")) ||
        /^(?:administrative|village|town|city|suburb|county)$/i.test(
          String(row?.type || row?.addresstype || ""),
        )
      ) {
        continue;
      }
      const name = String(row?.name || "").trim();
      const elLat = parseFloat(row?.lat);
      const elLon = parseFloat(row?.lon);
      if (!name || Number.isNaN(elLat) || Number.isNaN(elLon)) continue;

      const distanceMeters = haversineDistanceMeters(
        latitude,
        longitude,
        elLat,
        elLon,
      );
      const addr = row.address || {};
      const addressParts = [
        addr.road,
        addr.neighbourhood || addr.suburb,
        addr.city || addr.town,
      ].filter(Boolean);

      places.push({
        name,
        category: String(row.type || row.category || term).replace(/_/g, " "),
        address: addressParts.join(", "),
        distanceMeters,
        latitude: elLat,
        longitude: elLon,
      });
    }

    return places;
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
