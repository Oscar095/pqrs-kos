import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Plus, X, Save, Search, Pencil, Trash2, ChevronDown, ClipboardList, Eye, Calendar, SlidersHorizontal, Paperclip, Download, FileText, Image as ImageIcon, Loader2 } from 'lucide-react';

const API = '/api';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const estadoBadge = (estado) => {
    const map = {
        'Pendiente': 'bg-slaWarning/10 text-slaWarning border-slaWarning/20',
        'En Progreso': 'bg-primary/10 text-primary border-primary/20',
        'Cumplido': 'bg-slaSafe/10 text-slaSafe border-slaSafe/20',
        'Vencido': 'bg-slaDanger/10 text-red-400 border-slaDanger/20',
    };
    return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
};

// Tinte de la fila completa: verde cumplido, naranja pendiente. Se distingue
// de un vistazo sin tener que leer cada etiqueta.
const estadoFila = (estado) => ({
    'Pendiente': 'bg-slaWarning/[0.07] hover:bg-slaWarning/[0.12]',
    'En Progreso': 'bg-primary/[0.07] hover:bg-primary/[0.12]',
    'Cumplido': 'bg-slaSafe/[0.07] hover:bg-slaSafe/[0.12]',
    'Vencido': 'bg-slaDanger/[0.07] hover:bg-slaDanger/[0.12]',
}[estado] || 'hover:bg-white/[0.03]');

const esImagen = (mime) => mime && mime.startsWith('image/');

// Evidencias que respaldan las observaciones del seguimiento: imagenes con
// vista previa y documentos con descarga.
const EvidenciasPlan = ({ planId, adjuntos, canEdit, user, onCambio }) => {
    const [urls, setUrls] = useState({});
    const [subiendo, setSubiendo] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef(null);

    // Las miniaturas necesitan un enlace temporal por cada imagen
    useEffect(() => {
        let vivo = true;
        adjuntos.filter(a => esImagen(a.MimeType)).forEach(a => {
            if (urls[a.Id]) return;
            axios.get(`${API}/planes-accion/adjuntos/${a.Id}/url`, { headers: authHeaders() })
                .then(r => { if (vivo) setUrls(prev => ({ ...prev, [a.Id]: r.data.url })); })
                .catch(() => { /* una miniatura ilegible no rompe la vista */ });
        });
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [adjuntos]);

    const subir = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;

        setError('');
        setSubiendo(true);
        try {
            const fd = new FormData();
            files.forEach(f => fd.append('archivos', f));
            const r = await axios.post(`${API}/planes-accion/${planId}/adjuntos`, fd, { headers: authHeaders() });
            onCambio?.(r.data.adjuntos || []);
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudo subir la evidencia');
        } finally {
            setSubiendo(false);
        }
    };

    const descargar = async (adjunto) => {
        try {
            const r = await axios.get(`${API}/planes-accion/adjuntos/${adjunto.Id}/url`, { headers: authHeaders() });
            const a = document.createElement('a');
            a.href = r.data.url;
            a.download = r.data.fileName;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.click();
        } catch { setError('No se pudo descargar el archivo'); }
    };

    const eliminar = async (adjunto) => {
        if (!window.confirm(`Se eliminara "${adjunto.FileName}". \u00bfContinuar?`)) return;
        try {
            await axios.delete(`${API}/planes-accion/adjuntos/${adjunto.Id}`, { headers: authHeaders() });
            onCambio?.(adjuntos.filter(a => a.Id !== adjunto.Id));
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudo eliminar la evidencia');
        }
    };

    const imagenes = adjuntos.filter(a => esImagen(a.MimeType));
    const archivos = adjuntos.filter(a => !esImagen(a.MimeType));

    return (
        <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-textDim uppercase tracking-widest font-bold flex items-center gap-1.5">
                    <Paperclip className="w-3 h-3" /> Evidencias ({adjuntos.length})
                </span>
                {canEdit && (
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={subiendo}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40">
                        {subiendo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                        Subir evidencia
                    </button>
                )}
            </div>

            {error && (
                <p className="text-[11px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-2.5 py-1.5">{error}</p>
            )}

            {adjuntos.length === 0 ? (
                <p className="text-xs text-textDim italic">Sin evidencias adjuntas</p>
            ) : (
                <>
                    {imagenes.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                            {imagenes.map(a => (
                                <div key={a.Id} className="group relative aspect-video rounded-lg overflow-hidden border border-white/10 bg-white/5">
                                    {urls[a.Id] ? (
                                        <button type="button" onClick={() => window.open(urls[a.Id], '_blank', 'noopener')}
                                            className="w-full h-full" title={a.FileName}>
                                            <img src={urls[a.Id]} alt={a.FileName} className="w-full h-full object-cover" />
                                        </button>
                                    ) : (
                                        <div className="flex items-center justify-center h-full">
                                            <ImageIcon className="w-4 h-4 text-textDim" />
                                        </div>
                                    )}
                                    {(canEdit && (a.UploadedByUserId === user?.id || user?.roleId === 1)) && (
                                        <button type="button" onClick={() => eliminar(a)}
                                            className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-red-500/80 text-white/70 hover:text-white rounded-md transition-colors opacity-0 group-hover:opacity-100"
                                            title="Eliminar">
                                            <Trash2 className="w-2.5 h-2.5" />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {archivos.map(a => (
                        <div key={a.Id} className="flex items-center gap-2 px-2.5 py-2 bg-white/5 border border-white/10 rounded-lg">
                            <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                                <p className="text-[11px] text-textMuted break-words">{a.FileName}</p>
                                <p className="text-[9px] text-textDim">
                                    {a.FileSize ? `${Math.round(a.FileSize / 1024)} KB` : ''}
                                    {a.UploadedByName ? ` \u00b7 ${a.UploadedByName}` : ''}
                                </p>
                            </div>
                            <button type="button" onClick={() => descargar(a)}
                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Descargar">
                                <Download className="w-3.5 h-3.5" />
                            </button>
                            {(canEdit && (a.UploadedByUserId === user?.id || user?.roleId === 1)) && (
                                <button type="button" onClick={() => eliminar(a)}
                                    className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors" title="Eliminar">
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    ))}
                </>
            )}

            <input ref={fileRef} type="file" multiple className="hidden" onChange={subir}
                accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt" />
        </div>
    );
};

const PlanesDeAccion = ({ user, planInicial = null, onPlanInicialAbierto }) => {
    const [planes, setPlanes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterEstado, setFilterEstado] = useState('');
    const [filterTipo, setFilterTipo] = useState('');
    const [orden, setOrden] = useState('');
    const [showFilters, setShowFilters] = useState(false);

    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [adjuntosEdicion, setAdjuntosEdicion] = useState([]);
    const [saving, setSaving] = useState(false);

    const [tickets, setTickets] = useState([]);
    const [aprobadores, setAprobadores] = useState([]);
    const [form, setForm] = useState({
        TicketId: '', Que: '', Quien: '', FechaCompromiso: '',
        FechaCierreReal: '', Observaciones: '', Estado: 'Pendiente'
    });

    const isAdmin = user?.roleId === 1;
    const canEdit = [1, 2, 3].includes(user?.roleId);
    const activeFilterCount = [filterEstado, filterTipo, orden].filter(Boolean).length;

    const loadPlanes = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (filterEstado) params.append('estado', filterEstado);
            if (filterTipo) params.append('tipo', filterTipo);
            if (orden) params.append('orden', orden);
            const res = await axios.get(`${API}/planes-accion?${params}`, { headers: authHeaders() });
            setPlanes(res.data);
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    const loadTickets = async () => {
        try {
            const res = await axios.get(`${API}/pqrs`, { headers: authHeaders() });
            setTickets(res.data);
        } catch (e) { console.error(e); }
    };

    const loadAprobadores = async () => {
        try {
            const res = await axios.get(`${API}/configuracion/aprobadores`, { headers: authHeaders() });
            setAprobadores(res.data.filter(a => a.IsActive));
        } catch (e) { console.error(e); }
    };

    useEffect(() => { loadTickets(); loadAprobadores(); }, []);
    useEffect(() => { loadPlanes(); }, [search, filterEstado, filterTipo, orden]);

    // Al entrar desde el boton "Gestionar" de una PQRS, se abre directamente el
    // detalle de ese plan para no obligar a buscarlo en la lista.
    useEffect(() => {
        if (!planInicial) return;
        openDetail(planInicial).finally(() => onPlanInicialAbierto?.());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [planInicial]);

    const openCreate = () => {
        setEditingId(null);
        setForm({ TicketId: '', Que: '', Quien: '', FechaCompromiso: '', FechaCierreReal: '', Observaciones: '', Estado: 'Pendiente' });
        setShowModal(true);
    };

    const openEdit = (row) => {
        setEditingId(row.Id);
        setAdjuntosEdicion([]);
        axios.get(`${API}/planes-accion/${row.Id}`, { headers: authHeaders() })
            .then(r => setAdjuntosEdicion(r.data.adjuntos || []))
            .catch(() => setAdjuntosEdicion([]));
        setForm({
            TicketId: row.TicketId,
            Que: row.Que || '',
            Quien: row.Quien || '',
            FechaCompromiso: row.FechaCompromiso ? row.FechaCompromiso.split('T')[0] : '',
            FechaCierreReal: row.FechaCierreReal ? row.FechaCierreReal.split('T')[0] : '',
            Observaciones: row.Observaciones || '',
            Estado: row.Estado || 'Pendiente'
        });
        setShowModal(true);
    };

    const openDetail = async (id) => {
        try {
            const res = await axios.get(`${API}/planes-accion/${id}`, { headers: authHeaders() });
            setDetailData(res.data);
        } catch (e) { alert('Error al cargar detalle'); }
    };

    const handleSave = async () => {
        if (!editingId && !form.TicketId) return alert('Selecciona un PQRS');
        if (!form.Que?.trim()) return alert('El campo "Qué" es requerido');
        if (!form.Quien?.trim()) return alert('El campo "Quién" es requerido');
        if (!form.FechaCompromiso) return alert('La fecha compromiso es requerida');
        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`${API}/planes-accion/${editingId}`, form, { headers: authHeaders() });
            } else {
                await axios.post(`${API}/planes-accion`, form, { headers: authHeaders() });
            }
            setShowModal(false);
            loadPlanes();
        } catch (e) {
            alert(e.response?.data?.message || 'Error al guardar');
        } finally { setSaving(false); }
    };

    const handleDelete = async (row) => {
        if (!confirm(`¿Eliminar el plan de acción #${row.Id}?`)) return;
        try {
            await axios.delete(`${API}/planes-accion/${row.Id}`, { headers: authHeaders() });
            loadPlanes();
        } catch (e) { alert('Error al eliminar'); }
    };

    const selectStyle = { background: '#1e2d3d' };

    return (
        <div className="space-y-4">
            {/* Mobile: search + filter toggle + new button */}
            <div className="flex sm:hidden items-center gap-2">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input type="text" placeholder="Buscar planes..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim" />
                </div>
                <button onClick={() => setShowFilters(prev => !prev)}
                    className={`relative p-2.5 rounded-xl border transition-colors flex-shrink-0 ${showFilters ? 'bg-primary/20 text-primary border-primary/30' : 'bg-white/5 text-textDim border-white/10'}`}>
                    <SlidersHorizontal className="w-5 h-5" />
                    {activeFilterCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                            {activeFilterCount}
                        </span>
                    )}
                </button>
                {canEdit && (
                    <button onClick={openCreate} className="p-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl flex-shrink-0">
                        <Plus className="w-5 h-5" />
                    </button>
                )}
            </div>

            {/* Mobile collapsible filters */}
            {showFilters && (
                <div className="sm:hidden glass-card border border-white/10 rounded-2xl p-4 space-y-3">
                    <div className="relative">
                        <select value={filterEstado} onChange={e => setFilterEstado(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                            <option value="" style={selectStyle}>Todos los estados</option>
                            {['Pendiente', 'En Progreso', 'Cumplido', 'Vencido'].map(e => (
                                <option key={e} value={e} style={selectStyle}>{e}</option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="relative">
                        <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                            <option value="" style={selectStyle}>Todas las PQRS</option>
                            <option value="Interna" style={selectStyle}>Internas</option>
                            <option value="Externa" style={selectStyle}>Externas</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="relative">
                        <select value={orden} onChange={e => setOrden(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                            <option value="" style={selectStyle}>Mas recientes</option>
                            <option value="compromiso_asc" style={selectStyle}>Compromiso (proximas)</option>
                            <option value="compromiso_desc" style={selectStyle}>Compromiso (lejanas)</option>
                            <option value="creacion_asc" style={selectStyle}>Mas antiguas</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                </div>
            )}

            {/* Desktop filters */}
            <div className="hidden sm:flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input type="text" placeholder="Buscar planes de accion..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim" />
                </div>
                <div className="relative">
                    <select value={filterEstado} onChange={e => setFilterEstado(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                        <option value="" style={selectStyle}>Todos los estados</option>
                        {['Pendiente', 'En Progreso', 'Cumplido', 'Vencido'].map(e => (
                            <option key={e} value={e} style={selectStyle}>{e}</option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <div className="relative">
                    <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                        <option value="" style={selectStyle}>Todas las PQRS</option>
                        <option value="Interna" style={selectStyle}>Internas</option>
                        <option value="Externa" style={selectStyle}>Externas</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <div className="relative">
                    <select value={orden} onChange={e => setOrden(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8" style={selectStyle}>
                        <option value="" style={selectStyle}>Mas recientes</option>
                        <option value="compromiso_asc" style={selectStyle}>Compromiso (proximas)</option>
                        <option value="compromiso_desc" style={selectStyle}>Compromiso (lejanas)</option>
                        <option value="creacion_asc" style={selectStyle}>Mas antiguas</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {canEdit && (
                    <button onClick={openCreate}
                        className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all">
                        <Plus className="w-4 h-4" /> Nuevo Plan
                    </button>
                )}
            </div>

            {/* Table + Cards */}
            <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
                {/* Mobile cards */}
                <div className="sm:hidden divide-y divide-white/[0.04]">
                    {loading ? (
                        <div className="px-5 py-12 text-center">
                            <div className="flex items-center justify-center gap-3">
                                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                                <span className="text-textMuted text-sm">Cargando...</span>
                            </div>
                        </div>
                    ) : planes.length === 0 ? (
                        <div className="px-5 py-12 text-center text-textMuted text-sm">No hay planes de accion.</div>
                    ) : planes.map(p => (
                        <div key={p.Id} onClick={() => openDetail(p.Id)}
                            className={`px-3 py-3 cursor-pointer transition-colors ${estadoFila(p.Estado)}`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-[10px] text-textDim font-mono">#{p.TicketId}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${estadoBadge(p.Estado)}`}>
                                            {p.Estado}
                                        </span>
                                    </div>
                                    <p className="text-xs font-semibold text-white truncate">{p.Que}</p>
                                    <p className="text-[10px] text-textDim mt-0.5 truncate">{p.Quien} · Compromiso: {p.FechaCompromiso ? new Date(p.FechaCompromiso).toLocaleDateString() : '—'}</p>
                                </div>
                                {canEdit && (
                                    <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                                        <button onClick={() => openEdit(p)} className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                            <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        {isAdmin && (
                                            <button onClick={() => handleDelete(p)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Desktop table */}
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-white/5">
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">PQRS</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">Que</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">Quien</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">Compromiso</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">Cierre Real</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest">Estado</th>
                                <th className="px-4 py-3 text-[11px] font-bold text-textDim uppercase tracking-widest text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.03]">
                            {loading ? (
                                <tr><td colSpan="7" className="px-5 py-12 text-center">
                                    <div className="flex items-center justify-center gap-3">
                                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                                        <span className="text-textMuted text-sm">Cargando...</span>
                                    </div>
                                </td></tr>
                            ) : planes.length === 0 ? (
                                <tr><td colSpan="7" className="px-5 py-12 text-center text-textMuted text-sm">No hay planes de accion.</td></tr>
                            ) : planes.map(p => (
                                <tr key={p.Id} className={`transition-colors ${estadoFila(p.Estado)}`}>
                                    <td className="px-4 py-3">
                                        <span className="text-xs text-textDim font-mono">#{p.TicketId}</span>
                                        <p className="text-sm text-white font-medium truncate max-w-[160px]">{p.TicketTitulo}</p>
                                        <span className={`text-[10px] ${p.TicketTipo === 'Interna' ? 'text-sky-400' : 'text-violet-400'}`}>{p.TicketTipo}</span>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-textMuted max-w-[200px] truncate">{p.Que}</td>
                                    <td className="px-4 py-3 text-sm text-textMuted">{p.Quien}</td>
                                    <td className="px-4 py-3 text-sm text-textDim">{p.FechaCompromiso ? new Date(p.FechaCompromiso).toLocaleDateString() : '—'}</td>
                                    <td className="px-4 py-3 text-sm text-textDim">{p.FechaCierreReal ? new Date(p.FechaCierreReal).toLocaleDateString() : '—'}</td>
                                    <td className="px-4 py-3">
                                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${estadoBadge(p.Estado)}`}>
                                            {p.Estado}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <button onClick={() => openDetail(p.Id)}
                                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Ver detalle">
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            {canEdit && (
                                                <button onClick={() => openEdit(p)}
                                                    className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Editar">
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {isAdmin && (
                                                <button onClick={() => handleDelete(p)}
                                                    className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors" title="Eliminar">
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal Crear/Editar */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
                    <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                {editingId ? 'Editar Plan de Accion' : 'Nuevo Plan de Accion'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 space-y-4">
                            {/* PQRS asociado (solo al crear) */}
                            {!editingId && (
                                <div>
                                    <label className="block text-sm font-semibold text-textMuted mb-1.5">PQRS Asociado <span className="text-red-400">*</span></label>
                                    <select value={form.TicketId} onChange={e => setForm(p => ({ ...p, TicketId: e.target.value }))}
                                        className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" style={selectStyle}>
                                        <option value="" style={selectStyle}>— Seleccionar PQRS —</option>
                                        {tickets.map(t => (
                                            <option key={t.Id} value={t.Id} style={selectStyle}>
                                                #{t.Id} — {t.Titulo} ({t.Tipo})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            {editingId && (
                                <div className="px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-textMuted">
                                    PQRS #{form.TicketId}
                                </div>
                            )}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Que (Accion a realizar) <span className="text-red-400">*</span></label>
                                <textarea value={form.Que} onChange={e => setForm(p => ({ ...p, Que: e.target.value }))}
                                    rows={3} placeholder="Describe la accion correctiva o preventiva..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim resize-none" />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Quién (Responsable) <span className="text-red-400">*</span></label>
                                <select value={form.Quien} onChange={e => setForm(p => ({ ...p, Quien: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" style={selectStyle}>
                                    <option value="" style={selectStyle}>— Seleccionar responsable —</option>
                                    {aprobadores.map(a => (
                                        <option key={a.Id} value={a.Nombre} style={selectStyle}>{a.Nombre}{a.Cargo ? ` — ${a.Cargo}` : ''}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Fecha Compromiso <span className="text-red-400">*</span></label>
                                <input type="date" value={form.FechaCompromiso} onChange={e => setForm(p => ({ ...p, FechaCompromiso: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" />
                            </div>
                            {editingId && (
                                <>
                                    <div>
                                        <label className="block text-sm font-semibold text-textMuted mb-1.5">Estado</label>
                                        <select value={form.Estado} onChange={e => setForm(p => ({ ...p, Estado: e.target.value }))}
                                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" style={selectStyle}>
                                            {['Pendiente', 'En Progreso', 'Cumplido', 'Vencido'].map(e => (
                                                <option key={e} value={e} style={selectStyle}>{e}</option>
                                            ))}
                                        </select>
                                    </div>
                                    {(form.Estado === 'Cumplido' || form.FechaCierreReal) && (
                                        <div>
                                            <label className="block text-sm font-semibold text-textMuted mb-1.5">Fecha Cierre Real</label>
                                            <input type="date" value={form.FechaCierreReal} onChange={e => setForm(p => ({ ...p, FechaCierreReal: e.target.value }))}
                                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" />
                                        </div>
                                    )}
                                </>
                            )}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Seguimiento</label>
                                <textarea value={form.Observaciones} onChange={e => setForm(p => ({ ...p, Observaciones: e.target.value }))}
                                    rows={3} placeholder="Avances, acuerdos y resultados del seguimiento..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim resize-y" />
                            </div>

                            {/* Las evidencias cuelgan del plan, asi que solo se pueden
                                adjuntar sobre uno ya creado. */}
                            {editingId ? (
                                <div className="glass border border-white/5 p-4 rounded-xl">
                                    <EvidenciasPlan
                                        planId={editingId}
                                        adjuntos={adjuntosEdicion}
                                        canEdit={canEdit}
                                        user={user}
                                        onCambio={setAdjuntosEdicion}
                                    />
                                </div>
                            ) : (
                                <p className="text-[11px] text-textDim italic">
                                    Podras adjuntar evidencias despues de guardar el plan.
                                </p>
                            )}
                        </div>
                        <div className="flex gap-3 px-6 py-4 border-t border-white/5 flex-shrink-0">
                            <button onClick={() => setShowModal(false)}
                                className="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleSave} disabled={saving}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-bold disabled:opacity-50 transition-opacity">
                                <Save className="w-4 h-4" /> {saving ? 'Guardando...' : 'Guardar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Detalle */}
            {detailData && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
                    <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                Plan de Accion #{detailData.Id}
                            </h3>
                            <button onClick={() => setDetailData(null)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6">
                            {/* PQRS info */}
                            <div className="glass border border-white/5 p-4 rounded-xl mb-4">
                                <span className="text-[10px] text-textDim uppercase tracking-widest font-bold">PQRS Asociado</span>
                                <p className="text-sm text-white mt-1 font-semibold">#{detailData.TicketId} — {detailData.TicketTitulo}</p>
                                <span className={`text-[11px] ${detailData.TicketTipo === 'Interna' ? 'text-sky-400' : 'text-violet-400'}`}>
                                    {detailData.TicketTipo}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Estado</span>
                                    <div className="mt-1">
                                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${estadoBadge(detailData.Estado)}`}>
                                            {detailData.Estado}
                                        </span>
                                    </div>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Responsable</span>
                                    <p className="text-sm text-white mt-1">{detailData.Quien}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Fecha Compromiso</span>
                                    <p className="text-sm text-white mt-1 flex items-center gap-1.5">
                                        <Calendar className="w-3.5 h-3.5 text-textDim" />
                                        {detailData.FechaCompromiso ? new Date(detailData.FechaCompromiso).toLocaleDateString() : '—'}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Fecha Cierre Real</span>
                                    <p className="text-sm text-white mt-1">
                                        {detailData.FechaCierreReal ? new Date(detailData.FechaCierreReal).toLocaleDateString() : '—'}
                                    </p>
                                </div>
                            </div>

                            <div className="mb-4">
                                <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Que (Accion)</span>
                                <p className="text-sm text-textMuted mt-1 whitespace-pre-wrap">{detailData.Que}</p>
                            </div>

                            <div className="mb-4">
                                <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Seguimiento</span>
                                <p className="text-sm text-textMuted mt-1 whitespace-pre-wrap">
                                    {detailData.Observaciones || <span className="text-textDim italic">Sin seguimiento registrado</span>}
                                </p>
                            </div>

                            <div className="glass border border-white/5 p-4 rounded-xl mb-4">
                                <EvidenciasPlan
                                    planId={detailData.Id}
                                    adjuntos={detailData.adjuntos || []}
                                    canEdit={canEdit}
                                    user={user}
                                    onCambio={(adjuntos) => setDetailData(d => ({ ...d, adjuntos }))}
                                />
                            </div>

                            <div className="text-xs text-textDim">
                                Creado por {detailData.CreatedByName} el {new Date(detailData.CreatedAt).toLocaleDateString()}
                            </div>
                        </div>
                        <div className="flex gap-3 px-6 py-4 border-t border-white/5 flex-shrink-0">
                            {canEdit && (
                                <button onClick={() => { setDetailData(null); openEdit(detailData); }}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-sm font-semibold border border-primary/20 transition-colors">
                                    <Pencil className="w-4 h-4" /> Editar
                                </button>
                            )}
                            <button onClick={() => setDetailData(null)}
                                className="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PlanesDeAccion;
