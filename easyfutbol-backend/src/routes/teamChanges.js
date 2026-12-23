// Cambio de equipo en un partido: pedirlo es de Plus, aceptarlo es de cualquiera.
import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middlewares/auth.js';
import {
  acceptTeamChange,
  adminSwapTeamChange,
  cancelTeamChange,
  declineTeamChange,
  getTeamChangeState,
  listOpenTeamChangeMatches,
  listTeamChanges,
  requestTeamChange,
  TeamChangeError,
  undoTeamChange,
} from '../services/teamChangeService.js';

const router = Router();

const route = (work) => async (req, res) => {
  try {
    const id = req.params.id === undefined ? null : Number(req.params.id);
    if (id !== null && (!Number.isInteger(id) || id <= 0)) return res.status(400).json({ ok: false, msg: 'ID inválido' });
    return res.json({ ok: true, ...await work(req, id) });
  } catch (error) {
    if (error instanceof TeamChangeError) return res.status(error.status).json({ ok: false, code: error.code, msg: error.message });
    console.error(`[${req.method} ${req.path}]`, error);
    return res.status(500).json({ ok: false, msg: 'No se pudo gestionar el cambio de equipo' });
  }
};

router.get('/matches/:id/team-change', requireAuth, route(async (req, matchId) => ({ data: await getTeamChangeState({ matchId, userId: req.user.id }) })));
router.post('/matches/:id/team-change', requireAuth, route((req, matchId) => requestTeamChange({ matchId, userId: req.user.id })));
router.delete('/matches/:id/team-change', requireAuth, route((req, matchId) => cancelTeamChange({ matchId, userId: req.user.id })));
router.post('/team-changes/:id/accept', requireAuth, route((req, requestId) => acceptTeamChange({ requestId, userId: req.user.id })));
router.post('/team-changes/:id/decline', requireAuth, route((req, requestId) => declineTeamChange({ requestId, userId: req.user.id })));

router.get('/admin/team-changes', requireAuth, requireAdmin, route(async () => ({ open: await listOpenTeamChangeMatches() })));
router.get('/admin/team-changes/match/:id', requireAuth, requireAdmin, route(async (req, matchId) => ({ items: await listTeamChanges(matchId) })));
router.post('/admin/team-changes/:id/swap', requireAuth, requireAdmin, route((req, requestId) => adminSwapTeamChange({ requestId, inscriptionId: req.body?.inscription_id, adminId: req.user.id })));
router.post('/admin/team-changes/:id/undo', requireAuth, requireAdmin, route((req, requestId) => undoTeamChange({ requestId, adminId: req.user.id })));

export default router;
