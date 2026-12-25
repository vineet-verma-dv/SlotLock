const GEMINI_MODEL = "gemini-3.5-flash-lite";
const SYSTEM_PROMPT =
  "You are SlotLock AI, a helpful coding and repository assistant built into SlotLock. Give clear, concise, practical answers.";

async function chatWithAi(req, res) {
  const { message, history = [] } = req.body || {};
  const trimmed = typeof message === "string" ? message.trim() : "";

  if (!trimmed) {
    return res.status(400).json({ error: "Message is required." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res
      .status(503)
      .json({ error: "AI chat is not configured (missing GEMINI_API_KEY)." });
  }

  try {
    const recentHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter((m) => m && typeof m.text === "string" && m.text.trim())
          .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.text.trim().slice(0, 2000) }],
          }))
      : [];

    const contents = [
      ...recentHistory,
      { role: "user", parts: [{ text: trimmed.slice(0, 2000) }] },
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error("Gemini chat error:", response.status, errText);
      return res
        .status(502)
        .json({ error: "AI service returned an error. Please try again." });
    }

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!reply) {
      return res
        .status(502)
        .json({ error: "AI returned an empty response. Please try again." });
    }

    res.json({ reply });
  } catch (err) {
    console.error("Error in chatWithAi:", err.message);
    res.status(500).json({ error: "Could not reach AI service." });
  }
}

module.exports = { chatWithAi };
