import { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import { X, Send, Clock, MessageSquare, AlertCircle, Factory, Building2, ArrowRightLeft, Paperclip, Download, FileText, Trash2, Tag, Image, ClipboardList, Plus, Save, CheckCircle2, Pencil, AlertTriangle, FlaskConical, Settings2 } from 'lucide-react';
import { ticketCode } from './utils/ticketCode';
import InvestigacionModal from './components/InvestigacionModal';
import ImageLightbox from './components/ImageLightbox';

const API = '/api';
// El autor puede corregir su comentario durante la primera hora. El servidor
// valida lo mismo (updateHistoryComment); aqui solo se decide que se muestra.
const VENTANA_EDICION_MIN = 60;
const authHdr = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const isImage = (mimeType) => mimeType && mimeType.startsWith('image/');

const PqrsDetail = ({ ticketId, user, onClose, onUpdate, onGestionarPlan }) => {
    const [ticket, setTicket] = useState(null);
    const [history, setHistory] = useState([]);
    const [attachments, setAttachments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [newComment, setNewComment] = useState('');
    const [commentFiles, setCommentFiles] = useState([]);
    const [nuevoEstado, setNuevoEstado] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const commentFileRef = useRef(null);
    const commentInputRef = useRef(null);

    // Image URLs & lightbox
    const [attachmentUrls, setAttachmentUrls] = useState({});
    // Indice (dentro de galleryImages) de la foto abierta en el visor, o null
    const [lightboxIndex, setLightboxIndex] = useState(null);
    const loadingUrlsRef = useRef(new Set());

    // Motivo Detalle
    const [motivosDetalle, setMotivosDetalle] = useState([]);
    const [motivoDetalleId, setMotivoDetalleId] = useState('');
    const [savingMotivo, setSavingMotivo] = useState(false);
    const canEditMotivo = user?.modules?.includes('motivos');

    // Planes de Acción
    const [planes, setPlanes] = useState([]);
    const [showPlanModal, setShowPlanModal] = useState(false);
    const [planForm, setPlanForm] = useState({ Que: '', Quien: '', FechaCompromiso: '' });
    const [savingPlan, setSavingPlan] = useState(false);
    const [showPlanesList, setShowPlanesList] = useState(false);
    const [aprobadores, setAprobadores] = useState([]);
    const canEditPlanes = [1, 2, 3].includes(user.roleId);
    const canEditInvestigacion = user?.roleId === 1 || user?.modules?.includes('investigacion');
    // Gestionar lleva a Analisis: solo tiene sentido si puede entrar alli
    const canVerAnalisis = user?.roleId === 1 || user?.modules?.includes('analisis');
    const [showInvestigacion, setShowInvestigacion] = useState(false);
    const [investigacionEstado, setInvestigacionEstado] = useState(null);
    const canDeleteHistory = user?.roleId === 1 || user?.modules?.includes('eliminar_historial');
    const canEditPqrs = user?.roleId === 1 || user?.modules?.includes('editar_pqrs');
    const canDeletePqrs = user?.roleId === 1 || user?.modules?.includes('eliminar_pqrs');

    // Tipo de Solicitud: visible para todos en la cabecera; solo el Admin lo
    // corrige (el servidor valida lo mismo en PUT /pqrs/:id/tipo-solicitud).
    const canEditTipoSolicitud = user?.roleId === 1;
    const [tiposSolicitud, setTiposSolicitud] = useState([]);
    const [savingTipo, setSavingTipo] = useState(false);

    // Edicion de comentarios propios (1 hora)
    const [editingHistoryId, setEditingHistoryId] = useState(null);
    const [editingComment, setEditingComment] = useState('');
    const [savingComment, setSavingComment] = useState(false);
    // Los minutos transcurridos los calcula la base de datos al cargar el
    // detalle; desde ahi se suma el tiempo que lleva abierta la ventana, para
    // no depender del reloj del equipo.
    const [fetchedAt, setFetchedAt] = useState(Date.now());
    const [ahora, setAhora] = useState(Date.now());

    // Edit PQRS info
    const [showEditModal, setShowEditModal] = useState(false);
    const [editForm, setEditForm] = useState({ Titulo: '', Descripcion: '', Prioridad: 'Media', Cliente_Nombre: '', NumeroFactura: '', AreaDetecta: '', OrdenProduccion: '', ValorReclamo: '', DocumentoTrazabilidad: '', Marca: '' });
    const [savingEdit, setSavingEdit] = useState(false);
    const [isDirty, setIsDirty] = useState(false);

    // Group attachments by HistoryId
    const attachmentsByHistoryId = useMemo(() => {
        const map = {};
        attachments.forEach(att => {
            const key = att.HistoryId || 'unlinked';
            if (!map[key]) map[key] = [];
            map[key].push(att);
        });
        return map;
    }, [attachments]);

    // Todas las fotos del ticket en el mismo orden en que se ven en el
    // historial (y al final las antiguas sin historial), para poder pasar de
    // una a otra en el visor.
    const galleryImages = useMemo(() => {
        const ordered = [
            ...history.flatMap(h => attachmentsByHistoryId[h.Id] || []),
            ...(attachmentsByHistoryId['unlinked'] || []),
        ];
        return ordered.filter(a => isImage(a.MimeType) && attachmentUrls[a.Id]);
    }, [history, attachmentsByHistoryId, attachmentUrls]);

    const openLightbox = (attId) => {
        const i = galleryImages.findIndex(a => a.Id === attId);
        if (i >= 0) setLightboxIndex(i);
    };

    useEffect(() => { fetchDetail(); }, [ticketId]);

    // Se refresca cada medio minuto para que el boton de editar desaparezca
    // solo al cumplirse la hora, sin tener que recargar.
    useEffect(() => {
        const t = setInterval(() => setAhora(Date.now()), 30000);
        return () => clearInterval(t);
    }, []);

    const minutosRestantes = (record) => {
        const transcurridos = record.MinutosDesdeCreacion != null
            ? record.MinutosDesdeCreacion + (ahora - fetchedAt) / 60000
            : (ahora - new Date(record.CreatedAt).getTime()) / 60000;
        return Math.floor(VENTANA_EDICION_MIN - transcurridos);
    };

    const puedeEditarComentario = (record) =>
        record.ActionType === 'Comentario' &&
        record.UserId === user?.id &&
        minutosRestantes(record) > 0;

    useEffect(() => {
        if (!canEditTipoSolicitud) return;
        axios.get(`${API}/configuracion/tipos`, { headers: authHdr() })
            .then(res => setTiposSolicitud(res.data))
            .catch(() => {});
    }, [canEditTipoSolicitud]);

    const handleChangeTipoSolicitud = async (nuevoId) => {
        if (!nuevoId || String(nuevoId) === String(ticket?.TipoSolicitudId || '')) return;
        const nombre = tiposSolicitud.find(t => String(t.Id) === String(nuevoId))?.Nombre || '';
        if (!window.confirm(`¿Cambiar el tipo de solicitud a "${nombre}"?`)) return;
        setSavingTipo(true);
        try {
            await axios.put(`${API}/pqrs/${ticketId}/tipo-solicitud`,
                { TipoSolicitudId: nuevoId },
                { headers: authHdr() }
            );
            fetchDetail();
            if (onUpdate) onUpdate();
        } catch (err) {
            alert(err.response?.data?.message || 'Error al cambiar el tipo de solicitud');
        } finally { setSavingTipo(false); }
    };

    useEffect(() => {
        axios.get(`${API}/configuracion/aprobadores`, { headers: authHdr() })
            .then(res => setAprobadores(res.data.filter(a => a.IsActive)))
            .catch(() => {});
    }, []);

    // Load SAS URLs for image attachments via batch endpoint
    useEffect(() => {
        const imageAtts = attachments.filter(att => isImage(att.MimeType) && !attachmentUrls[att.Id] && !loadingUrlsRef.current.has(att.Id));
        if (imageAtts.length === 0) return;

        const ids = imageAtts.map(a => a.Id);
        ids.forEach(id => loadingUrlsRef.current.add(id));

        axios.post(`${API}/pqrs/attachments/batch-urls`, { ids }, { headers: authHdr() })
            .then(res => {
                setAttachmentUrls(prev => {
                    const next = { ...prev };
                    Object.entries(res.data.urls).forEach(([id, data]) => {
                        next[id] = data.url;
                    });
                    return next;
                });
            })
            .catch(() => {})
            .finally(() => {
                ids.forEach(id => loadingUrlsRef.current.delete(id));
            });
    }, [attachments]);

    const fetchDetail = async () => {
        try {
            setLoading(true);
            const headers = authHdr();
            const [res, motivosRes] = await Promise.all([
                axios.get(`${API}/pqrs/${ticketId}`, { headers }),
                canEditMotivo ? axios.get(`${API}/configuracion/motivos-detalle`, { headers }) : Promise.resolve({ data: [] }),
            ]);
            setTicket(res.data.ticket);
            setHistory(res.data.history);
            setFetchedAt(Date.now());
            setAhora(Date.now());
            setAttachments(res.data.attachments || []);
            setNuevoEstado(res.data.ticket.Estado);
            setMotivoDetalleId(res.data.ticket.MotivoDetalleId || '');
            setMotivosDetalle(motivosRes.data.filter(m => m.IsActive));
            // Fetch planes de acción
            try {
                const planesRes = await axios.get(`${API}/planes-accion/ticket/${ticketId}`, { headers });
                setPlanes(planesRes.data);
            } catch { setPlanes([]); }
            // Estado de la investigación, para el rótulo del botón
            try {
                const invRes = await axios.get(`${API}/investigacion/ticket/${ticketId}`, { headers });
                setInvestigacionEstado(invRes.data?.Estado || null);
            } catch { setInvestigacionEstado(null); }
        } catch (err) {
            setError('Error al cargar los detalles del ticket');
        } finally {
            setLoading(false);
        }
    };

    const handleSaveMotivo = async () => {
        setSavingMotivo(true);
        try {
            await axios.put(`${API}/pqrs/${ticketId}/motivo`,
                { MotivoDetalleId: motivoDetalleId || null },
                { headers: authHdr() }
            );
            fetchDetail();
            if (onUpdate) onUpdate();
        } catch { alert('Error al guardar el motivo'); }
        finally { setSavingMotivo(false); }
    };

    const handleSavePlan = async () => {
        if (!planForm.Que?.trim()) return alert('El campo "Qué" es requerido');
        if (!planForm.Quien?.trim()) return alert('El campo "Quién" es requerido');
        if (!planForm.FechaCompromiso) return alert('La fecha compromiso es requerida');
        setSavingPlan(true);
        try {
            await axios.post(`${API}/planes-accion`, {
                TicketId: ticketId,
                ...planForm
            }, { headers: authHdr() });
            setShowPlanModal(false);
            setPlanForm({ Que: '', Quien: '', FechaCompromiso: '' });
            fetchDetail();
        } catch (e) { alert(e.response?.data?.message || 'Error al crear plan'); }
        finally { setSavingPlan(false); }
    };

    const handleDeleteHistory = async (historyId) => {
        if (!confirm('¿Estás seguro de eliminar este registro y todos sus adjuntos?')) return;
        try {
            await axios.delete(`${API}/pqrs/history/${historyId}`, { headers: authHdr() });
            fetchDetail();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar el registro'); }
    };

    const startEditComment = (record) => {
        setEditingHistoryId(record.Id);
        setEditingComment(record.Comment || '');
    };

    const cancelEditComment = () => {
        setEditingHistoryId(null);
        setEditingComment('');
    };

    const handleSaveComment = async (historyId) => {
        if (!editingComment.trim()) return alert('El comentario no puede quedar vacio');
        setSavingComment(true);
        try {
            await axios.put(API + '/pqrs/history/' + historyId, { Comment: editingComment }, { headers: authHdr() });
            cancelEditComment();
            fetchDetail();
        } catch (e) { alert(e.response?.data?.message || 'Error al editar el comentario'); }
        finally { setSavingComment(false); }
    };

    const handleDeleteAttachment = async (attachmentId) => {
        if (!confirm('¿Estás seguro de eliminar este archivo?')) return;
        try {
            await axios.delete(`${API}/pqrs/attachments/${attachmentId}`, { headers: authHdr() });
            fetchDetail();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar el adjunto'); }
    };

    const openEditModal = () => {
        setEditForm({
            Titulo: ticket.Titulo || '',
            Descripcion: ticket.Descripcion || '',
            Prioridad: ticket.Prioridad || 'Media',
            Cliente_Nombre: ticket.Cliente_Nombre || '',
            NumeroFactura: ticket.NumeroFactura || '',
            AreaDetecta: ticket.AreaDetecta || '',
            OrdenProduccion: ticket.OrdenProduccion || '',
            ValorReclamo: ticket.ValorReclamo ?? '',
            DocumentoTrazabilidad: ticket.DocumentoTrazabilidad || '',
            Marca: ticket.Marca || '',
        });
        setIsDirty(false);
        setShowEditModal(true);
    };

    const handleEditChange = (field, value) => {
        setEditForm(prev => ({ ...prev, [field]: value }));
        setIsDirty(true);
    };

    const handleCloseEditModal = () => {
        if (isDirty && !window.confirm('Tienes cambios sin guardar. ¿Deseas descartarlos y cerrar?')) return;
        setShowEditModal(false);
        setIsDirty(false);
    };

    const handleSaveEdit = async () => {
        if (!editForm.Titulo.trim()) return alert('El título es requerido');
        if (!editForm.Descripcion.trim()) return alert('La descripción es requerida');
        setSavingEdit(true);
        try {
            await axios.put(`${API}/pqrs/${ticketId}/info`, editForm, { headers: authHdr() });
            setShowEditModal(false);
            setIsDirty(false);
            fetchDetail();
            if (onUpdate) onUpdate();
        } catch (e) { alert(e.response?.data?.message || 'Error al actualizar la información'); }
        finally { setSavingEdit(false); }
    };

    const handleDeletePqrs = async () => {
        if (!window.confirm(`¿Estás seguro de eliminar permanentemente la PQRS ${ticketCode(ticket)}?\n\nEsta acción eliminará el ticket, todo su historial, adjuntos y planes de acción. No se puede deshacer.`)) return;
        try {
            await axios.delete(`${API}/pqrs/${ticketId}`, { headers: authHdr() });
            if (onUpdate) onUpdate();
            onClose();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar la PQRS'); }
    };

    const handleAddComment = async (e) => {
        e.preventDefault();
        if (!newComment.trim() && commentFiles.length === 0) return;
        try {
            setSubmitting(true);
            const formData = new FormData();
            formData.append('Comment', newComment);
            commentFiles.forEach(f => formData.append('attachments', f));
            await axios.post(`${API}/pqrs/${ticketId}/comment`, formData, { headers: authHdr() });
            setNewComment('');
            if (commentInputRef.current) commentInputRef.current.style.height = 'auto';
            setCommentFiles([]);
            fetchDetail();
        } catch { alert('Error al agregar comentario'); }
        finally { setSubmitting(false); }
    };

    const handleCommentFiles = (e) => {
        const selected = Array.from(e.target.files);
        setCommentFiles(prev => {
            const existing = prev.map(f => f.name);
            return [...prev, ...selected.filter(f => !existing.includes(f.name))];
        });
        e.target.value = '';
    };

    const handleStatusChange = async () => {
        if (nuevoEstado === ticket.Estado) return;
        try {
            setSubmitting(true);
            await axios.put(`${API}/pqrs/${ticketId}/status`, { Estado: nuevoEstado }, { headers: authHdr() });
            fetchDetail();
            if (onUpdate) onUpdate();
        } catch { alert('Error al cambiar estado'); setNuevoEstado(ticket.Estado); }
        finally { setSubmitting(false); }
    };

    const getSlaTag = (prioridad, estado) => {
        if (estado === 'Cerrado' || estado === 'Resuelto') return 'bg-slaSafe/10 text-slaSafe border-slaSafe/20';
        if (prioridad === 'Alta') return 'bg-slaDanger/10 text-red-400 border-slaDanger/20';
        if (prioridad === 'Media') return 'bg-slaWarning/10 text-slaWarning border-slaWarning/20';
        return 'bg-primary/10 text-primary border-primary/20';
    };

    const estadoBadge = (estado) => {
        const map = {
            'Abierto': 'bg-white/5 text-gray-400 border-white/10',
            'En Revision': 'bg-slaWarning/10 text-slaWarning border-slaWarning/20',
            'En Progreso': 'bg-violet-500/10 text-violet-400 border-violet-500/20',
            'Resuelto': 'bg-slaSafe/10 text-slaSafe border-slaSafe/20',
            'Cerrado': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
        };
        return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
    };

    const actionColor = (type) => {
        if (type === 'Creacion') return 'from-secondary/20 to-secondary/5 border-secondary/20 text-secondary';
        if (type === 'Cambio de Estado') return 'from-primary/20 to-primary/5 border-primary/20 text-primary';
        return 'from-white/5 to-white/0 border-white/10 text-textDim';
    };

    const canEditStatus = [1, 2, 3].includes(user.roleId);

    if (loading) return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
            <div className="glass-card border border-white/10 p-6 rounded-2xl flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                <p className="font-semibold text-textMuted">Cargando detalles...</p>
            </div>
        </div>
    );

    if (error || !ticket) return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
            <div className="glass-card border border-white/10 p-6 rounded-2xl shadow-xl">
                <p className="text-red-400 font-medium">{error || 'Ticket no encontrado'}</p>
                <button onClick={onClose} className="mt-4 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-sm font-medium text-white transition-colors">
                    Cerrar
                </button>
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
            <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-4xl h-[100dvh] sm:h-[90vh] flex flex-col overflow-hidden shadow-2xl">

                {/* Header */}
                <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-white/5 flex justify-between items-start gap-2">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-textDim font-mono text-xs sm:text-sm" title={`Id interno #${ticket.Id}`}>{ticketCode(ticket)}</span>
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-semibold border flex-shrink-0 ${
                                ticket.Tipo === 'Interna' ? 'bg-sky-500/10 text-sky-400 border-sky-500/20' : 'bg-violet-500/10 text-violet-400 border-violet-500/20'
                            }`}>
                                {ticket.Tipo}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border flex-shrink-0 ${getSlaTag(ticket.Prioridad, ticket.Estado)}`}>
                                {ticket.Prioridad}
                            </span>
                            {canEditTipoSolicitud ? (
                                <select
                                    value={ticket.TipoSolicitudId || ''}
                                    onChange={e => handleChangeTipoSolicitud(e.target.value)}
                                    disabled={savingTipo}
                                    title="Tipo de solicitud (clic para corregir)"
                                    className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border bg-amber-500/10 text-amber-400 border-amber-500/20 cursor-pointer outline-none min-w-0 max-w-[140px] sm:max-w-none disabled:opacity-50"
                                >
                                    {!ticket.TipoSolicitudId && <option value="" style={{ background: '#0f1923' }}>Sin tipo</option>}
                                    {/* Si el tipo actual fue desactivado igual debe verse */}
                                    {ticket.TipoSolicitudId && !tiposSolicitud.some(t => t.Id === ticket.TipoSolicitudId) && (
                                        <option value={ticket.TipoSolicitudId} style={{ background: '#0f1923' }}>{ticket.TipoSolicitudNombre || 'Tipo inactivo'}</option>
                                    )}
                                    {tiposSolicitud.map(t => (
                                        <option key={t.Id} value={t.Id} style={{ background: '#0f1923' }}>{t.Nombre}</option>
                                    ))}
                                </select>
                            ) : ticket.TipoSolicitudNombre && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border bg-amber-500/10 text-amber-400 border-amber-500/20 truncate min-w-0" title="Tipo de solicitud">
                                    {ticket.TipoSolicitudNombre}
                                </span>
                            )}
                        </div>
                        <h2 className="text-base sm:text-xl font-bold text-white truncate sm:whitespace-normal">{ticket.Titulo}</h2>
                        <p className="text-xs sm:text-sm text-textDim flex items-center gap-1.5 mt-1">
                            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                            <span className="truncate">
                                <span className="hidden sm:inline">Creado el </span>{new Date(ticket.CreatedAt).toLocaleDateString()}<span className="hidden sm:inline"> {new Date(ticket.CreatedAt).toLocaleTimeString()}</span> por {ticket.CreatedByName}
                            </span>
                        </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                        {canEditPqrs && (
                            <button onClick={openEditModal} className="p-2 text-textDim hover:bg-primary/10 hover:text-primary rounded-xl transition-colors" title="Editar información">
                                <Pencil className="w-4 h-4" />
                            </button>
                        )}
                        {canDeletePqrs && (
                            <button onClick={handleDeletePqrs} className="p-2 text-textDim hover:bg-red-500/10 hover:text-red-400 rounded-xl transition-colors" title="Eliminar PQRS permanentemente">
                                <AlertTriangle className="w-4 h-4" />
                            </button>
                        )}
                        <button onClick={onClose} className="p-2 text-textDim hover:bg-slaDanger/10 hover:text-red-400 rounded-xl transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto md:overflow-hidden flex flex-col md:flex-row">

                    {/* Left panel */}
                    <div className="w-full md:w-[300px] border-r border-white/5 bg-black/10 p-3 md:p-5 md:overflow-y-auto space-y-3 md:space-y-4 border-b md:border-b-0 flex-shrink-0">

                        {/* Estado */}
                        <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                <ArrowRightLeft className="w-3 h-3" /> Estado Actual
                            </h3>
                            {canEditStatus ? (
                                <div className="flex items-center gap-2">
                                    <select
                                        value={nuevoEstado}
                                        onChange={(e) => setNuevoEstado(e.target.value)}
                                        disabled={submitting}
                                        className="flex-1 px-3 py-2.5 border border-white/10 rounded-xl text-sm text-white"
                                        style={{ background: '#1e2d3d' }}
                                    >
                                        <option value="Abierto" style={{ background: '#1e2d3d' }}>Abierto</option>
                                        <option value="En Revision" style={{ background: '#1e2d3d' }}>En Revision</option>
                                        <option value="En Progreso" style={{ background: '#1e2d3d' }}>En Progreso</option>
                                        <option value="Resuelto" style={{ background: '#1e2d3d' }}>Resuelto</option>
                                        <option value="Cerrado" style={{ background: '#1e2d3d' }}>Cerrado</option>
                                    </select>
                                    <button
                                        onClick={handleStatusChange}
                                        disabled={submitting || nuevoEstado === ticket.Estado}
                                        className="px-3 py-2.5 bg-primary/20 hover:bg-primary/30 text-primary rounded-xl text-sm font-semibold disabled:opacity-40 transition-colors border border-primary/20"
                                    >
                                        OK
                                    </button>
                                </div>
                            ) : (
                                <span className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border inline-block ${estadoBadge(ticket.Estado)}`}>
                                    {ticket.Estado}
                                </span>
                            )}
                        </div>

                        {/* Motivo Detalle */}
                        {canEditMotivo && (
                            <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                                <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Tag className="w-3 h-3" /> Motivo Detalle
                                </h3>
                                <div className="flex flex-col gap-2">
                                    <select
                                        value={motivoDetalleId}
                                        onChange={e => setMotivoDetalleId(e.target.value)}
                                        disabled={savingMotivo}
                                        className="w-full px-3 py-2.5 border border-white/10 rounded-xl text-sm text-white truncate"
                                        style={{ background: '#1e2d3d' }}
                                    >
                                        <option value="" style={{ background: '#1e2d3d' }}>— Sin asignar —</option>
                                        {motivosDetalle.map(m => (
                                            <option key={m.Id} value={m.Id} style={{ background: '#1e2d3d' }}>
                                                {m.MaestroNombre ? `${m.MaestroNombre} › ${m.Nombre}` : m.Nombre}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        onClick={handleSaveMotivo}
                                        disabled={savingMotivo || String(motivoDetalleId) === String(ticket?.MotivoDetalleId || '')}
                                        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold disabled:opacity-40 transition-all hover:shadow-glow-blue border border-primary/20"
                                    >
                                        <CheckCircle2 className="w-4 h-4" /> Guardar Motivo
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Descripcion */}
                        <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                <AlertCircle className="w-3 h-3" /> Descripcion
                            </h3>
                            <p className="text-sm text-textMuted whitespace-pre-wrap leading-relaxed">{ticket.Descripcion}</p>
                        </div>

                        {/* Datos cliente/produccion */}
                        {ticket.Tipo === 'Externa' && (
                            <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                                <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Building2 className="w-3 h-3" /> Cliente
                                </h3>
                                <dl className="space-y-3 text-sm">
                                    {[
                                        { label: 'Razon Social', val: ticket.Cliente_Nombre },
                                        { label: 'Ítem', val: ticket.ReferenciaNombre },
                                        { label: 'Marca/Cliente', val: ticket.Marca },
                                        { label: 'Numero de Factura', val: ticket.NumeroFactura },
                                        { label: 'Valor del Reclamo', val: ticket.ValorReclamo != null ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(ticket.ValorReclamo) : null },
                                        { label: 'Documento de Trazabilidad', val: ticket.DocumentoTrazabilidad },
                                    ].map(({ label, val }) => (
                                        <div key={label}>
                                            <dt className="text-textDim text-xs">{label}</dt>
                                            <dd className="font-semibold text-textMuted mt-0.5">{val || 'N/A'}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}

                        {ticket.Tipo === 'Interna' && (
                            <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                                <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Factory className="w-3 h-3" /> Produccion
                                </h3>
                                <dl className="space-y-3 text-sm">
                                    {[
                                        { label: 'Area que Detecta', val: ticket.AreaDetecta },
                                        { label: 'Ítem', val: ticket.ReferenciaNombre },
                                        { label: 'Marca/Cliente', val: ticket.Marca },
                                        { label: 'Orden de Produccion', val: ticket.OrdenProduccion },
                                        { label: 'Valor del Reclamo', val: ticket.ValorReclamo != null ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(ticket.ValorReclamo) : null },
                                    ].map(({ label, val }) => (
                                        <div key={label}>
                                            <dt className="text-textDim text-xs">{label}</dt>
                                            <dd className="font-semibold text-textMuted mt-0.5">{val || 'N/A'}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}

                        {/* Adjuntos */}
                        <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                <Paperclip className="w-3 h-3" /> Adjuntos ({attachments.length})
                            </h3>
                            {attachments.length === 0 ? (
                                <p className="text-xs text-textDim italic">Sin documentos adjuntos</p>
                            ) : (
                                <ul className="space-y-2">
                                    {attachments.map(att => (
                                        <AttachmentItem key={att.Id} att={att} />
                                    ))}
                                </ul>
                            )}
                        </div>

                        {/* Investigación del reclamo (F-035) */}
                        <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                <FlaskConical className="w-3 h-3" /> Investigacion
                            </h3>
                            <button onClick={() => setShowInvestigacion(true)}
                                className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors border ${
                                    investigacionEstado === 'Finalizada'
                                        ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                                        : 'bg-primary/10 hover:bg-primary/20 text-primary border-primary/20'
                                }`}>
                                <FlaskConical className="w-3.5 h-3.5" />
                                {investigacionEstado === 'Finalizada'
                                    ? 'INVESTIGACION FINALIZADA'
                                    : investigacionEstado === 'Borrador'
                                        ? 'CONTINUAR INVESTIGACION'
                                        : canEditInvestigacion ? 'INVESTIGACION' : 'VER INVESTIGACION'}
                            </button>
                            <p className="text-[10px] text-textDim mt-2 leading-snug">
                                Formato F-035. Al finalizarla, las acciones correctivas se guardan como planes de accion.
                            </p>
                        </div>

                        {/* Planes de Acción */}
                        <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest mb-3 flex items-center gap-2">
                                <ClipboardList className="w-3 h-3" /> Planes de Accion ({planes.length})
                            </h3>
                            {planes.length === 0 ? (
                                <div>
                                    <p className="text-xs text-textDim italic mb-2">Sin planes de accion</p>
                                    {canEditPlanes && (
                                        <button onClick={() => setShowPlanModal(true)}
                                            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-secondary/10 hover:bg-secondary/20 text-secondary border border-secondary/20 rounded-xl text-xs font-semibold transition-colors">
                                            <Plus className="w-3.5 h-3.5" /> Crear Plan de Accion
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div>
                                    <ul className="space-y-1.5 mb-2">
                                        {planes.slice(0, 3).map(p => {
                                            const badge = {
                                                'Pendiente': 'bg-slaWarning/10 text-slaWarning border-slaWarning/20',
                                                'En Progreso': 'bg-primary/10 text-primary border-primary/20',
                                                'Cumplido': 'bg-slaSafe/10 text-slaSafe border-slaSafe/20',
                                                'Vencido': 'bg-slaDanger/10 text-red-400 border-slaDanger/20',
                                            }[p.Estado] || 'bg-white/5 text-gray-400 border-white/10';
                                            return (
                                                <li key={p.Id} className="px-2.5 py-2 bg-white/5 border border-white/10 rounded-lg">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="text-xs text-textMuted truncate flex-1">{p.Que}</p>
                                                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold border flex-shrink-0 ${badge}`}>
                                                            {p.Estado}
                                                        </span>
                                                    </div>
                                                    <p className="text-[10px] text-textDim mt-0.5">{p.Quien} · {p.FechaCompromiso ? new Date(p.FechaCompromiso).toLocaleDateString() : ''}</p>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    <div className="flex gap-2">
                                        <button onClick={() => setShowPlanesList(true)}
                                            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-semibold transition-colors">
                                            <ClipboardList className="w-3 h-3" /> Ver Todos ({planes.length})
                                        </button>
                                        {canEditPlanes && (
                                            <button onClick={() => setShowPlanModal(true)}
                                                className="flex items-center justify-center gap-1.5 px-3 py-2 bg-secondary/10 hover:bg-secondary/20 text-secondary border border-secondary/20 rounded-xl text-xs font-semibold transition-colors">
                                                <Plus className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Timeline */}
                    <div className="w-full md:flex-1 min-w-0 flex flex-col">
                        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
                            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/5 pb-3 sm:pb-4 mb-4 sm:mb-5">
                                <MessageSquare className="w-4 h-4 text-primary" /> Historial de Actividad
                            </h3>

                            <div className="space-y-1">
                                {history.map((record, index) => {
                                    const recordAttachments = attachmentsByHistoryId[record.Id] || [];
                                    const imageAttachments = recordAttachments.filter(a => isImage(a.MimeType));
                                    const fileAttachments = recordAttachments.filter(a => !isImage(a.MimeType));

                                    return (
                                        <div key={record.Id} className="flex gap-2.5 sm:gap-4">
                                            <div className="flex flex-col items-center">
                                                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-bold border bg-gradient-to-br flex-shrink-0 ${actionColor(record.ActionType)}`}>
                                                    {record.UserName?.charAt(0) || 'U'}
                                                </div>
                                                {index !== history.length - 1 && <div className="w-px flex-1 bg-white/5 mt-1"></div>}
                                            </div>
                                            <div className="flex-1 pb-4 sm:pb-5 min-w-0">
                                                <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                                                    <div className="flex justify-between items-start mb-1 sm:mb-1.5 gap-2">
                                                        <span className="font-semibold text-xs sm:text-sm text-white truncate">{record.UserName}</span>
                                                        <div className="flex items-center gap-1.5 flex-shrink-0">
                                                            <span className="text-[10px] sm:text-[11px] text-textDim">{new Date(record.CreatedAt).toLocaleDateString()}<span className="hidden sm:inline"> {new Date(record.CreatedAt).toLocaleTimeString()}</span></span>
                                                            {puedeEditarComentario(record) && editingHistoryId !== record.Id && (
                                                                <button onClick={() => startEditComment(record)}
                                                                    className="p-1 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                                                                    title={'Editar comentario (quedan ' + minutosRestantes(record) + ' min)'}>
                                                                    <Pencil className="w-3 h-3" />
                                                                </button>
                                                            )}
                                                            {canDeleteHistory && record.ActionType === 'Comentario' && (
                                                                <button onClick={() => handleDeleteHistory(record.Id)}
                                                                    className="p-1 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors"
                                                                    title="Eliminar registro">
                                                                    <Trash2 className="w-3 h-3" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="text-[9px] sm:text-[10px] font-bold text-primary uppercase tracking-widest mb-1 sm:mb-1.5 block">
                                                        {record.ActionType}
                                                    </span>
                                                    {editingHistoryId === record.Id ? (
                                                        <div>
                                                            <textarea
                                                                value={editingComment}
                                                                onChange={e => setEditingComment(e.target.value)}
                                                                rows={3}
                                                                autoFocus
                                                                className="w-full bg-white/5 border border-primary/30 rounded-lg px-3 py-2 text-xs sm:text-sm text-white placeholder:text-textDim focus:outline-none focus:border-primary/60 resize-y"
                                                            />
                                                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                                                                <button
                                                                    onClick={() => handleSaveComment(record.Id)}
                                                                    disabled={savingComment}
                                                                    className="flex items-center gap-1.5 bg-primary/90 hover:bg-primary text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                                                                >
                                                                    <Save className="w-3 h-3" /> {savingComment ? 'Guardando...' : 'Guardar'}
                                                                </button>
                                                                <button
                                                                    onClick={cancelEditComment}
                                                                    className="text-xs text-textDim hover:text-white px-2 py-1.5 rounded-lg transition-colors"
                                                                >
                                                                    Cancelar
                                                                </button>
                                                                <span className="text-[10px] text-textDim ml-auto">
                                                                    Editable {minutosRestantes(record)} min mas
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : record.Comment && (
                                                        <p className="text-xs sm:text-sm text-textMuted whitespace-pre-wrap break-words leading-relaxed">
                                                            {record.Comment}
                                                            {record.EditedAt && (
                                                                <span className="text-[10px] text-textDim italic ml-1.5">(editado)</span>
                                                            )}
                                                        </p>
                                                    )}

                                                    {/* Inline image attachments */}
                                                    {imageAttachments.length > 0 && (
                                                        <div className="mt-3">
                                                            <div className="flex items-center gap-1.5 mb-2">
                                                                <Image className="w-3 h-3 text-textDim" />
                                                                <span className="text-[10px] text-textDim font-medium">
                                                                    {imageAttachments.length} {imageAttachments.length === 1 ? 'imagen adjunta' : 'imagenes adjuntas'}
                                                                    {imageAttachments[0]?.UploadedByName && (
                                                                        <span> por {imageAttachments[0].UploadedByName}</span>
                                                                    )}
                                                                </span>
                                                            </div>
                                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                                {imageAttachments.map(att => (
                                                                    <div key={att.Id} className="group relative aspect-video bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:border-primary/30 transition-colors cursor-pointer">
                                                                        <button
                                                                            onClick={() => openLightbox(att.Id)}
                                                                            className="w-full h-full"
                                                                            title={att.FileName}
                                                                        >
                                                                            {attachmentUrls[att.Id] ? (
                                                                                <img
                                                                                    src={attachmentUrls[att.Id]}
                                                                                    alt={att.FileName}
                                                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                                                    onError={(e) => { e.target.style.display = 'none'; }}
                                                                                />
                                                                            ) : (
                                                                                <div className="flex items-center justify-center h-full">
                                                                                    <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                                                                </div>
                                                                            )}
                                                                        </button>
                                                                        {canDeleteHistory && (
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); handleDeleteAttachment(att.Id); }}
                                                                                className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-red-500/80 text-white/70 hover:text-white rounded-md transition-colors opacity-0 group-hover:opacity-100 z-10"
                                                                                title="Eliminar imagen"
                                                                            >
                                                                                <Trash2 className="w-2.5 h-2.5" />
                                                                            </button>
                                                                        )}
                                                                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                            <p className="text-[9px] text-white truncate">{att.FileName}</p>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Inline file attachments (non-image) */}
                                                    {fileAttachments.length > 0 && (
                                                        <div className="mt-3 space-y-1.5">
                                                            {fileAttachments.map(att => (
                                                                <InlineAttachmentItem key={att.Id} att={att} onDelete={canDeleteHistory ? () => handleDeleteAttachment(att.Id) : null} />
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Unlinked attachments (legacy data without HistoryId) */}
                                {(attachmentsByHistoryId['unlinked'] || []).length > 0 && (
                                    <div className="flex gap-2.5 sm:gap-4">
                                        <div className="flex flex-col items-center">
                                            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-bold border bg-gradient-to-br flex-shrink-0 from-white/5 to-white/0 border-white/10 text-textDim">
                                                <Paperclip className="w-3.5 h-3.5" />
                                            </div>
                                        </div>
                                        <div className="flex-1 pb-4 sm:pb-5 min-w-0">
                                            <div className="glass border border-white/5 p-3 md:p-4 rounded-xl">
                                                <span className="text-[9px] sm:text-[10px] font-bold text-primary uppercase tracking-widest mb-2 block">
                                                    Adjuntos
                                                </span>

                                                {/* Unlinked images */}
                                                {attachmentsByHistoryId['unlinked'].filter(a => isImage(a.MimeType)).length > 0 && (
                                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2">
                                                        {attachmentsByHistoryId['unlinked'].filter(a => isImage(a.MimeType)).map(att => (
                                                            <button
                                                                key={att.Id}
                                                                onClick={() => openLightbox(att.Id)}
                                                                className="group relative aspect-video bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:border-primary/30 transition-colors cursor-pointer"
                                                                title={att.FileName}
                                                            >
                                                                {attachmentUrls[att.Id] ? (
                                                                    <img
                                                                        src={attachmentUrls[att.Id]}
                                                                        alt={att.FileName}
                                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                                        onError={(e) => { e.target.style.display = 'none'; }}
                                                                    />
                                                                ) : (
                                                                    <div className="flex items-center justify-center h-full">
                                                                        <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                                                    </div>
                                                                )}
                                                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                    <p className="text-[9px] text-white truncate">{att.FileName}</p>
                                                                    {att.UploadedByName && <p className="text-[8px] text-white/70">{att.UploadedByName}</p>}
                                                                </div>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}

                                                {/* Unlinked files */}
                                                {attachmentsByHistoryId['unlinked'].filter(a => !isImage(a.MimeType)).map(att => (
                                                    <InlineAttachmentItem key={att.Id} att={att} onDelete={canDeleteHistory ? () => handleDeleteAttachment(att.Id) : null} />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {history.length === 0 && (
                                    <p className="text-center text-textDim text-sm py-8">Sin actividad registrada.</p>
                                )}
                            </div>
                        </div>

                        {/* Comment box */}
                        {user.roleId !== 4 && (
                            <div className="p-3 sm:p-4 border-t border-white/5 bg-black/10">
                                <form onSubmit={handleAddComment} className="space-y-2">
                                    <div className="flex items-end gap-2 sm:gap-3">
                                        <textarea
                                            ref={commentInputRef}
                                            rows={1}
                                            value={newComment}
                                            onChange={(e) => {
                                                setNewComment(e.target.value);
                                                const el = e.target;
                                                el.style.height = 'auto';
                                                el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                                    e.preventDefault();
                                                    handleAddComment(e);
                                                }
                                            }}
                                            placeholder="Escribe un comentario..."
                                            className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 sm:py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim transition-all resize-none overflow-y-auto leading-relaxed break-words"
                                            style={{ maxHeight: '200px' }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => commentFileRef.current?.click()}
                                            className="px-2.5 sm:px-3 py-2.5 sm:py-3 bg-white/5 border border-white/10 hover:border-primary/30 hover:bg-primary/10 text-textDim hover:text-primary rounded-xl transition-colors flex-shrink-0"
                                            title="Adjuntar archivo"
                                        >
                                            <Paperclip className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting || (!newComment.trim() && commentFiles.length === 0)}
                                            className="bg-gradient-to-r from-primary to-primary-dark text-white px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl flex items-center gap-2 transition-all disabled:opacity-40 hover:shadow-glow-blue flex-shrink-0"
                                        >
                                            <Send className="w-4 h-4" />
                                            <span className="text-sm font-semibold hidden sm:inline">Enviar</span>
                                        </button>
                                    </div>
                                    <input
                                        ref={commentFileRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.gif,.webp"
                                        onChange={handleCommentFiles}
                                    />
                                    {commentFiles.length > 0 && (
                                        <div className="flex flex-wrap gap-2">
                                            {commentFiles.map((f, i) => (
                                                <div key={i} className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs">
                                                    <FileText className="w-3 h-3 text-primary flex-shrink-0" />
                                                    <span className="text-textMuted max-w-[120px] truncate">{f.name}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setCommentFiles(prev => prev.filter((_, j) => j !== i))}
                                                        className="text-textDim hover:text-red-400 transition-colors flex-shrink-0"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Lightbox */}
            {lightboxIndex !== null && galleryImages.length > 0 && (
                <ImageLightbox
                    images={galleryImages.map(a => ({ url: attachmentUrls[a.Id], name: a.FileName, downloadPath: `${API}/pqrs/attachments/${a.Id}/raw` }))}
                    index={Math.min(lightboxIndex, galleryImages.length - 1)}
                    onClose={() => setLightboxIndex(null)}
                />
            )}

            {/* Modal Editar Información PQRS */}
            {showEditModal && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4" onClick={handleCloseEditModal}>
                    <div className="modal-sheet glass border border-white/10 rounded-2xl w-full max-w-lg max-h-[95vh] flex flex-col" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between p-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="text-base font-bold text-white flex items-center gap-2">
                                <Pencil className="w-4 h-4 text-primary" /> Editar Información PQRS
                            </h3>
                            <button onClick={handleCloseEditModal} className="p-1.5 text-textDim hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Título <span className="text-red-400">*</span></label>
                                <input
                                    type="text"
                                    value={editForm.Titulo}
                                    onChange={e => handleEditChange('Titulo', e.target.value)}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                    placeholder="Título de la PQRS"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Descripción <span className="text-red-400">*</span></label>
                                <textarea
                                    value={editForm.Descripcion}
                                    onChange={e => handleEditChange('Descripcion', e.target.value)}
                                    rows={4}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all resize-none"
                                    placeholder="Describe el problema..."
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Prioridad <span className="text-red-400">*</span></label>
                                <select
                                    value={editForm.Prioridad}
                                    onChange={e => handleEditChange('Prioridad', e.target.value)}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white"
                                    style={{ background: '#1e2d3d' }}
                                >
                                    <option value="Alta" style={{ background: '#1e2d3d' }}>Alta</option>
                                    <option value="Media" style={{ background: '#1e2d3d' }}>Media</option>
                                    <option value="Baja" style={{ background: '#1e2d3d' }}>Baja</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Marca / Cliente</label>
                                <input
                                    type="text"
                                    value={editForm.Marca}
                                    onChange={e => handleEditChange('Marca', e.target.value)}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                    placeholder="Marca o cliente (opcional)"
                                />
                            </div>
                            {ticket.Tipo === 'Externa' && (
                                <>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Razón Social</label>
                                        <input
                                            type="text"
                                            value={editForm.Cliente_Nombre}
                                            onChange={e => handleEditChange('Cliente_Nombre', e.target.value)}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            placeholder="Nombre del cliente"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Número de Factura</label>
                                        <input
                                            type="text"
                                            value={editForm.NumeroFactura}
                                            onChange={e => handleEditChange('NumeroFactura', e.target.value)}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            placeholder="Número de factura"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Valor del Reclamo</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-textDim text-sm font-medium">$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={editForm.ValorReclamo}
                                                onChange={e => handleEditChange('ValorReclamo', e.target.value)}
                                                placeholder="0"
                                                className="w-full px-3 py-2.5 pl-7 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Documento de Trazabilidad</label>
                                        <input
                                            type="text"
                                            value={editForm.DocumentoTrazabilidad}
                                            onChange={e => handleEditChange('DocumentoTrazabilidad', e.target.value)}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            placeholder="Número o referencia del documento"
                                        />
                                    </div>
                                </>
                            )}
                            {ticket.Tipo === 'Interna' && (
                                <>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Área que Detecta</label>
                                        <input
                                            type="text"
                                            value={editForm.AreaDetecta}
                                            onChange={e => handleEditChange('AreaDetecta', e.target.value)}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            placeholder="Área que detectó"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Orden de Producción</label>
                                        <input
                                            type="text"
                                            value={editForm.OrdenProduccion}
                                            onChange={e => handleEditChange('OrdenProduccion', e.target.value)}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            placeholder="Orden de producción"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-textMuted mb-1.5">Valor del Reclamo</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-textDim text-sm font-medium">$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={editForm.ValorReclamo}
                                                onChange={e => handleEditChange('ValorReclamo', e.target.value)}
                                                placeholder="0"
                                                className="w-full px-3 py-2.5 pl-7 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                            />
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="flex justify-end gap-2 p-4 border-t border-white/5 flex-shrink-0">
                            <button onClick={handleCloseEditModal} className="px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleSaveEdit} disabled={savingEdit}
                                className="px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold transition-all hover:shadow-glow-blue disabled:opacity-40 flex items-center gap-2">
                                {savingEdit ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Save className="w-4 h-4" />}
                                Guardar Cambios
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Crear Plan de Acción */}
            {showPlanModal && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setShowPlanModal(false)}>
                    <div className="modal-sheet glass border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between p-4 border-b border-white/5">
                            <h3 className="text-base font-bold text-white flex items-center gap-2">
                                <ClipboardList className="w-4 h-4 text-primary" /> Crear Plan de Acción
                            </h3>
                            <button onClick={() => setShowPlanModal(false)} className="p-1.5 text-textDim hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="p-4 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Qué <span className="text-red-400">*</span></label>
                                <textarea
                                    value={planForm.Que}
                                    onChange={e => setPlanForm(prev => ({ ...prev, Que: e.target.value }))}
                                    rows={3}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all resize-none"
                                    placeholder="Describe la acción a realizar..."
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Quién (Responsable) <span className="text-red-400">*</span></label>
                                <select
                                    value={planForm.Quien}
                                    onChange={e => setPlanForm(prev => ({ ...prev, Quien: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                    style={{ background: '#1e2d3d' }}
                                >
                                    <option value="" style={{ background: '#1e2d3d' }}>— Seleccionar responsable —</option>
                                    {aprobadores.map(a => (
                                        <option key={a.Id} value={a.Nombre} style={{ background: '#1e2d3d' }}>{a.Nombre}{a.Cargo ? ` — ${a.Cargo}` : ''}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-textMuted mb-1.5">Fecha Compromiso <span className="text-red-400">*</span></label>
                                <input
                                    type="date"
                                    value={planForm.FechaCompromiso}
                                    onChange={e => setPlanForm(prev => ({ ...prev, FechaCompromiso: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all"
                                />
                            </div>
                            {/* El seguimiento no se diligencia al crear el plan: se
                                registra despues desde Analisis, donde ademas se
                                adjuntan las evidencias. */}
                            <p className="text-[11px] text-textDim italic">
                                El seguimiento se registra desde Analisis, con el boton
                                "Gestionar y dar seguimiento" del plan.
                            </p>
                        </div>
                        <div className="flex justify-end gap-2 p-4 border-t border-white/5">
                            <button onClick={() => setShowPlanModal(false)} className="px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleSavePlan} disabled={savingPlan}
                                className="px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold transition-all hover:shadow-glow-blue disabled:opacity-40 flex items-center gap-2">
                                {savingPlan ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Save className="w-4 h-4" />}
                                Crear Plan
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Lista de Planes de Acción */}
            {showPlanesList && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4" onClick={() => setShowPlanesList(false)}>
                    <div className="modal-sheet glass border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between p-4 border-b border-white/5">
                            <h3 className="text-base font-bold text-white flex items-center gap-2">
                                <ClipboardList className="w-4 h-4 text-primary" /> Planes de Acción ({planes.length})
                            </h3>
                            <div className="flex items-center gap-2">
                                {canEditPlanes && (
                                    <button onClick={() => { setShowPlanesList(false); setShowPlanModal(true); }}
                                        className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-semibold transition-colors">
                                        <Plus className="w-3 h-3" /> Nuevo
                                    </button>
                                )}
                                <button onClick={() => setShowPlanesList(false)} className="p-1.5 text-textDim hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {planes.length === 0 ? (
                                <div className="text-center py-8">
                                    <ClipboardList className="w-10 h-10 text-textDim mx-auto mb-3" />
                                    <p className="text-sm text-textDim">No hay planes de acción</p>
                                </div>
                            ) : planes.map(p => {
                                const badge = {
                                    'Pendiente': 'bg-slaWarning/10 text-slaWarning border-slaWarning/20',
                                    'En Progreso': 'bg-primary/10 text-primary border-primary/20',
                                    'Cumplido': 'bg-slaSafe/10 text-slaSafe border-slaSafe/20',
                                    'Vencido': 'bg-slaDanger/10 text-red-400 border-slaDanger/20',
                                }[p.Estado] || 'bg-white/5 text-gray-400 border-white/10';
                                // La tarjeta entera toma el color del estado: asi se
                                // distingue de un vistazo lo cumplido de lo pendiente.
                                const tarjeta = {
                                    'Pendiente': 'border-slaWarning/30 bg-slaWarning/[0.06]',
                                    'En Progreso': 'border-primary/30 bg-primary/[0.06]',
                                    'Cumplido': 'border-slaSafe/30 bg-slaSafe/[0.06]',
                                    'Vencido': 'border-slaDanger/30 bg-slaDanger/[0.06]',
                                }[p.Estado] || 'border-white/5';
                                return (
                                    <div key={p.Id} className={`glass border rounded-xl p-3 sm:p-4 space-y-2 ${tarjeta}`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-sm font-semibold text-white flex-1">{p.Que}</p>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex-shrink-0 ${badge}`}>
                                                {p.Estado}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                                            <div>
                                                <span className="text-textDim block text-[10px]">Quién</span>
                                                <span className="text-textMuted font-medium">{p.Quien}</span>
                                            </div>
                                            <div>
                                                <span className="text-textDim block text-[10px]">Compromiso</span>
                                                <span className="text-textMuted font-medium">{p.FechaCompromiso ? new Date(p.FechaCompromiso).toLocaleDateString() : '-'}</span>
                                            </div>
                                            <div>
                                                <span className="text-textDim block text-[10px]">Cierre Real</span>
                                                <span className="text-textMuted font-medium">{p.FechaCierreReal ? new Date(p.FechaCierreReal).toLocaleDateString() : '-'}</span>
                                            </div>
                                        </div>
                                        {p.Observaciones && (
                                            <div className="bg-white/5 rounded-lg px-2.5 py-2 border border-white/5">
                                                <span className="block text-[9px] text-textDim uppercase tracking-widest font-bold mb-0.5">Seguimiento</span>
                                                <p className="text-xs text-textMuted whitespace-pre-wrap">{p.Observaciones}</p>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between text-[10px] text-textDim pt-1 border-t border-white/5">
                                            <span>Creado: {p.CreatedAt ? new Date(p.CreatedAt).toLocaleDateString() : ''}</span>
                                            {p.CreatedByName && <span>Por: {p.CreatedByName}</span>}
                                        </div>

                                        {canVerAnalisis && onGestionarPlan && (
                                            <button
                                                type="button"
                                                onClick={() => { setShowPlanesList(false); onClose(); onGestionarPlan(p.Id); }}
                                                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-gradient-to-r from-secondary to-secondary-dark hover:shadow-glow-orange text-white rounded-xl text-xs font-bold transition-all"
                                            >
                                                <Settings2 className="w-3.5 h-3.5" /> Gestionar y dar seguimiento
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* Investigación del reclamo (F-035) */}
            {showInvestigacion && ticket && (
                <InvestigacionModal
                    ticket={ticket}
                    user={user}
                    attachments={attachments}
                    attachmentUrls={attachmentUrls}
                    onClose={() => setShowInvestigacion(false)}
                    onSaved={() => { fetchDetail(); if (onUpdate) onUpdate(); }}
                />
            )}
        </div>
    );
};

const InlineAttachmentItem = ({ att, onDelete }) => {
    const [downloading, setDownloading] = useState(false);

    const handleDownload = async () => {
        setDownloading(true);
        try {
            const res = await axios.get(`/api/pqrs/attachments/${att.Id}/url`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            const link = document.createElement('a');
            link.href = res.data.url;
            link.download = res.data.fileName;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.click();
        } catch {
            alert('Error al descargar el archivo');
        } finally {
            setDownloading(false);
        }
    };

    const sizeLabel = att.FileSize ? `${(att.FileSize / 1024).toFixed(0)} KB` : '';

    return (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-lg">
            <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                <div className="min-w-0">
                    <p className="text-[11px] font-medium text-textMuted break-words">{att.FileName}</p>
                    <p className="text-[9px] text-textDim">
                        {sizeLabel}{sizeLabel && att.UploadedByName ? ' · ' : ''}{att.UploadedByName || ''}
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
                <button
                    onClick={handleDownload}
                    disabled={downloading}
                    className="p-1 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-40"
                    title="Descargar"
                >
                    {downloading
                        ? <div className="w-3 h-3 border border-primary/30 border-t-primary rounded-full animate-spin"></div>
                        : <Download className="w-3 h-3" />
                    }
                </button>
                {onDelete && (
                    <button
                        onClick={onDelete}
                        className="p-1 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors"
                        title="Eliminar archivo"
                    >
                        <Trash2 className="w-3 h-3" />
                    </button>
                )}
            </div>
        </div>
    );
};

const AttachmentItem = ({ att }) => {
    const [downloading, setDownloading] = useState(false);

    const handleDownload = async () => {
        setDownloading(true);
        try {
            const res = await axios.get(`/api/pqrs/attachments/${att.Id}/url`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            const link = document.createElement('a');
            link.href = res.data.url;
            link.download = res.data.fileName;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.click();
        } catch {
            alert('Error al descargar el archivo');
        } finally {
            setDownloading(false);
        }
    };

    const sizeLabel = att.FileSize ? `${(att.FileSize / 1024).toFixed(0)} KB` : '';

    return (
        <li className="flex items-center justify-between gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-xl">
            <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-primary flex-shrink-0" />
                <div className="min-w-0">
                    <p className="text-xs font-medium text-textMuted truncate">{att.FileName}</p>
                    {sizeLabel && <p className="text-[10px] text-textDim">{sizeLabel}</p>}
                </div>
            </div>
            <button
                onClick={handleDownload}
                disabled={downloading}
                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex-shrink-0 disabled:opacity-40"
                title="Descargar"
            >
                {downloading
                    ? <div className="w-3.5 h-3.5 border border-primary/30 border-t-primary rounded-full animate-spin"></div>
                    : <Download className="w-3.5 h-3.5" />
                }
            </button>
        </li>
    );
};

export default PqrsDetail;
