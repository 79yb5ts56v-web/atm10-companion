import type { Settings } from '../db';

export interface Turn { role: 'user' | 'assistant'; text: string }
export interface Provider { name: string; reply(system: string, turns: Turn[]): Promise<string> }

async function post(name: string, url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
    .catch(() => { throw new Error(`Couldn’t reach ${name}. Check your connection, or use Copy to Claude instead.`); });
  if (res.ok) return res.json();
  if (res.status === 429) throw new Error(`${name}’s usage limit is reached for now. Try later, or use Copy to Claude.`);
  if (res.status === 401 || res.status === 403) throw new Error(`${name} rejected the API key. Check it in Settings.`);
  const detail = await res.json().then((j) => j?.error?.message as string).catch(() => '');
  throw new Error(`${name} returned an error (${res.status}). ${detail ?? ''}`.trim());
}

export function providerFor(s: Settings): Provider | null {
  if (s.provider === 'gemini' && s.geminiKey)
    return {
      name: 'Gemini',
      async reply(system, turns) {
        const json = await post('Gemini', `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.geminiModel)}:generateContent`,
          { 'x-goog-api-key': s.geminiKey },
          { systemInstruction: { parts: [{ text: system }] }, contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] })) });
        const text = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('');
        if (!text) throw new Error('Gemini sent back an empty answer. Try rewording the question.');
        return text;
      },
    };
  if (s.provider === 'claude' && s.claudeKey)
    return {
      name: 'Claude',
      async reply(system, turns) {
        const json = await post('Claude', 'https://api.anthropic.com/v1/messages',
          { 'x-api-key': s.claudeKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          { model: s.claudeModel, max_tokens: 1500, system, messages: turns.map((t) => ({ role: t.role, content: t.text })) });
        const text = json?.content?.map((b: { text?: string }) => b.text ?? '').join('');
        if (!text) throw new Error('Claude sent back an empty answer. Try again.');
        return text;
      },
    };
  return null;
}
