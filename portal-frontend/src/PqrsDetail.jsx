import { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import { X, Send, Clock, MessageSquare, AlertCircle, Factory, Building2, ArrowRightLeft, Paperclip, Download, FileText, Trash2, Tag, Image } from 'lucide-react';

const API = '/api';
const authHdr = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const isImage = (mimeType) => mimeType && mimeType.startsWith('image/');

const PqrsDetail = ({ ticketId, user, onClose, onUpdate }) => {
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

    // Image URLs & lightbox
    const [attachmentUrls, setAttachmentUrls] = useState({});
    const [lightboxUrl, setLightboxUrl] = useState(null);
    const loadingUrlsRef = useRef(new Set());

    // Motivo Detalle
    const [motivosDetalle, setMotivosDetalle] = useState([]);
    const [motivoDetalleId, setMotivoDetalleId] = useState('');
    const [savingMotivo, setSavingMotivo] = useState(false);
    const canEditMotivo = user?.modules?.includes('motivos');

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

    useEffect(() => { fetchDetail(); }, [ticketId]);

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
            setAttachments(res.data.attachments || []);
            setNuevoEstado(res.data.ticket.Estado);
            setMotivoDetalleId(res.data.ticket.MotivoDetalleId || '');
            setMotivosDetalle(motivosRes.data.filter(m => m.IsActive));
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
            <div className="glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-4xl h-[100dvh] sm:h-[90vh] flex flex-col overflow-hidden shadow-2xl">

                {/* Header */}
                <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-white/5 flex justify-between items-start gap-2">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-textDim font-mono text-xs sm:text-sm">#{ticket.Id}</span>
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-semibold border flex-shrink-0 ${
                                ticket.Tipo === 'Interna' ? 'bg-sky-500/10 text-sky-400 border-sky-500/20' : 'bg-violet-500/10 text-violet-400 border-violet-500/20'
                            }`}>
                                {ticket.Tipo}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border flex-shrink-0 ${getSlaTag(ticket.Prioridad, ticket.Estado)}`}>
                                {ticket.Prioridad}
                            </span>
                        </div>
                        <h2 className="text-base sm:text-xl font-bold text-white truncate sm:whitespace-normal">{ticket.Titulo}</h2>
                        <p className="text-xs sm:text-sm text-textDim flex items-center gap-1.5 mt-1">
                            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                            <span className="truncate">
                                <span className="hidden sm:inline">Creado el </span>{new Date(ticket.CreatedAt).toLocaleDateString()}<span className="hidden sm:inline"> {new Date(ticket.CreatedAt).toLocaleTimeString()}</span> por {ticket.CreatedByName}
                            </span>
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-textDim hover:bg-slaDanger/10 hover:text-red-400 rounded-xl transition-colors flex-shrink-0">
                        <X className="w-5 h-5" />
                    </button>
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
                                <div className="flex items-center gap-2">
                                    <select
                                        value={motivoDetalleId}
                                        onChange={e => setMotivoDetalleId(e.target.value)}
                                        disabled={savingMotivo}
                                        className="flex-1 px-3 py-2.5 border border-white/10 rounded-xl text-sm text-white"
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
                                        className="px-3 py-2.5 bg-primary/20 hover:bg-primary/30 text-primary rounded-xl text-sm font-semibold disabled:opacity-40 transition-colors border border-primary/20"
                                    >
                                        OK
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
                                        { label: 'Numero de Factura', val: ticket.NumeroFactura },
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
                                        { label: 'Orden de Produccion', val: ticket.OrdenProduccion },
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
                    </div>

                    {/* Right: Timeline */}
                    <div className="w-full md:flex-1 flex flex-col">
                        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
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
                                                        <span className="text-[10px] sm:text-[11px] text-textDim flex-shrink-0">{new Date(record.CreatedAt).toLocaleDateString()}<span className="hidden sm:inline"> {new Date(record.CreatedAt).toLocaleTimeString()}</span></span>
                                                    </div>
                                                    <span className="text-[9px] sm:text-[10px] font-bold text-primary uppercase tracking-widest mb-1 sm:mb-1.5 block">
                                                        {record.ActionType}
                                                    </span>
                                                    {record.Comment && (
                                                        <p className="text-xs sm:text-sm text-textMuted whitespace-pre-wrap leading-relaxed">{record.Comment}</p>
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
                                                                    <button
                                                                        key={att.Id}
                                                                        onClick={() => attachmentUrls[att.Id] && setLightboxUrl(attachmentUrls[att.Id])}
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
                                                                        </div>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Inline file attachments (non-image) */}
                                                    {fileAttachments.length > 0 && (
                                                        <div className="mt-3 space-y-1.5">
                                                            {fileAttachments.map(att => (
                                                                <InlineAttachmentItem key={att.Id} att={att} />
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
                                                                onClick={() => attachmentUrls[att.Id] && setLightboxUrl(attachmentUrls[att.Id])}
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
                                                    <InlineAttachmentItem key={att.Id} att={att} />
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
                                    <div className="flex gap-2 sm:gap-3">
                                        <input
                                            type="text"
                                            value={newComment}
                                            onChange={(e) => setNewComment(e.target.value)}
                                            placeholder="Escribe un comentario..."
                                            className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 sm:py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim transition-all"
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
            {lightboxUrl && (
                <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4"
                    onClick={() => setLightboxUrl(null)}
                >
                    <button
                        className="absolute top-4 right-4 p-2 text-white/60 hover:text-white bg-white/10 rounded-xl transition-colors"
                        onClick={() => setLightboxUrl(null)}
                    >
                        <X className="w-6 h-6" />
                    </button>
                    <img
                        src={lightboxUrl}
                        alt="Adjunto"
                        className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    );
};

const InlineAttachmentItem = ({ att }) => {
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
                    <p className="text-[11px] font-medium text-textMuted truncate">{att.FileName}</p>
                    <p className="text-[9px] text-textDim">
                        {sizeLabel}{sizeLabel && att.UploadedByName ? ' · ' : ''}{att.UploadedByName || ''}
                    </p>
                </div>
            </div>
            <button
                onClick={handleDownload}
                disabled={downloading}
                className="p-1 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex-shrink-0 disabled:opacity-40"
                title="Descargar"
            >
                {downloading
                    ? <div className="w-3 h-3 border border-primary/30 border-t-primary rounded-full animate-spin"></div>
                    : <Download className="w-3 h-3" />
                }
            </button>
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
