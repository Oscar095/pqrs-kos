import { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, X, Save, Search, Eye, Trash2, Pencil, Image, ChevronDown, ShieldCheck } from 'lucide-react';

const API = '/api';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const Aprobaciones = () => {
    const [aprobaciones, setAprobaciones] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterTipo, setFilterTipo] = useState('');
    const [tiposDefecto, setTiposDefecto] = useState([]);
    const [aprobadores, setAprobadores] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [saving, setSaving] = useState(false);

    const [form, setForm] = useState({
        TipoDefectoId: '', AprobadorId: '', FechaAprobacion: '', Observaciones: ''
    });
    const [fotos, setFotos] = useState([]);
    const [fotoPreviews, setFotoPreviews] = useState([]);
    const [adjuntoUrls, setAdjuntoUrls] = useState({});
    const [lightboxUrl, setLightboxUrl] = useState(null);

    const loadAprobaciones = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (filterTipo) params.append('tipoDefectoId', filterTipo);
            const res = await axios.get(`${API}/aprobaciones?${params}`, { headers: authHeaders() });
            setAprobaciones(res.data);
        } catch (e) {
            console.error(e);
        } finally { setLoading(false); }
    };

    const loadCatalogs = async () => {
        try {
            const [tdRes, apRes] = await Promise.all([
                axios.get(`${API}/configuracion/tipos-defecto`, { headers: authHeaders() }),
                axios.get(`${API}/configuracion/aprobadores`, { headers: authHeaders() }),
            ]);
            setTiposDefecto(tdRes.data.filter(t => t.IsActive));
            setAprobadores(apRes.data.filter(a => a.IsActive));
        } catch (e) { console.error(e); }
    };

    useEffect(() => { loadCatalogs(); }, []);
    useEffect(() => { loadAprobaciones(); }, [search, filterTipo]);

    const openCreate = () => {
        setEditingId(null);
        setForm({ TipoDefectoId: '', AprobadorId: '', FechaAprobacion: '', Observaciones: '' });
        setFotos([]);
        setFotoPreviews([]);
        setShowModal(true);
    };

    const openEdit = (row) => {
        setEditingId(row.Id);
        setForm({
            TipoDefectoId: row.TipoDefectoId || '',
            AprobadorId: row.AprobadorId || '',
            FechaAprobacion: row.FechaAprobacion ? row.FechaAprobacion.split('T')[0] : '',
            Observaciones: row.Observaciones || ''
        });
        setFotos([]);
        setFotoPreviews([]);
        setShowModal(true);
    };

    const handleFileChange = (e) => {
        const files = Array.from(e.target.files);
        setFotos(files);
        setFotoPreviews(files.map(f => URL.createObjectURL(f)));
    };

    const handleSave = async () => {
        if (!form.AprobadorId) return alert('Selecciona quién aprobó');
        if (!form.FechaAprobacion) return alert('La fecha de aprobación es requerida');
        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`${API}/aprobaciones/${editingId}`, form, { headers: authHeaders() });
            } else {
                const fd = new FormData();
                fd.append('TipoDefectoId', form.TipoDefectoId);
                fd.append('AprobadorId', form.AprobadorId);
                fd.append('FechaAprobacion', form.FechaAprobacion);
                fd.append('Observaciones', form.Observaciones);
                fotos.forEach(f => fd.append('fotos', f));
                await axios.post(`${API}/aprobaciones`, fd, {
                    headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
                });
            }
            setShowModal(false);
            loadAprobaciones();
        } catch (e) {
            alert(e.response?.data?.detail || e.response?.data?.message || 'Error al guardar');
        } finally { setSaving(false); }
    };

    const handleDelete = async (row) => {
        if (!confirm(`¿Desactivar la aprobación #${row.Id}?`)) return;
        try {
            await axios.delete(`${API}/aprobaciones/${row.Id}`, { headers: authHeaders() });
            loadAprobaciones();
        } catch (e) { alert('Error al eliminar'); }
    };

    const openDetail = async (id) => {
        try {
            const res = await axios.get(`${API}/aprobaciones/${id}`, { headers: authHeaders() });
            setDetailData(res.data);
            setAdjuntoUrls({});
            res.data.adjuntos.forEach(async (adj) => {
                try {
                    const urlRes = await axios.get(`${API}/aprobaciones/adjuntos/${adj.Id}/url`, { headers: authHeaders() });
                    setAdjuntoUrls(prev => ({ ...prev, [adj.Id]: urlRes.data.url }));
                } catch (e) { /* silenciar errores individuales */ }
            });
        } catch (e) { alert('Error al cargar detalle'); }
    };

    const loadAdjuntoUrl = async (adjId) => {
        if (adjuntoUrls[adjId]) { setLightboxUrl(adjuntoUrls[adjId]); return; }
        try {
            const res = await axios.get(`${API}/aprobaciones/adjuntos/${adjId}/url`, { headers: authHeaders() });
            setAdjuntoUrls(prev => ({ ...prev, [adjId]: res.data.url }));
            setLightboxUrl(res.data.url);
        } catch (e) { alert('Error al obtener imagen'); }
    };

    return (
        <div className="space-y-4">
            {/* Header con búsqueda y filtros */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text" placeholder="Buscar aprobaciones..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim"
                    />
                </div>
                <div className="relative">
                    <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                        style={{ background: '#1e2d3d' }}>
                        <option value="" style={{ background: '#1e2d3d' }}>Todos los tipos</option>
                        {tiposDefecto.map(t => (
                            <option key={t.Id} value={t.Id} style={{ background: '#1e2d3d' }}>{t.Nombre}</option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <button onClick={openCreate}
                    className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all">
                    <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Nueva Aprobación</span><span className="sm:hidden">Nuevo</span>
                </button>
            </div>

            {/* Table + Cards */}
            <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
                {/* Mobile card view */}
                <div className="sm:hidden divide-y divide-white/[0.04]">
                    {loading ? (
                        <div className="px-5 py-12 text-center">
                            <div className="flex items-center justify-center gap-3">
                                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                <span className="text-textMuted text-sm">Cargando...</span>
                            </div>
                        </div>
                    ) : aprobaciones.length === 0 ? (
                        <div className="px-5 py-12 text-center text-textMuted text-sm">No hay aprobaciones registradas.</div>
                    ) : aprobaciones.map(a => (
                        <div key={a.Id} onClick={() => openDetail(a.Id)}
                            className="px-4 py-3.5 cursor-pointer hover:bg-white/[0.03] active:bg-white/[0.05] transition-colors">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-white truncate">{a.TipoDefectoNombre || 'Sin tipo'}</p>
                                    <p className="text-xs text-textDim mt-0.5">
                                        {a.AprobadoPorNombre} · {a.FechaAprobacion ? new Date(a.FechaAprobacion).toLocaleDateString() : '—'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                    <span className="flex items-center gap-1 text-xs text-textDim">
                                        <Image className="w-3.5 h-3.5" /> {a.NumFotos}
                                    </span>
                                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                        <button onClick={() => openEdit(a)}
                                            className="p-2.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                            <Pencil className="w-5 h-5" />
                                        </button>
                                        <button onClick={() => handleDelete(a)}
                                            className="p-2.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors">
                                            <Trash2 className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Desktop table view */}
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-white/5">
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Tipo Defecto</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Aprobado Por</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fecha</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Creado Por</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fotos</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.03]">
                            {loading ? (
                                <tr>
                                    <td colSpan="6" className="px-5 py-12 text-center">
                                        <div className="flex items-center justify-center gap-3">
                                            <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                            <span className="text-textMuted text-sm">Cargando...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : aprobaciones.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="px-5 py-12 text-center text-textMuted text-sm">
                                        No hay aprobaciones registradas.
                                    </td>
                                </tr>
                            ) : aprobaciones.map(a => (
                                <tr key={a.Id} className="hover:bg-white/[0.03] transition-colors">
                                    <td className="px-5 py-3 text-sm text-textMuted">{a.TipoDefectoNombre || '—'}</td>
                                    <td className="px-5 py-3 text-sm text-textMuted font-medium">{a.AprobadoPorNombre}</td>
                                    <td className="px-5 py-3 text-sm text-textDim">
                                        {a.FechaAprobacion ? new Date(a.FechaAprobacion).toLocaleDateString() : '—'}
                                    </td>
                                    <td className="px-5 py-3 text-sm text-textDim">{a.CreatedByNombre}</td>
                                    <td className="px-5 py-3">
                                        <span className="flex items-center gap-1 text-sm text-textDim">
                                            <Image className="w-3.5 h-3.5" /> {a.NumFotos}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button onClick={() => openDetail(a.Id)}
                                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Ver detalle">
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => openEdit(a)}
                                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Editar">
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => handleDelete(a)}
                                                className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors" title="Eliminar">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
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
                    <div className="glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="font-bold text-white text-lg">
                                {editingId ? 'Editar Aprobación' : 'Nueva Aprobación'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 space-y-4">
                            {/* Tipo de Defecto */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Tipo de Defecto</label>
                                <select value={form.TipoDefectoId} onChange={e => setForm(p => ({ ...p, TipoDefectoId: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                    style={{ background: '#1e2d3d' }}>
                                    <option value="" style={{ background: '#1e2d3d' }}>— Seleccionar —</option>
                                    {tiposDefecto.map(t => (
                                        <option key={t.Id} value={t.Id} style={{ background: '#1e2d3d' }}>{t.Nombre}</option>
                                    ))}
                                </select>
                            </div>
                            {/* Aprobado Por */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Aprobado Por <span className="text-red-400">*</span></label>
                                <select value={form.AprobadorId} onChange={e => setForm(p => ({ ...p, AprobadorId: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                    style={{ background: '#1e2d3d' }}>
                                    <option value="" style={{ background: '#1e2d3d' }}>— Seleccionar aprobador —</option>
                                    {aprobadores.map(a => (
                                        <option key={a.Id} value={a.Id} style={{ background: '#1e2d3d' }}>{a.Nombre}{a.Cargo ? ` (${a.Cargo})` : ''}</option>
                                    ))}
                                </select>
                            </div>
                            {/* Fecha */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Fecha de Aprobación <span className="text-red-400">*</span></label>
                                <input type="date" value={form.FechaAprobacion}
                                    onChange={e => setForm(p => ({ ...p, FechaAprobacion: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" />
                            </div>
                            {/* Observaciones */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Observaciones</label>
                                <textarea value={form.Observaciones}
                                    onChange={e => setForm(p => ({ ...p, Observaciones: e.target.value }))}
                                    rows={3} placeholder="Observaciones opcionales..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim resize-none" />
                            </div>
                            {/* Fotos (solo al crear) */}
                            {!editingId && (
                                <div>
                                    <label className="block text-sm font-semibold text-textMuted mb-1.5">Fotografías</label>
                                    <input type="file" multiple accept="image/*" onChange={handleFileChange}
                                        className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-white text-sm file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-sm file:bg-primary/20 file:text-primary" />
                                    {fotoPreviews.length > 0 && (
                                        <div className="flex gap-2 mt-3 flex-wrap">
                                            {fotoPreviews.map((src, i) => (
                                                <img key={i} src={src} alt={`Preview ${i}`}
                                                    className="w-16 h-16 object-cover rounded-lg border border-white/10" />
                                            ))}
                                        </div>
                                    )}
                                </div>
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
                    <div className="glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <ShieldCheck className="w-5 h-5 text-primary" />
                                Aprobación #{detailData.aprobacion.Id}
                            </h3>
                            <button onClick={() => setDetailData(null)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Tipo de Defecto</span>
                                    <p className="text-sm text-white mt-1">{detailData.aprobacion.TipoDefectoNombre || '—'}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Aprobado Por</span>
                                    <p className="text-sm text-white mt-1">{detailData.aprobacion.AprobadoPorNombre}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Fecha de Aprobación</span>
                                    <p className="text-sm text-white mt-1">
                                        {detailData.aprobacion.FechaAprobacion
                                            ? new Date(detailData.aprobacion.FechaAprobacion).toLocaleDateString()
                                            : '—'}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Registrado Por</span>
                                    <p className="text-sm text-white mt-1">{detailData.aprobacion.CreatedByNombre}</p>
                                </div>
                            </div>

                            {detailData.aprobacion.Observaciones && (
                                <div className="mb-6">
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Observaciones</span>
                                    <p className="text-sm text-textMuted mt-1 whitespace-pre-wrap">{detailData.aprobacion.Observaciones}</p>
                                </div>
                            )}

                            {/* Galería de fotos con lightbox */}
                            {detailData.adjuntos.length > 0 && (
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold mb-3 block">
                                        Fotografías ({detailData.adjuntos.length})
                                    </span>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        {detailData.adjuntos.map(adj => (
                                            <button key={adj.Id} onClick={() => loadAdjuntoUrl(adj.Id)}
                                                className="group relative aspect-square bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:border-primary/30 transition-colors">
                                                {adjuntoUrls[adj.Id] ? (
                                                    <img src={adjuntoUrls[adj.Id]} alt={adj.FileName}
                                                        className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="flex flex-col items-center justify-center h-full p-3">
                                                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin mb-2"></div>
                                                        <span className="text-[11px] text-textDim text-center truncate w-full">{adj.FileName}</span>
                                                    </div>
                                                )}
                                                <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <Eye className="w-6 h-6 text-primary" />
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="px-6 py-4 border-t border-white/5 flex-shrink-0">
                            <button onClick={() => setDetailData(null)}
                                className="w-full px-4 py-2.5 bg-white/5 hover:bg-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Lightbox fullscreen */}
            {lightboxUrl && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4"
                    onClick={() => setLightboxUrl(null)}>
                    <button className="absolute top-4 right-4 p-2 text-white/60 hover:text-white bg-white/10 rounded-xl transition-colors"
                        onClick={() => setLightboxUrl(null)}>
                        <X className="w-6 h-6" />
                    </button>
                    <img src={lightboxUrl} alt="Aprobación" className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                        onClick={e => e.stopPropagation()} />
                </div>
            )}
        </div>
    );
};

export default Aprobaciones;
