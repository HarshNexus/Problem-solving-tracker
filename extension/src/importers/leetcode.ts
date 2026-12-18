// Reads the signed-in user's past Accepted submissions from LeetCode. Must run inside a leetcode.com page (see leetcode-import.ts): from the
// extension's background LeetCode/Cloudflare answers 403, but a same-origin request from the page is a normal browser request.
type Item = { platform: 'LeetCode'; leetcodeId?: number; title: string; slug: string; url: string; difficulty: 'Easy' | 'Medium' | 'Hard'; language: string; topics?: string[]; solvedAt: string };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const LOGIN_HINT = 'Log in to leetcode.com in this browser (open the site once), then try again.';

const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? '';
async function getJson(url: string, init?: RequestInit) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, { credentials: 'include', ...init, headers: { ...(init?.headers as Record<string, string>), ...(init?.method === 'POST' ? { 'x-csrftoken': csrf() } : {}) } });
    if (response.status === 429) { await sleep(2000 * (attempt + 1)); continue; }   // rate limited: back off and retry
    if (response.status === 401 || response.status === 403) throw new Error(LOGIN_HINT);
    if (!response.ok) throw new Error(`LeetCode returned ${response.status}`);
    return response.json();
  }
  throw new Error('LeetCode is rate-limiting requests. Try again in a few minutes.');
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

export async function fetchLeetCodeHistory(onProgress: (found: number) => void): Promise<Item[]> {
  const first = new Map<string, { timestamp: number; lang: string; title: string }>();   // earliest Accepted per problem
  let offset = 0;
  for (let page = 0; page < 500; page++) {
    const data = await getJson(`https://leetcode.com/api/submissions/?offset=${offset}&limit=100`);
    for (const s of data.submissions_dump ?? []) {
      if (s.status_display !== 'Accepted' || !s.title_slug) continue;
      const known = first.get(s.title_slug);
      if (!known || s.timestamp < known.timestamp) first.set(s.title_slug, { timestamp: s.timestamp, lang: s.lang_name || s.lang || 'Unknown', title: s.title });
    }
    onProgress(first.size);
    if (!data.has_next) break;
    offset += (data.submissions_dump?.length || 20);   // use what the server actually returned (it may cap the page size)
    await sleep(150);
  }
  const catalog = await problemDetails([...first.keys()]).catch(() => new Map<string, never>());   // difficulty/topics are nice-to-have: still import without them
  return [...first].map(([slug, s]) => { const info = catalog.get(slug); return { platform: 'LeetCode' as const, leetcodeId: info?.id, title: info?.title ?? s.title, slug, url: `https://leetcode.com/problems/${slug}/`, difficulty: info?.difficulty ?? 'Medium', language: s.lang, topics: info?.topics, solvedAt: new Date(s.timestamp * 1000).toISOString() }; });
}
