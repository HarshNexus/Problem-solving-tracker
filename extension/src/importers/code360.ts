// Reads the signed-in user's solved problems from Code360 (naukri.com/code360). Must run inside a naukri.com page (see history-import.ts): the API is same-origin and uses the user's session.
type Item = { platform: 'Code360'; questionNumber: string; title: string; slug: string; url: string; solvedAt?: string };
type Submission = { offering_id: number; problem_name: string; solved_at?: string };
const LOGIN_HINT = 'Log in to Code360 in this browser (open your profile page once), then try again.';
const slugOf = (name: string, id: number) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}_${id}`;   // same shape as the problem URLs

// The response has no difficulty, so the backend files new problems as Easy (what the live tracker does too) and leaves ones it already knows untouched.
export async function fetchCode360History(onProgress: (found: number) => void, since?: string): Promise<Item[]> {
  const cutoff = since ? Date.parse(since) - 86400000 : 0;
  const seen = new Map<number, Item>();
  let reachedOld = false;
  for (let page = 1; page <= 200; page++) {
    const response = await fetch(`https://www.naukri.com/code360/api/v3/public_section/profile/view_solved_problems?page=${page}&request_differentiator=${Date.now()}&app_context=publicsection&naukri_request=true`, { credentials: 'include' });
    if (response.status === 401 || response.status === 403) throw new Error(LOGIN_HINT);
    if (page > 1 && (response.status === 400 || response.status === 404)) break;   // past the last page
    if (!response.ok) throw new Error(`Code360 returned ${response.status}`);
    const rows: Submission[] = (await response.json())?.data?.problem_submissions ?? [];
    const before = seen.size;
    for (const row of rows) {
      if (!row.offering_id || !row.problem_name || seen.has(row.offering_id)) continue;
      if (cutoff && row.solved_at && Date.parse(row.solved_at) < cutoff) { reachedOld = true; continue; }   // the list is newest first
      const slug = slugOf(row.problem_name, row.offering_id);
      seen.set(row.offering_id, { platform: 'Code360', questionNumber: String(row.offering_id), title: row.problem_name, slug, url: `https://www.naukri.com/code360/problems/${slug}`, solvedAt: row.solved_at });
    }
    onProgress(seen.size);
    if (reachedOld || seen.size === before) break;   // empty page, or the server repeating the last one
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return [...seen.values()];
}
