// Reads the signed-in user's past Accepted submissions from LeetCode. Must run inside a leetcode.com page (see leetcode-import.ts): from the
// extension's background LeetCode/Cloudflare answers 403, but a same-origin request from the page is a normal browser request.
type Item = { platform: 'LeetCode'; leetcodeId?: number; title: string; slug: string; url: string; difficulty: 'Easy' | 'Medium' | 'Hard'; language: string; topics?: string[]; solvedAt: string };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const LOGIN_HINT = 'Log in to leetcode.com in this browser (open the site once), then try again.';

const CHECKPOINT = 'lcCheckpoint';
const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? '';
const BLOCKED_HINT = 'LeetCode blocked the request (too many requests, or its browser check). Wait a minute and try again; if it keeps failing, open leetcode.com, make sure you are logged in, and retry.';
// 403 and 429 both come back from LeetCode's rate limit / Cloudflare check, not only from a logged-out session, so back off and retry before giving up.
async function getJson(url: string, init?: RequestInit, tries = 5) {
  for (let attempt = 0; attempt < tries; attempt++) {
    const response = await fetch(url, { credentials: 'include', ...init, headers: { ...(init?.headers as Record<string, string>), ...(init?.method === 'POST' ? { 'x-csrftoken': csrf() } : {}) } });
    if (response.status === 401) throw new Error(LOGIN_HINT);
    if (response.status === 403 || response.status === 429) { if (attempt === tries - 1) throw new Error(BLOCKED_HINT); await sleep(3000 * (attempt + 1)); continue; }
    if (!response.ok) throw new Error(`LeetCode returned ${response.status}`);
    return response.json();
  }
}

// Difficulty / number / topics for just the solved slugs: 30 aliased `question(...)` lookups per request (LeetCode caps list queries at 100
// and resets connections on parallel bursts, so this stays small and sequential).
async function problemDetails(slugs: string[]) {
  const info = new Map<string, { id: number; difficulty: Item['difficulty']; title: string; topics: string[] }>();
  const safe = slugs.filter(slug => /^[a-z0-9-]+$/i.test(slug));
  for (let i = 0; i < safe.length; i += 30) {
    const chunk = safe.slice(i, i + 30);
    const query = `query{${chunk.map((slug, j) => `q${j}:question(titleSlug:"${slug}"){questionFrontendId difficulty title topicTags{name}}`).join(' ')}}`;
    const body = await getJson('https://leetcode.com/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
    chunk.forEach((slug, j) => { const q = body?.data?.[`q${j}`]; if (q) info.set(slug, { id: Number(q.questionFrontendId), difficulty: q.difficulty, title: q.title, topics: (q.topicTags ?? []).map((t: { name: string }) => t.name) }); });
    await sleep(200);
  }
  return info;
}

export async function fetchLeetCodeHistory(onProgress: (found: number) => void, since?: string): Promise<Item[]> {
  const cutoff = since ? Date.parse(since) / 1000 - 86400 : 0;   // submissions come newest first; a day of slack covers time-zone and late-grading edges
  const first = new Map<string, { timestamp: number; lang: string; title: string }>();   // earliest Accepted per problem
  let offset = 0;
  // A full scan that was cut short (rate limit, closed tab) resumes from its last page instead of starting over.
  const saved = cutoff ? undefined : (await chrome.storage.local.get(CHECKPOINT))[CHECKPOINT] as { at: number; offset: number; first: [string, { timestamp: number; lang: string; title: string }][] } | undefined;
  if (saved && Date.now() - saved.at < 30 * 60 * 1000) { offset = saved.offset; saved.first.forEach(([slug, s]) => first.set(slug, s)); }
  for (let page = 0; page < 500; page++) {
    const data = await getJson(`https://leetcode.com/api/submissions/?offset=${offset}&limit=100`, undefined, offset === 0 ? 3 : 5);   // the first page is also where a logged-out session shows up: fail sooner
    for (const s of data.submissions_dump ?? []) {
      if (s.status_display !== 'Accepted' || !s.title_slug) continue;
      const known = first.get(s.title_slug);
      if (!known || s.timestamp < known.timestamp) first.set(s.title_slug, { timestamp: s.timestamp, lang: s.lang_name || s.lang || 'Unknown', title: s.title });
    }
    onProgress(first.size);
    const latest = data.submissions_dump ?? [];
    if (cutoff && latest.length && latest.every((s: { timestamp: number }) => s.timestamp < cutoff)) break;   // nothing newer than the last import beyond this point
    if (!data.has_next) break;
    offset += (data.submissions_dump?.length || 20);   // use what the server actually returned (it may cap the page size)
    if (!cutoff) await chrome.storage.local.set({ [CHECKPOINT]: { at: Date.now(), offset, first: [...first] } });
    await sleep(300);
  }
  await chrome.storage.local.remove(CHECKPOINT);
  if (cutoff) for (const [slug, s] of first) if (s.timestamp < cutoff) first.delete(slug);   // keep only what is new, so no details are fetched for old problems
  const catalog = await problemDetails([...first.keys()]).catch(() => new Map<string, never>());   // difficulty/topics are nice-to-have: still import without them
  return [...first].map(([slug, s]) => { const info = catalog.get(slug); return { platform: 'LeetCode' as const, leetcodeId: info?.id, title: info?.title ?? s.title, slug, url: `https://leetcode.com/problems/${slug}/`, difficulty: info?.difficulty ?? 'Medium', language: s.lang, topics: info?.topics, solvedAt: new Date(s.timestamp * 1000).toISOString() }; });
}
