const RSS_URL =
  "https://news.google.com/rss/search?q=artificial+intelligence&hl=en-US&gl=US&ceid=US:en";
const CACHE_TTL_MS = 10 * 60 * 1000;

let cache = {
  items: null,
  updatedAt: 0,
};

function decodeHtmlEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function extractTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeHtmlEntities(match[1]) : "";
}

function formatShortDate(pubDate) {
  const parsed = new Date(pubDate);
  if (Number.isNaN(parsed.getTime())) return "Recent";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function parseRssItems(xml, limit = 4) {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const parsed = itemMatches.map((itemXml) => {
    const rawTitle = extractTag(itemXml, "title");
    const source = extractTag(itemXml, "source");
    const link = extractTag(itemXml, "link");
    const pubDate = extractTag(itemXml, "pubDate");
    const timestamp = new Date(pubDate).getTime() || 0;

    // Google News RSS titles often end with " - Publisher"
    const cleanTitle =
      source && rawTitle.endsWith(` - ${source}`)
        ? rawTitle.slice(0, -(` - ${source}`.length)).trim()
        : rawTitle;

    return {
      title: cleanTitle || rawTitle,
      date: formatShortDate(pubDate),
      timestamp,
      source: source || "AI News",
      summary: source ? `Reported by ${source}.` : "Latest update in AI.",
      url: link,
    };
  });

  return parsed
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit)
    .map(({ timestamp, ...item }) => item);
}

async function summarizeWithGemini(items) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || items.length === 0) return items;

  try {
    const prompt = [
      "For each AI news headline below, write one concise 1-sentence summary (under 110 characters).",
      "Return ONLY a JSON array of strings in the exact same order.",
      JSON.stringify(items.map((i) => `${i.title} (${i.source})`)),
    ].join("\n");

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    if (!res.ok) return items;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return items;

    const summaries = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(summaries)) return items;

    return items.map((item, idx) => ({
      ...item,
      summary:
        typeof summaries[idx] === "string" && summaries[idx].trim()
          ? summaries[idx].trim()
          : item.summary,
    }));
  } catch (err) {
    console.error("Gemini summarization skipped:", err.message);
    return items;
  }
}

async function getAiNews(req, res) {
  const forceRefresh = req.query.refresh === "true";
  const now = Date.now();

  if (!forceRefresh && cache.items && now - cache.updatedAt < CACHE_TTL_MS) {
    return res.json({
      items: cache.items,
      updatedAt: new Date(cache.updatedAt).toISOString(),
      cached: true,
    });
  }

  try {
    const rssRes = await fetch(RSS_URL, {
      headers: { "User-Agent": "SlotLock-NewsBot/1.0" },
    });
    if (!rssRes.ok) {
      throw new Error(`RSS request failed with status ${rssRes.status}`);
    }

    const xml = await rssRes.text();
    let items = parseRssItems(xml, 4);
    items = await summarizeWithGemini(items);

    cache = { items, updatedAt: now };

    return res.json({
      items,
      updatedAt: new Date(now).toISOString(),
      cached: false,
    });
  } catch (err) {
    console.error("Error fetching AI news:", err.message);
    if (cache.items) {
      return res.json({
        items: cache.items,
        updatedAt: new Date(cache.updatedAt).toISOString(),
        cached: true,
      });
    }
    return res.status(502).json({ error: "Unable to fetch live AI news." });
  }
}

module.exports = { getAiNews };
