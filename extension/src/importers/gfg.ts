// Reads the signed-in user's solved problems from GeeksforGeeks. Must run inside a geeksforgeeks.org page (see history-import.ts):
// the API only allows that origin and needs the user's session cookie.
type Item = { platform: 'GeeksforGeeks'; questionNumber: string; title: string; slug: string; url: string; difficulty: 'Easy' | 'Medium' | 'Hard'; language: string; solvedAt?: string };
const LOGIN_HINT = 'Log in to geeksforgeeks.org and open your profile page (refresh it once), then try again.';
const DIFFICULTY = { school: 'Easy', basic: 'Easy', easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
const LANGUAGE: Record<string, string> = { cpp: 'C++', python3: 'Python3', python: 'Python', java: 'Java', c: 'C', csharp: 'C#', javascript: 'JavaScript' };   // match the names the live tracker uses

const handle = () => decodeURIComponent(location.pathname.match(/^\/(?:profile|user)\/([^/?#]+)/)?.[1] ?? document.cookie.match(/(?:^|;\s*)gfguserName=([^;]+)/i)?.[1] ?? '');

export async function fetchGfgHistory(onProgress: (found: number) => void): Promise<Item[]> {
  const user = handle();
  if (!user) throw new Error(LOGIN_HINT);
  // Same call the profile's "Coding Score" tab makes. Empty requestType returns every solved problem, grouped by difficulty.
  const response = await fetch('https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle: user, requestType: '', year: '', month: '' }) });
  if (response.status === 401 || response.status === 403) throw new Error(LOGIN_HINT);
  if (!response.ok) throw new Error(`GeeksforGeeks returned ${response.status}`);
  const result = (await response.json())?.result as Record<string, Record<string, { slug: string; pname: string; lang?: string; user_subtime?: string }>> | undefined;
  const items: Item[] = [];
  for (const [level, problems] of Object.entries(result ?? {})) {
    for (const p of Object.values(problems ?? {})) {
      if (!p?.slug || !p.pname) continue;
      const solved = new Date(`${(p.user_subtime ?? '').replace(' ', 'T')}+05:30`);   // GFG times are India time
      items.push({ platform: 'GeeksforGeeks', questionNumber: p.slug, title: p.pname, slug: p.slug, url: `https://www.geeksforgeeks.org/problems/${p.slug}/1`, difficulty: DIFFICULTY[level.toLowerCase() as keyof typeof DIFFICULTY] ?? 'Easy', language: LANGUAGE[p.lang ?? ''] ?? p.lang ?? 'Unknown', solvedAt: isNaN(+solved) ? undefined : solved.toISOString() });
    }
  }
  onProgress(items.length);
  return items;
}
