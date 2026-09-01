import { useState, useEffect } from 'react';
import axios from 'axios';
import {
    Plus, X, Save, Search, Eye, Trash2, Pencil, ChevronDown,
    SlidersHorizontal, Layers, FileText, Upload, TrendingUp,
    MessageSquare, Calendar, User, AlertTriangle, CheckCircle,
    Clock, XCircle, Paperclip, ChevronUp, Download
} from 'lucide-react';

const API = '/api';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const TIPOS_HALLAZGO = ['No Conformidad', 'Observacion', 'Oportunidad de Mejora'];
const ESTADOS = ['Abierto', 'En Progreso', 'Cerrado', 'Vencido'];

const estadoBadge = (estado) => {
    const map = {
        'Abierto': 'bg-white/5 text-gray-300 border-white/15',
        'En Progreso': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        'Cerrado': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'Vencido': 'bg-red-500/10 text-red-400 border-red-500/20',
    };
    return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
};

const estadoIcon = (estado) => {
    if (estado === 'Cerrado') return <CheckCircle className="w-3 h-3" />;
    if (estado === 'En Progreso') return <Clock className="w-3 h-3" />;
    if (estado === 'Vencido') return <XCircle className="w-3 h-3" />;
    return <AlertTriangle className="w-3 h-3" />;
};

const tipoBadge = (tipo) => {
    if (tipo === 'No Conformidad') return 'bg-red-500/10 text-red-400 border-red-500/20';
    if (tipo === 'Observacion') return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    return 'bg-sky-500/10 text-sky-400 border-sky-500/20';
};

const ProgressBar = ({ value }) => {
    const color = value >= 100 ? 'bg-emerald-500' : value >= 60 ? 'bg-amber-500' : value >= 30 ? 'bg-sky-500' : 'bg-red-500';
    return (
        <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
            </div>
            <span className="text-xs font-semibold text-white/70 w-8 text-right">{value}%</span>
        </div>
    );
};

const emptyForm = {
    NumeroAuditoria: '', TipoHallazgo: 'No Conformidad', Criterio: '', Auditor: '',
    Causa: '', CausaRaiz: '', Descripcion: '', AccionCorrectiva: '',
    AreaId: '', ResponsableUserId: '', Avance: 0, Estado: 'Abierto',
    FechaHallazgo: '', FechaCompromiso: '', FechaCierreReal: ''
};

const BaseCapa = ({ user }) => {
    const [registros, setRegistros] = useState([]);
    const [loading, setLoading] = useState(true);
    const [areas, setAreas] = useState([]);
    const [usuarios, setUsuarios] = useState([]);

    // Filtros
    const [search, setSearch] = useState('');
    const [filterEstado, setFilterEstado] = useState('');
    const [filterArea, setFilterArea] = useState('');
    const [filterTipo, setFilterTipo] = useState('');
    const [showFilters, setShowFilters] = useState(false);

    // Modal crear/editar
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [adjuntos, setAdjuntos] = useState([]);
    const [saving, setSaving] = useState(false);

    // Panel de detalle
    const [detalle, setDetalle] = useState(null);
    const [detalleLoading, setDetalleLoading] = useState(false);
    const [adjuntoUrls, setAdjuntoUrls] = useState({});
    const [adjuntoLoading, setAdjuntoLoading] = useState({});

    // Seguimientos
    const [showSeguimientoForm, setShowSeguimientoForm] = useState(false);
    const [seguimientoForm, setSeguimientoForm] = useState({ Comentario: '', AvanceNuevo: 0, FechaSeguimiento: '' });
    const [savingSeguimiento, setSavingSeguimiento] = useState(false);

    // Adjuntos en detalle
    const [showUploadPanel, setShowUploadPanel] = useState(false);
    const [nuevosAdjuntos, setNuevosAdjuntos] = useState([]);
    const [uploadingAdjuntos, setUploadingAdjuntos] = useState(false);

    const activeFilterCount = [filterEstado, filterArea, filterTipo].filter(Boolean).length;

    const loadRegistros = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (filterEstado) params.append('estado', filterEstado);
            if (filterArea) params.append('areaId', filterArea);
            if (filterTipo) params.append('tipoHallazgo', filterTipo);
            const res = await axios.get(`${API}/base-capa?${params}`, { headers: authHeaders() });
            setRegistros(res.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const loadCatalogs = async () => {
        try {
            const [arRes, usRes] = await Promise.all([
                axios.get(`${API}/configuracion/areas`, { headers: authHeaders() }),
                axios.get(`${API}/users`, { headers: authHeaders() }),
            ]);
            setAreas(arRes.data.filter(a => a.IsActive));
            setUsuarios(usRes.data.filter(u => u.IsActive));
        } catch (e) {
            console.error(e);
        }
    };

    useEffect(() => { loadCatalogs(); }, []);
    useEffect(() => { loadRegistros(); }, [search, filterEstado, filterArea, filterTipo]);

    const openCreate = () => {
        setEditingId(null);
        setForm({ ...emptyForm, FechaSeguimiento: '' });
        setAdjuntos([]);
        setShowModal(true);
    };

    const openEdit = (row) => {
        setEditingId(row.Id);
        setForm({
            NumeroAuditoria: row.NumeroAuditoria || '',
            TipoHallazgo: row.TipoHallazgo || 'No Conformidad',
            Criterio: row.Criterio || '',
            Auditor: row.Auditor || '',
            Causa: row.Causa || '',
            CausaRaiz: row.CausaRaiz || '',
            Descripcion: row.Descripcion || '',
            AccionCorrectiva: row.AccionCorrectiva || '',
            AreaId: row.AreaId || '',
            ResponsableUserId: row.ResponsableUserId || '',
            Avance: row.Avance ?? 0,
            Estado: row.Estado || 'Abierto',
            FechaHallazgo: row.FechaHallazgo ? row.FechaHallazgo.split('T')[0] : '',
            FechaCompromiso: row.FechaCompromiso ? row.FechaCompromiso.split('T')[0] : '',
            FechaCierreReal: row.FechaCierreReal ? row.FechaCierreReal.split('T')[0] : '',
        });
        setAdjuntos([]);
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!form.Causa.trim()) return alert('La causa es obligatoria');
        if (!form.Descripcion.trim()) return alert('La descripción es obligatoria');
        if (!form.ResponsableUserId) return alert('El responsable es obligatorio');

        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`${API}/base-capa/${editingId}`, form, { headers: authHeaders() });
            } else {
                const fd = new FormData();
                Object.entries(form).forEach(([k, v]) => { if (v !== '' && v !== null) fd.append(k, v); });
                adjuntos.forEach(f => fd.append('adjuntos', f));
                await axios.post(`${API}/base-capa`, fd, {
                    headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
                });
            }
            setShowModal(false);
            await loadRegistros();
            if (detalle) openDetalle(detalle.registro.Id);
        } catch (e) {
            console.error(e);
            alert(e.response?.data?.message || 'Error al guardar');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('¿Eliminar este registro?')) return;
        try {
            await axios.delete(`${API}/base-capa/${id}`, { headers: authHeaders() });
            setRegistros(prev => prev.filter(r => r.Id !== id));
            if (detalle?.registro?.Id === id) setDetalle(null);
        } catch (e) {
            console.error(e);
        }
    };

    const openDetalle = async (id) => {
        setDetalleLoading(true);
        setDetalle(null);
        setAdjuntoUrls({});
        setShowSeguimientoForm(false);
        setShowUploadPanel(false);
        setNuevosAdjuntos([]);
        try {
            const res = await axios.get(`${API}/base-capa/${id}`, { headers: authHeaders() });
            setDetalle(res.data);
            setSeguimientoForm(prev => ({ ...prev, AvanceNuevo: res.data.registro.Avance, FechaSeguimiento: new Date().toISOString().split('T')[0] }));
        } catch (e) {
            console.error(e);
        } finally {
            setDetalleLoading(false);
        }
    };

    const loadAdjuntoUrl = async (adjuntoId) => {
        if (adjuntoUrls[adjuntoId] || adjuntoLoading[adjuntoId]) return;
        setAdjuntoLoading(prev => ({ ...prev, [adjuntoId]: true }));
        try {
            const res = await axios.get(`${API}/base-capa/adjuntos/${adjuntoId}/url`, { headers: authHeaders() });
            setAdjuntoUrls(prev => ({ ...prev, [adjuntoId]: res.data.url }));
        } catch (e) {
            console.error(e);
        } finally {
            setAdjuntoLoading(prev => ({ ...prev, [adjuntoId]: false }));
        }
    };

    const handleDeleteAdjunto = async (adjuntoId) => {
        if (!confirm('¿Eliminar este adjunto?')) return;
        try {
            await axios.delete(`${API}/base-capa/adjuntos/${adjuntoId}`, { headers: authHeaders() });
            setDetalle(prev => ({
                ...prev,
                adjuntos: prev.adjuntos.filter(a => a.Id !== adjuntoId)
            }));
        } catch (e) {
            console.error(e);
        }
    };

    const handleUploadAdjuntos = async () => {
        if (!nuevosAdjuntos.length || !detalle) return;
        setUploadingAdjuntos(true);
        try {
            const fd = new FormData();
            nuevosAdjuntos.forEach(f => fd.append('adjuntos', f));
            await axios.post(`${API}/base-capa/${detalle.registro.Id}/adjuntos`, fd, {
                headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
            });
            setNuevosAdjuntos([]);
            setShowUploadPanel(false);
            await openDetalle(detalle.registro.Id);
        } catch (e) {
            console.error(e);
            alert(e.response?.data?.message || 'Error al subir adjuntos');
        } finally {
            setUploadingAdjuntos(false);
        }
    };

    const handleAddSeguimiento = async () => {
        if (!seguimientoForm.Comentario.trim()) return alert('El comentario es obligatorio');
        if (!seguimientoForm.FechaSeguimiento) return alert('La fecha es obligatoria');
        setSavingSeguimiento(true);
        try {
            await axios.post(`${API}/base-capa/${detalle.registro.Id}/seguimientos`, seguimientoForm, { headers: authHeaders() });
            setShowSeguimientoForm(false);
            setSeguimientoForm({ Comentario: '', AvanceNuevo: detalle.registro.Avance, FechaSeguimiento: new Date().toISOString().split('T')[0] });
            await openDetalle(detalle.registro.Id);
            await loadRegistros();
        } catch (e) {
            console.error(e);
            alert(e.response?.data?.message || 'Error al guardar seguimiento');
        } finally {
            setSavingSeguimiento(false);
        }
    };

    const fmt = (d) => d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const isVencido = (row) => row.FechaCompromiso && row.Estado !== 'Cerrado' && new Date(row.FechaCompromiso) < new Date();

    return (
        <div className="flex gap-4 h-full">
            {/* Lista principal */}
            <div className={`flex flex-col gap-4 transition-all duration-300 ${detalle ? 'w-full lg:w-1/2 xl:w-2/5' : 'w-full'}`}>
                {/* Barra de acciones */}
                <div className="flex items-center gap-3 flex-wrap">
                    <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            placeholder="Buscar auditoría, causa, área..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2.5 bg-white/5 rounded-xl text-sm border border-white/10 text-white placeholder:text-textDim focus:outline-none focus:border-primary/40 transition-colors"
                        />
                    </div>
                    <button
                        onClick={() => setShowFilters(p => !p)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm border transition-colors ${showFilters || activeFilterCount > 0 ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'}`}
                    >
                        <SlidersHorizontal className="w-4 h-4" />
                        {activeFilterCount > 0 && <span className="bg-primary text-white text-xs w-4 h-4 rounded-full flex items-center justify-center font-bold">{activeFilterCount}</span>}
                    </button>
                    <button
                        onClick={openCreate}
                        className="bg-gradient-to-r from-primary to-primary-dark text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all flex items-center gap-2"
                    >
                        <Plus className="w-4 h-4" />
                        <span className="hidden sm:inline">Nuevo Registro</span>
                    </button>
                </div>

                {/* Filtros */}
                {showFilters && (
                    <div className="glass-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="text-xs text-textMuted mb-1 block">Estado</label>
                            <select value={filterEstado} onChange={e => setFilterEstado(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                                <option value="" style={{ background: '#1e2d3d' }}>Todos</option>
                                {ESTADOS.map(e => <option key={e} value={e} style={{ background: '#1e2d3d' }}>{e}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-textMuted mb-1 block">Área</label>
                            <select value={filterArea} onChange={e => setFilterArea(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                                <option value="" style={{ background: '#1e2d3d' }}>Todas</option>
                                {areas.map(a => <option key={a.Id} value={a.Id} style={{ background: '#1e2d3d' }}>{a.Nombre}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-textMuted mb-1 block">Tipo de Hallazgo</label>
                            <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                                <option value="" style={{ background: '#1e2d3d' }}>Todos</option>
                                {TIPOS_HALLAZGO.map(t => <option key={t} value={t} style={{ background: '#1e2d3d' }}>{t}</option>)}
                            </select>
                        </div>
                    </div>
                )}

                {/* Tabla */}
                <div className="glass-card rounded-2xl overflow-hidden">
                    {loading ? (
                        <div className="p-12 text-center text-textMuted text-sm">Cargando registros...</div>
                    ) : registros.length === 0 ? (
                        <div className="p-12 text-center">
                            <Layers className="w-10 h-10 text-textDim mx-auto mb-3" />
                            <p className="text-textMuted text-sm">No hay registros. Crea el primero.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-white/5">
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider">Auditoría</th>
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider hidden md:table-cell">Tipo</th>
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider hidden lg:table-cell">Responsable</th>
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider">Avance</th>
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider">Estado</th>
                                        <th className="text-left px-4 py-3 text-xs text-textDim font-semibold uppercase tracking-wider hidden xl:table-cell">Compromiso</th>
                                        <th className="px-4 py-3"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {registros.map(row => {
                                        const vencido = isVencido(row);
                                        const isActive = detalle?.registro?.Id === row.Id;
                                        return (
                                            <tr
                                                key={row.Id}
                                                className={`hover:bg-white/3 transition-colors cursor-pointer ${isActive ? 'bg-primary/5' : ''}`}
                                                onClick={() => openDetalle(row.Id)}
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="font-medium text-white truncate max-w-[140px]">
                                                        {row.NumeroAuditoria || `#${row.Id}`}
                                                    </div>
                                                    <div className="text-xs text-textDim truncate max-w-[140px] mt-0.5">{row.Causa}</div>
                                                    {row.UltimoSeguimientoComentario && (
                                                        <div className="text-xs text-primary/70 truncate max-w-[140px] mt-0.5 flex items-center gap-1">
                                                            <MessageSquare className="w-3 h-3 flex-shrink-0" />
                                                            {row.UltimoSeguimientoComentario}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 hidden md:table-cell">
                                                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${tipoBadge(row.TipoHallazgo)}`}>
                                                        {row.TipoHallazgo}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 hidden lg:table-cell text-white/70 text-xs">{row.ResponsableNombre || '—'}</td>
                                                <td className="px-4 py-3 min-w-[100px]">
                                                    <ProgressBar value={row.Avance} />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${estadoBadge(vencido ? 'Vencido' : row.Estado)}`}>
                                                        {estadoIcon(vencido ? 'Vencido' : row.Estado)}
                                                        {vencido ? 'Vencido' : row.Estado}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 hidden xl:table-cell text-xs text-textDim">
                                                    {row.FechaCompromiso ? (
                                                        <span className={vencido ? 'text-red-400' : ''}>{fmt(row.FechaCompromiso)}</span>
                                                    ) : '—'}
                                                </td>
                                                <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                                                    <div className="flex items-center gap-1">
                                                        <button onClick={() => { openEdit(row); }} className="p-1.5 rounded-lg text-textDim hover:text-primary hover:bg-primary/10 transition-colors">
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button onClick={() => handleDelete(row.Id)} className="p-1.5 rounded-lg text-textDim hover:text-red-400 hover:bg-red-500/10 transition-colors">
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <p className="text-xs text-textDim text-center">{registros.length} registro{registros.length !== 1 ? 's' : ''}</p>
            </div>

            {/* Panel de Detalle */}
            {(detalle || detalleLoading) && (
                <div className="hidden lg:flex flex-col flex-1 min-w-0 gap-4">
                    {detalleLoading ? (
                        <div className="glass-card rounded-2xl p-8 text-center text-textMuted text-sm">Cargando detalle...</div>
                    ) : detalle && (
                        <>
                            {/* Header detalle */}
                            <div className="glass-card rounded-2xl p-5">
                                <div className="flex items-start justify-between gap-3 mb-4">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap mb-1">
                                            <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${tipoBadge(detalle.registro.TipoHallazgo)}`}>
                                                {detalle.registro.TipoHallazgo}
                                            </span>
                                            <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${estadoBadge(detalle.registro.Estado)}`}>
                                                {estadoIcon(detalle.registro.Estado)}
                                                {detalle.registro.Estado}
                                            </span>
                                            {detalle.registro.NumeroAuditoria && (
                                                <span className="text-xs text-primary font-mono">#{detalle.registro.NumeroAuditoria}</span>
                                            )}
                                        </div>
                                        <h3 className="text-base font-bold text-white leading-snug">{detalle.registro.Causa}</h3>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button onClick={() => openEdit(detalle.registro)} className="p-2 rounded-xl text-textDim hover:text-primary hover:bg-primary/10 transition-colors">
                                            <Pencil className="w-4 h-4" />
                                        </button>
                                        <button onClick={() => setDetalle(null)} className="p-2 rounded-xl text-textDim hover:text-white hover:bg-white/10 transition-colors">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Avance */}
                                <div className="mb-4">
                                    <div className="flex justify-between text-xs text-textMuted mb-1.5">
                                        <span>Avance general</span>
                                        <span className="font-semibold text-white">{detalle.registro.Avance}%</span>
                                    </div>
                                    <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all ${detalle.registro.Avance >= 100 ? 'bg-emerald-500' : detalle.registro.Avance >= 60 ? 'bg-amber-500' : 'bg-sky-500'}`}
                                            style={{ width: `${detalle.registro.Avance}%` }}
                                        />
                                    </div>
                                </div>

                                {/* Info grid */}
                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    {[
                                        { label: 'Área', value: detalle.registro.AreaNombre },
                                        { label: 'Responsable', value: detalle.registro.ResponsableNombre },
                                        { label: 'Auditor', value: detalle.registro.Auditor },
                                        { label: 'Criterio', value: detalle.registro.Criterio },
                                        { label: 'Fecha Hallazgo', value: fmt(detalle.registro.FechaHallazgo) },
                                        { label: 'Fecha Compromiso', value: fmt(detalle.registro.FechaCompromiso) },
                                    ].map(({ label, value }) => value && (
                                        <div key={label}>
                                            <span className="text-textDim block">{label}</span>
                                            <span className="text-white/80 font-medium">{value}</span>
                                        </div>
                                    ))}
                                </div>

                                {detalle.registro.Descripcion && (
                                    <div className="mt-3 pt-3 border-t border-white/5">
                                        <p className="text-xs text-textDim mb-1">Descripción</p>
                                        <p className="text-sm text-white/80 whitespace-pre-wrap">{detalle.registro.Descripcion}</p>
                                    </div>
                                )}
                                {detalle.registro.AccionCorrectiva && (
                                    <div className="mt-3 pt-3 border-t border-white/5">
                                        <p className="text-xs text-textDim mb-1">Acción Correctiva</p>
                                        <p className="text-sm text-white/80 whitespace-pre-wrap">{detalle.registro.AccionCorrectiva}</p>
                                    </div>
                                )}
                                {detalle.registro.CausaRaiz && (
                                    <div className="mt-3 pt-3 border-t border-white/5">
                                        <p className="text-xs text-textDim mb-1">Análisis de Causa Raíz</p>
                                        <p className="text-sm text-white/80 whitespace-pre-wrap">{detalle.registro.CausaRaiz}</p>
                                    </div>
                                )}
                            </div>

                            {/* Adjuntos */}
                            <div className="glass-card rounded-2xl p-5">
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                                        <Paperclip className="w-4 h-4 text-primary" />
                                        Documentos adjuntos
                                        <span className="text-xs text-textDim">({detalle.adjuntos.length})</span>
                                    </h4>
                                    <button
                                        onClick={() => setShowUploadPanel(p => !p)}
                                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 hover:bg-primary/10 text-textMuted hover:text-primary border border-white/10 hover:border-primary/20 transition-colors"
                                    >
                                        <Upload className="w-3.5 h-3.5" />
                                        Subir
                                    </button>
                                </div>

                                {showUploadPanel && (
                                    <div className="mb-3 p-3 bg-white/3 rounded-xl border border-white/10">
                                        <input
                                            type="file"
                                            multiple
                                            onChange={e => setNuevosAdjuntos(Array.from(e.target.files))}
                                            className="block text-xs text-textMuted mb-2 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-primary/20 file:text-primary"
                                        />
                                        {nuevosAdjuntos.length > 0 && (
                                            <button
                                                onClick={handleUploadAdjuntos}
                                                disabled={uploadingAdjuntos}
                                                className="text-xs bg-primary/20 text-primary px-3 py-1.5 rounded-lg hover:bg-primary/30 transition-colors disabled:opacity-50"
                                            >
                                                {uploadingAdjuntos ? 'Subiendo...' : `Subir ${nuevosAdjuntos.length} archivo(s)`}
                                            </button>
                                        )}
                                    </div>
                                )}

                                {detalle.adjuntos.length === 0 ? (
                                    <p className="text-xs text-textDim text-center py-3">Sin adjuntos</p>
                                ) : (
                                    <div className="space-y-2">
                                        {detalle.adjuntos.map(adj => (
                                            <div key={adj.Id} className="flex items-center gap-3 p-2.5 rounded-xl bg-white/3 border border-white/8 group">
                                                <FileText className="w-4 h-4 text-primary flex-shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-xs text-white font-medium truncate">{adj.FileName}</p>
                                                    <p className="text-xs text-textDim">{adj.UploadedByName} · {fmt(adj.CreatedAt)}</p>
                                                </div>
                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    {adjuntoUrls[adj.Id] ? (
                                                        <a href={adjuntoUrls[adj.Id]} target="_blank" rel="noreferrer"
                                                            className="p-1.5 rounded-lg hover:bg-primary/10 text-primary transition-colors">
                                                            <Download className="w-3.5 h-3.5" />
                                                        </a>
                                                    ) : (
                                                        <button
                                                            onClick={() => loadAdjuntoUrl(adj.Id)}
                                                            disabled={adjuntoLoading[adj.Id]}
                                                            className="p-1.5 rounded-lg hover:bg-primary/10 text-textDim hover:text-primary transition-colors disabled:opacity-50"
                                                        >
                                                            <Download className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <button onClick={() => handleDeleteAdjunto(adj.Id)}
                                                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-textDim hover:text-red-400 transition-colors">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Seguimientos */}
                            <div className="glass-card rounded-2xl p-5">
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                                        <TrendingUp className="w-4 h-4 text-primary" />
                                        Seguimientos
                                        <span className="text-xs text-textDim">({detalle.seguimientos.length})</span>
                                    </h4>
                                    <button
                                        onClick={() => setShowSeguimientoForm(p => !p)}
                                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-primary/15 hover:bg-primary/25 text-primary border border-primary/20 transition-colors"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Agregar
                                    </button>
                                </div>

                                {/* Formulario de nuevo seguimiento */}
                                {showSeguimientoForm && (
                                    <div className="mb-4 p-4 bg-white/3 rounded-xl border border-primary/15 space-y-3">
                                        <div>
                                            <label className="text-xs text-textMuted mb-1 block">Comentario *</label>
                                            <textarea
                                                rows={3}
                                                value={seguimientoForm.Comentario}
                                                onChange={e => setSeguimientoForm(p => ({ ...p, Comentario: e.target.value }))}
                                                placeholder="Describe el avance realizado..."
                                                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-textDim focus:outline-none focus:border-primary/40 resize-none"
                                            />
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="text-xs text-textMuted mb-1 block">Nuevo Avance: {seguimientoForm.AvanceNuevo}%</label>
                                                <input
                                                    type="range" min={0} max={100} step={5}
                                                    value={seguimientoForm.AvanceNuevo}
                                                    onChange={e => setSeguimientoForm(p => ({ ...p, AvanceNuevo: parseInt(e.target.value) }))}
                                                    className="w-full accent-primary"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs text-textMuted mb-1 block">Fecha Seguimiento *</label>
                                                <input
                                                    type="date"
                                                    value={seguimientoForm.FechaSeguimiento}
                                                    onChange={e => setSeguimientoForm(p => ({ ...p, FechaSeguimiento: e.target.value }))}
                                                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/40"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={handleAddSeguimiento}
                                                disabled={savingSeguimiento}
                                                className="flex items-center gap-2 px-4 py-2 bg-primary/20 hover:bg-primary/30 text-primary rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                                            >
                                                <Save className="w-3.5 h-3.5" />
                                                {savingSeguimiento ? 'Guardando...' : 'Guardar Seguimiento'}
                                            </button>
                                            <button onClick={() => setShowSeguimientoForm(false)}
                                                className="px-3 py-2 text-textDim hover:text-white text-xs rounded-lg transition-colors">
                                                Cancelar
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Lista de seguimientos */}
                                {detalle.seguimientos.length === 0 ? (
                                    <p className="text-xs text-textDim text-center py-3">Sin seguimientos aún</p>
                                ) : (
                                    <div className="space-y-3">
                                        {detalle.seguimientos.map((seg, i) => (
                                            <div key={seg.Id} className={`p-3 rounded-xl border ${i === 0 ? 'bg-primary/5 border-primary/15' : 'bg-white/2 border-white/8'}`}>
                                                <div className="flex items-center justify-between mb-2">
                                                    <div className="flex items-center gap-2">
                                                        <User className="w-3.5 h-3.5 text-primary" />
                                                        <span className="text-xs font-semibold text-white">{seg.CreadoPorNombre}</span>
                                                        {i === 0 && <span className="text-xs bg-primary/20 text-primary px-1.5 py-0.5 rounded-full">Último</span>}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs text-textDim flex items-center gap-1">
                                                            <Calendar className="w-3 h-3" />
                                                            {fmt(seg.FechaSeguimiento)}
                                                        </span>
                                                        <span className="text-xs text-textDim">→</span>
                                                        <span className={`text-xs font-bold ${seg.AvanceNuevo >= 100 ? 'text-emerald-400' : seg.AvanceNuevo >= 60 ? 'text-amber-400' : 'text-sky-400'}`}>
                                                            {seg.AvanceNuevo}%
                                                        </span>
                                                    </div>
                                                </div>
                                                <p className="text-sm text-white/80 whitespace-pre-wrap">{seg.Comentario}</p>
                                                {seg.AvanceAnterior !== seg.AvanceNuevo && (
                                                    <p className="text-xs text-textDim mt-1">
                                                        Avance: {seg.AvanceAnterior}% → {seg.AvanceNuevo}%
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* Modal Crear/Editar */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)}>
                    <div className="modal-sheet glass-card rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                        <div className="sticky top-0 bg-[#0f1a24]/80 backdrop-blur-md p-5 border-b border-white/8 flex items-center justify-between">
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <Layers className="w-5 h-5 text-primary" />
                                {editingId ? 'Editar Registro' : 'Nuevo Registro — Base Capa'}
                            </h2>
                            <button onClick={() => setShowModal(false)} className="p-2 rounded-xl hover:bg-white/10 text-textDim hover:text-white transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-6">
                            {/* Sección: Datos de Auditoría */}
                            <section>
                                <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-3">Datos de la Auditoría</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <FormField label="N° / Código de Auditoría">
                                        <input type="text" value={form.NumeroAuditoria} onChange={e => setForm(p => ({ ...p, NumeroAuditoria: e.target.value }))}
                                            placeholder="Ej. AUD-2025-001"
                                            className="field" />
                                    </FormField>
                                    <FormField label="Tipo de Hallazgo *">
                                        <select value={form.TipoHallazgo} onChange={e => setForm(p => ({ ...p, TipoHallazgo: e.target.value }))} className="field">
                                            {TIPOS_HALLAZGO.map(t => <option key={t} value={t} style={{ background: '#1e2d3d' }}>{t}</option>)}
                                        </select>
                                    </FormField>
                                    <FormField label="Criterio / Cláusula">
                                        <input type="text" value={form.Criterio} onChange={e => setForm(p => ({ ...p, Criterio: e.target.value }))}
                                            placeholder="Ej. ISO 9001:2015 - 8.7.1"
                                            className="field" />
                                    </FormField>
                                    <FormField label="Auditor">
                                        <input type="text" value={form.Auditor} onChange={e => setForm(p => ({ ...p, Auditor: e.target.value }))}
                                            placeholder="Nombre del auditor"
                                            className="field" />
                                    </FormField>
                                    <FormField label="Fecha del Hallazgo">
                                        <input type="date" value={form.FechaHallazgo} onChange={e => setForm(p => ({ ...p, FechaHallazgo: e.target.value }))} className="field" />
                                    </FormField>
                                    <FormField label="Fecha Compromiso">
                                        <input type="date" value={form.FechaCompromiso} onChange={e => setForm(p => ({ ...p, FechaCompromiso: e.target.value }))} className="field" />
                                    </FormField>
                                </div>
                            </section>

                            {/* Sección: Hallazgo */}
                            <section>
                                <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-3">Detalle del Hallazgo</h3>
                                <div className="space-y-3">
                                    <FormField label="Causa *">
                                        <textarea rows={2} value={form.Causa} onChange={e => setForm(p => ({ ...p, Causa: e.target.value }))}
                                            placeholder="Describe la causa del hallazgo..."
                                            className="field resize-none" />
                                    </FormField>
                                    <FormField label="Descripción *">
                                        <textarea rows={3} value={form.Descripcion} onChange={e => setForm(p => ({ ...p, Descripcion: e.target.value }))}
                                            placeholder="Describe en detalle el hallazgo encontrado..."
                                            className="field resize-none" />
                                    </FormField>
                                    <FormField label="Análisis de Causa Raíz">
                                        <textarea rows={2} value={form.CausaRaiz} onChange={e => setForm(p => ({ ...p, CausaRaiz: e.target.value }))}
                                            placeholder="5 Porqués, Ishikawa, Pareto..."
                                            className="field resize-none" />
                                    </FormField>
                                    <FormField label="Acción Correctiva Planificada">
                                        <textarea rows={2} value={form.AccionCorrectiva} onChange={e => setForm(p => ({ ...p, AccionCorrectiva: e.target.value }))}
                                            placeholder="¿Qué se va a hacer para corregirlo?"
                                            className="field resize-none" />
                                    </FormField>
                                </div>
                            </section>

                            {/* Sección: Responsabilidad */}
                            <section>
                                <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-3">Responsabilidad y Estado</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <FormField label="Área">
                                        <select value={form.AreaId} onChange={e => setForm(p => ({ ...p, AreaId: e.target.value }))} className="field">
                                            <option value="" style={{ background: '#1e2d3d' }}>— Sin área —</option>
                                            {areas.map(a => <option key={a.Id} value={a.Id} style={{ background: '#1e2d3d' }}>{a.Nombre}</option>)}
                                        </select>
                                    </FormField>
                                    <FormField label="Responsable *">
                                        <select value={form.ResponsableUserId} onChange={e => setForm(p => ({ ...p, ResponsableUserId: e.target.value }))} className="field">
                                            <option value="" style={{ background: '#1e2d3d' }}>— Seleccionar —</option>
                                            {usuarios.map(u => <option key={u.Id} value={u.Id} style={{ background: '#1e2d3d' }}>{u.Name}</option>)}
                                        </select>
                                    </FormField>
                                    <FormField label="Estado">
                                        <select value={form.Estado} onChange={e => setForm(p => ({ ...p, Estado: e.target.value }))} className="field">
                                            {ESTADOS.map(e => <option key={e} value={e} style={{ background: '#1e2d3d' }}>{e}</option>)}
                                        </select>
                                    </FormField>
                                    {editingId && (
                                        <FormField label="Fecha Cierre Real">
                                            <input type="date" value={form.FechaCierreReal} onChange={e => setForm(p => ({ ...p, FechaCierreReal: e.target.value }))} className="field" />
                                        </FormField>
                                    )}
                                    <div className={editingId ? 'sm:col-span-2' : ''}>
                                        <FormField label={`Avance: ${form.Avance}%`}>
                                            <input type="range" min={0} max={100} step={5}
                                                value={form.Avance} onChange={e => setForm(p => ({ ...p, Avance: parseInt(e.target.value) }))}
                                                className="w-full accent-primary" />
                                        </FormField>
                                    </div>
                                </div>
                            </section>

                            {/* Adjuntos (solo al crear) */}
                            {!editingId && (
                                <section>
                                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-3">Documentos Adjuntos</h3>
                                    <div className="border border-dashed border-white/15 rounded-xl p-4">
                                        <input
                                            type="file"
                                            multiple
                                            onChange={e => setAdjuntos(Array.from(e.target.files))}
                                            className="block text-xs text-textMuted file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-primary/20 file:text-primary"
                                        />
                                        {adjuntos.length > 0 && (
                                            <p className="text-xs text-primary mt-2">{adjuntos.length} archivo(s) seleccionado(s)</p>
                                        )}
                                    </div>
                                </section>
                            )}
                        </div>

                        <div className="sticky bottom-0 bg-[#0f1a24]/80 backdrop-blur-md p-4 border-t border-white/8 flex gap-3 justify-end">
                            <button onClick={() => setShowModal(false)}
                                className="px-5 py-2.5 rounded-xl text-sm text-textDim hover:text-white hover:bg-white/8 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleSave} disabled={saving}
                                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all disabled:opacity-50">
                                <Save className="w-4 h-4" />
                                {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Crear Registro'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const FormField = ({ label, children }) => (
    <div>
        <label className="text-xs text-textMuted mb-1 block">{label}</label>
        {children}
    </div>
);

export default BaseCapa;
