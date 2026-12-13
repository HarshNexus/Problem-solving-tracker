import { useEffect, useState } from 'react';
import { api, getCached } from '../services/api';
import type { CommunityUser } from '../types';

type Data = { totalUsers: number; totalSolved: number; users: CommunityUser[] };

export default function Community() {
  const [data, setData] = useState<Data | undefined>(() => getCached<Data>('/community'));
  const [error, setError] = useState('');
  const [profile, setProfile] = useState<CommunityUser | null>(null);
  const load = () => { setError(''); api.community().then(setData).catch(e => setError(e.message)); };
  useEffect(load, []);
  const open = (id: string) => api.communityUser(id).then(setProfile).catch(e => setError(e.message));

  return <main className="shell page-shell">
    <div className="page-intro"><span className="eyebrow">COMMUNITY</span><h1>Community</h1><p className="muted">Everyone on DSA Tracker, ranked by problems solved.</p></div>
    {error && <div className="state error">{error}<button onClick={load}>Retry</button></div>}
    {!data && !error && <p className="state">Loading community…</p>}
    {data && <section className="panel">
      <div className="panel-title"><h2>Leaderboard</h2><span className="muted">{data.totalUsers} users · {data.totalSolved} problems solved</span></div>
      <div className="table-wrap"><table><thead><tr><th>Rank</th><th>User</th><th>Solved</th><th>Easy</th><th>Medium</th><th>Hard</th></tr></thead><tbody>
        {data.users.map(u => <tr key={u.id} onClick={() => void open(u.id)}><td>#{u.rank}</td><td className="title"><button className="link-button" onClick={e => { e.stopPropagation(); void open(u.id); }}>{u.name}</button></td><td>{u.total}</td><td><span className="badge easy">{u.easy}</span></td><td><span className="badge medium">{u.medium}</span></td><td><span className="badge hard">{u.hard}</span></td></tr>)}
      </tbody></table></div>
    </section>}
    {profile && <section className="panel">
      <div className="panel-title"><h2>{profile.name}</h2><button onClick={() => setProfile(null)}>Close</button></div>
      <p className="muted">Rank #{profile.rank} · Joined {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} · {profile.total} solved</p>
      <p><span className="badge easy">Easy {profile.easy}</span> <span className="badge medium">Medium {profile.medium}</span> <span className="badge hard">Hard {profile.hard}</span></p>
    </section>}
  </main>;
}
