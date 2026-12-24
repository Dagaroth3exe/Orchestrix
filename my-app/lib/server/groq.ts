import "server-only";

/** One JSON answer from Groq. Failures come back as a message that can be shown to the person. */
export async function askGroq(tag: string, system: string, user: string): Promise<{ data: Record<string, unknown> } | { error: string; status: number }> {
  if (!process.env.GROQ_API_KEY) return { error: "The AI isn't set up yet (GROQ_API_KEY is missing).", status: 503 };
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        temperature: 0,
        reasoning_effort: "low",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      console.error(`[${tag}] groq`, res.status, (await res.text()).slice(0, 500));
      if (res.status === 429) return { error: "The AI is busy right now. Try again in a minute.", status: 429 };
      return { error: "The AI couldn't handle that. Please try again.", status: 502 };
    }
    return { data: JSON.parse((await res.json()).choices?.[0]?.message?.content ?? "") };
  } catch (err) {
    console.error(`[${tag}]`, err);
    return { error: "The AI didn't answer. Please try again.", status: 502 };
  }
}
