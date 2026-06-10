import express from 'express';
import { verifyToken, requireRole } from '../middleware/auth.js';
import {
    getTipos, createTipo, updateTipo, deleteTipo,
    getMotivosMaestros, createMotivoMaestro, updateMotivoMaestro, deleteMotivoMaestro,
    getMotivosDetalle, createMotivoDetalle, updateMotivoDetalle, deleteMotivoDetalle,
    getAreas, createArea, updateArea, deleteArea,
    getTiposDefecto, createTipoDefecto, updateTipoDefecto, deleteTipoDefecto,
    getAprobadores, createAprobador, updateAprobador, deleteAprobador,
    getReferencias, createReferencia, updateReferencia, deleteReferencia,
} from '../controllers/configuracionController.js';

const router = express.Router();
router.use(verifyToken);

// Solo Admin puede modificar configuración
const adminOnly = requireRole([1]);

// Tipos de Solicitud
router.get('/tipos', getTipos);
router.post('/tipos', adminOnly, createTipo);
router.put('/tipos/:id', adminOnly, updateTipo);
router.delete('/tipos/:id', adminOnly, deleteTipo);

// Motivos Maestros
router.get('/motivos-maestros', getMotivosMaestros);
router.post('/motivos-maestros', adminOnly, createMotivoMaestro);
router.put('/motivos-maestros/:id', adminOnly, updateMotivoMaestro);
router.delete('/motivos-maestros/:id', adminOnly, deleteMotivoMaestro);

// Motivos Detalle
router.get('/motivos-detalle', getMotivosDetalle);
router.post('/motivos-detalle', adminOnly, createMotivoDetalle);
router.put('/motivos-detalle/:id', adminOnly, updateMotivoDetalle);
router.delete('/motivos-detalle/:id', adminOnly, deleteMotivoDetalle);

// Areas
router.get('/areas', getAreas);
router.post('/areas', adminOnly, createArea);
router.put('/areas/:id', adminOnly, updateArea);
router.delete('/areas/:id', adminOnly, deleteArea);

// Tipos de Defecto
router.get('/tipos-defecto', getTiposDefecto);
router.post('/tipos-defecto', adminOnly, createTipoDefecto);
router.put('/tipos-defecto/:id', adminOnly, updateTipoDefecto);
router.delete('/tipos-defecto/:id', adminOnly, deleteTipoDefecto);

// Aprobadores
router.get('/aprobadores', getAprobadores);
router.post('/aprobadores', adminOnly, createAprobador);
router.put('/aprobadores/:id', adminOnly, updateAprobador);
router.delete('/aprobadores/:id', adminOnly, deleteAprobador);

// Referencias (Ítems)
router.get('/referencias', getReferencias);
router.post('/referencias', adminOnly, createReferencia);
router.put('/referencias/:id', adminOnly, updateReferencia);
router.delete('/referencias/:id', adminOnly, deleteReferencia);

export default router;
