import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './Landing.css';

const FONTS = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap';
const HEADLINE = ['Stop', 'losing', 'track', 'of', 'the', 'problems', "you've", 'solved.'];
const HEAT = ['#2A1F1A', '#6B3A24', '#B4552F', '#FF7A45'];
// 24 weeks x 7 days of fixed sample activity (generated, not hand-typed).
const CELLS = Array.from({ length: 168 }, (_, i) => { const col = Math.floor(i / 7), v = (Math.sin(i * 12.9898) * 43758.5453) % 1, r = v < 0 ? v + 1 : v; return { color: HEAT[r < 0.42 ? 0 : r < 0.66 ? 1 : r < 0.88 ? 2 : 3], delay: 1.1 + col * 0.034 }; });

const Svg = ({ children }: { children: ReactNode }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF7A45" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
const FEATURES: [string, ReactNode, ReactNode][] = [
  ['Browser extension', <Svg><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></Svg>, 'Connect the extension and your solved problems land in the tracker without retyping them.'],
  ['Streaks that stick', <Svg><path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/></Svg>, 'Current and longest streak, plus today, this week and this month at a glance.'],
  ['Revision queue', <Svg><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/></Svg>, 'See which problems are due for revision and clear them before they fade.'],
  ['12-month activity map', <Svg><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></Svg>, 'A heatmap of your daily practice, so consistency is visible, not a guess.'],
  ['Easy, Medium, Hard split', <Svg><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></Svg>, 'Know how your solved count breaks down by difficulty, in one colour-coded bar.'],
  ['Jump anywhere fast', <Svg><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></Svg>, <>Press <span className="lp-kbd">/</span> to search and jump to any page or problem.</>],
];
type Row = { rank: number; name: string; total: number; easy: number; medium: number; hard: number };
const AVATARS = ['#2B6F66', '#8A4A2E', '#7A5A1F', '#5B4B8A', '#8A2E4A'];
// Only shown if the live leaderboard can't be loaded (always labelled "Sample data").
const SAMPLE: Row[] = [{ rank: 1, name: 'Aarav', total: 142, easy: 68, medium: 54, hard: 20 }, { rank: 2, name: 'Meera', total: 118, easy: 60, medium: 44, hard: 14 }, { rank: 3, name: 'Rohan', total: 97, easy: 52, medium: 36, hard: 9 }];
const STEPS = [['Create your account', 'Sign up once so your progress is saved and always yours.'], ['Connect the extension', 'Solve problems as usual. They show up in your tracker.'], ['Review and revise', 'Check your dashboard, keep the streak, clear the revision queue.']];

export default function Landing() {
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState<{ rows: Row[]; live: boolean } | null>(null);

  // Fonts are only needed here, so they are loaded by this page instead of slowing down the rest of the app.
  useEffect(() => {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = FONTS; document.head.appendChild(link);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (smooth) document.documentElement.style.scrollBehavior = 'smooth';
    // The app's global html zoom and fixed body background make scrolling heavy; neutralise them on this page only.
    document.documentElement.classList.add('lp-root'); document.body.classList.add('lp-body');
    return () => { link.remove(); document.documentElement.style.scrollBehavior = ''; document.documentElement.classList.remove('lp-root'); document.body.classList.remove('lp-body'); };
  }, []);

  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.VITE_API_URL}/community/top`).then(r => r.json()).then(body => { const rows: Row[] = body?.data?.users ?? []; if (alive) setBoard(rows.length ? { rows, live: true } : { rows: SAMPLE, live: false }); }).catch(() => alive && setBoard({ rows: SAMPLE, live: false }));
    return () => { alive = false; };
  }, []);

  // One IntersectionObserver: .lp-rv elements animate in whenever they enter the viewport (scrolling down or up) and reset when they leave.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !('IntersectionObserver' in window)) return;
    el.classList.add('lp-js');
    const io = new IntersectionObserver(entries => entries.forEach(entry => {
      const target = entry.target as HTMLElement, visible = entry.intersectionRatio >= 0.1;
      target.classList.toggle('lp-in', visible);
      // Leaving through the top resets it above, so scrolling back up brings it in from above.
      if (!visible) target.classList.toggle('lp-above', entry.boundingClientRect.top < 0);
    }), { threshold: [0, 0.1], rootMargin: '0px 0px -8% 0px' });
    el.querySelectorAll<HTMLElement>('.lp-rv').forEach(node => { node.style.transitionDelay = `${Math.min(Array.prototype.indexOf.call(node.parentElement?.children ?? [], node), 4) * 110}ms`; io.observe(node); });
    return () => { io.disconnect(); el.classList.remove('lp-js'); };
  }, []);

  if (user) return <Navigate to="/dashboard" replace />;

  return <div className="lp" ref={root}>
    <div className="lp-progress" aria-hidden="true" />
    <div className="lp-wrap lp-nav">
      <div className="lp-brand"><img className="lp-logo" src="/dsa-tracker-logo.png" alt="" width="30" height="30"/>DSA Tracker</div>
      <nav className="lp-links" aria-label="Main">
        <a href="#features">Features</a><a href="#community">Community</a><a href="#how">How it works</a>
        <Link to="/login" style={{ color: '#F5EBDD' }}>Log in</Link>
        <Link className="lp-btn lp-btn-sm" to="/register">Get started</Link>
      </nav>
    </div>

    <header className="lp-wrap lp-hero">
      <div className="lp-hero-copy">
        <h1 className="lp-h1">{HEADLINE.map((word, i) => <span key={word}><span className="lp-w" style={{ animationDelay: `${0.1 + i * 0.07}s` }}>{i === HEADLINE.length - 1 ? <span className="lp-hl">{word}</span> : word}</span>{i < HEADLINE.length - 1 && ' '}</span>)}</h1>
        <p className="lp-lead lp-up" style={{ animationDelay: '.16s' }}>Log every DSA problem, keep your streak alive and revise at the right time. All in one dashboard, not scattered across sheets and tabs.</p>
        <div className="lp-actions lp-up" style={{ animationDelay: '.24s' }}><Link className="lp-btn" to="/register">Start tracking</Link><a className="lp-btn-ghost" href="#how">See how it works</a></div>
        <div className="lp-note lp-up" style={{ animationDelay: '.32s' }}>Free to use · Sign up in under a minute</div>
      </div>
      <div className="lp-preview-col lp-up" style={{ animationDelay: '.2s' }}>
        <div className="lp-preview" aria-label="Sample dashboard">
          <div className="lp-row">
            <div><div className="lp-small">Current streak</div><div className="lp-big"><span className="lp-count" style={{ '--lp-n': 12 } as React.CSSProperties} /> <small>days</small></div></div>
          </div>
          <div className="lp-tiles">
            <div className="lp-tile"><span>Total solved</span><b className="lp-count" style={{ '--lp-n': 142 } as React.CSSProperties} /></div>
            <div className="lp-tile"><span>This week</span><b>9</b></div>
            <div className="lp-tile"><span>Revisions due</span><b style={{ color: '#FF7A45' }}>3</b></div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="lp-bar"><i style={{ width: '48%', background: '#4FD1C1' }} /><i style={{ width: '38%', background: '#F2B544' }} /><i style={{ width: '14%', background: '#F26B5B' }} /></div>
            <div className="lp-legend"><span>68 Easy</span><span>54 Med</span><span>20 Hard</span></div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="lp-small" style={{ fontSize: 12 }}>Daily activity · last 12 months</div>
            <div className="lp-heat" aria-hidden="true">{CELLS.map((cell, i) => <i key={i} style={{ background: cell.color, animationDelay: `${cell.delay.toFixed(2)}s` }} />)}</div>
          </div>
        </div>
      </div>
    </header>

    <section className="lp-problem"><div className="lp-wrap">
      <h2 className="lp-h2 lp-rv">Solving is half the job. Remembering is the other half.</h2>
      <p className="lp-rv">Problems end up in LeetCode history, a notes app and a half-updated spreadsheet. A week later you can't say what you solved or what to revisit. DSA Tracker keeps it all in one place.</p>
    </div></section>

    <section id="features" className="lp-wrap lp-section">
      <div className="lp-eyebrow lp-rv">Features</div>
      <h2 className="lp-h2 lp-rv">Everything for steady DSA prep, nothing extra.</h2>
      <div className="lp-grid">{FEATURES.map(([title, icon, text]) => <div className="lp-card lp-feature lp-rv" key={title}><div className="lp-icon">{icon}</div><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>

    <section id="community" className="lp-wrap lp-section lp-community">
      <div className="lp-community-copy">
        <div className="lp-eyebrow lp-rv">Community</div>
        <h2 className="lp-h2 lp-rv">Grind together, not alone.</h2>
        <p className="lp-rv">DSA gets easier with people around you. See how many people are practising on DSA Tracker and where you rank among them.</p>
        <div className="lp-bullets lp-rv">
          {['A leaderboard of everyone, ranked by problems solved', 'Easy, Medium and Hard counts for every user', 'Open any profile to see their rank and when they joined'].map(text => <div key={text}><i />{text}</div>)}
        </div>
        <div className="lp-actions lp-rv" style={{ marginTop: 8 }}><Link className="lp-btn" to="/register">Join the community</Link></div>
      </div>
      <div className="lp-board-col lp-rv">
        <div className="lp-board" aria-label="Sample leaderboard">
          <div className="lp-board-head"><h3>Leaderboard</h3>{board && <span className="lp-pill">{board.live ? 'Live' : 'Sample data'}</span>}</div>
          {(board?.rows ?? [null, null, null]).map((row, i) => row ? <div className="lp-user" key={row.rank + row.name}>
            <span className="lp-rank">#{row.rank}</span><span className="lp-avatar" style={{ background: AVATARS[i % AVATARS.length] }}>{row.name[0]}</span>
            <span className="lp-user-name">{row.name}<span>{row.total} solved</span></span>
            <span className="lp-emh"><span style={{ color: '#4FD1C1' }}>{row.easy}</span><span style={{ color: '#F2B544' }}>{row.medium}</span><span style={{ color: '#F26B5B' }}>{row.hard}</span></span>
          </div> : <div className="lp-user lp-skel" key={i} />)}
        </div>
      </div>
    </section>

    <section id="how" className="lp-wrap lp-section" style={{ paddingTop: 80 }}>
      <div className="lp-eyebrow lp-rv">How it works</div>
      <h2 className="lp-h2 lp-rv">Up and running in three steps.</h2>
      <div className="lp-steps">{STEPS.map(([title, text], i) => <div className="lp-step lp-rv" key={title}><b>0{i + 1}</b><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>

    <div className="lp-wrap lp-cta-wrap"><div className="lp-cta lp-rv">
      <h2 className="lp-h2">Start your streak today.</h2>
      <p>Your next 100 problems will count for more when you can see them.</p>
      <Link className="lp-btn" to="/register" style={{ padding: '14px 30px' }}>Create your account</Link>
      <Link to="/login" style={{ fontSize: 14 }}>Already have one? Log in</Link>
    </div></div>

    <footer className="lp-foot"><div className="lp-wrap"><div>DSA Tracker</div><a href="https://github.com/HarshNexus/leetmvp" target="_blank" rel="noreferrer">GitHub</a></div></footer>
  </div>;
}
