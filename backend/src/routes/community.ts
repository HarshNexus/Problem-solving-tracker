import { Router } from 'express';
import { Types } from 'mongoose';
import { User } from '../models/User';
import { SolvedProblem } from '../models/SolvedProblem';
import { requireAuth } from '../middleware/auth';

const router = Router();

// Public-safe view of every user (name only, never email), ranked by solved count.
async function ranking() {
  const counts = await SolvedProblem.aggregate([
    { $lookup: { from: 'problems', localField: 'problemId', foreignField: '_id', as: 'p' } },
    { $group: { _id: '$userId', total: { $sum: 1 },
      easy: { $sum: { $cond: [{ $in: ['Easy', '$p.difficulty'] }, 1, 0] } },
      medium: { $sum: { $cond: [{ $in: ['Medium', '$p.difficulty'] }, 1, 0] } },
      hard: { $sum: { $cond: [{ $in: ['Hard', '$p.difficulty'] }, 1, 0] } } } },
  ]);
  const byUser = new Map(counts.map(c => [String(c._id), c]));
  const users = await User.find().select('name createdAt').lean();
  const rows = users.map(u => {
    const id = String(u._id), c = byUser.get(id);
    return { id, name: u.name?.trim() || `Coder ${id.slice(-4)}`, joinedAt: u.createdAt, total: c?.total ?? 0, easy: c?.easy ?? 0, medium: c?.medium ?? 0, hard: c?.hard ?? 0 };
  }).sort((a, b) => b.total - a.total || b.hard - a.hard || +new Date(a.joinedAt) - +new Date(b.joinedAt));
  return rows.map(row => ({ ...row, rank: rows.findIndex(r => r.total === row.total) + 1 }));
}

// Public (no login) top list for the landing page: masked names ("Harsh K."), counts only - never ids or emails. Cached to keep it cheap.
let topCache: { at: number; users: unknown[] } | undefined;
router.get('/top', async (_req, res, next) => {
  try {
    if (!topCache || Date.now() - topCache.at > 60_000) {
      const rows = (await ranking()).filter(r => r.total > 0).slice(0, 5);
      topCache = { at: Date.now(), users: rows.map(r => { const [first, ...rest] = r.name.split(/\s+/); return { rank: r.rank, name: rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first, total: r.total, easy: r.easy, medium: r.medium, hard: r.hard }; }) };
    }
    res.json({ success: true, data: { users: topCache.users } });
  } catch (error) { next(error); }
});

router.use(requireAuth);
router.get('/', async (_req, res, next) => {
  try { const rows = await ranking(); res.json({ success: true, data: { totalUsers: rows.length, totalSolved: rows.reduce((s, r) => s + r.total, 0), users: rows.slice(0, 100) } }); }
  catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    const profile = (await ranking()).find(r => r.id === req.params.id);
    if (!profile) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    res.json({ success: true, data: profile });
  } catch (error) { next(error); }
});
export default router;
