import { useState, useEffect } from 'react';
import axios from 'axios';
import ImageLightbox from './components/ImageLightbox';
import { Plus, X, Save, Search, Eye, Trash2, Pencil, Image, ChevronDown, FileImage, SlidersHorizontal } from 'lucide-react';

const API = '/api';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const Evidencias = ({ user }) => {
    const [evidencias, setEvidencias] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterTipo, setFilterTipo] = useState('');
    const [filterArea, setFilterArea] = useState('');
    const [filterResponsable, setFilterResponsable] = useState('');
    const [filterFechaDesde, setFilterFechaDesde] = useState('');
    const [filterFechaHasta, setFilterFechaHasta] = useState('');
    const [tiposDefecto, setTiposDefecto] = useState([]);
    const [areas, setAreas] = useState([]);
    const [usuarios, setUsuarios] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [lightbox, setLightbox] = useState(null); // { images, index }
    const [saving, setSaving] = useState(false);
    const [showFilters, setShowFilters] = useState(false);

    const [form, setForm] = useState({
        AreaId: '', TipoDefectoId: '', ResponsableUserId: '', AprobacionId: '',
        FechaRegistro: '', Titulo: '', Descripcion: ''
    });
    const [fotos, setFotos] = useState([]);
    const [fotoPreviews, setFotoPreviews] = useState([]);
    const [adjuntoUrls, setAdjuntoUrls] = useState({});

    const activeFilterCount = [filterTipo, filterArea, filterResponsable, filterFechaDesde, filterFechaHasta].filter(Boolean).length;

    const loadEvidencias = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (filterTipo) params.append('tipoDefectoId', filterTipo);
            if (filterArea) params.append('areaId', filterArea);
            if (filterResponsable) params.append('responsableUserId', filterResponsable);
            if (filterFechaDesde) params.append('fechaDesde', filterFechaDesde);
            if (filterFechaHasta) params.append('fechaHasta', filterFechaHasta);
            const res = await axios.get(`${API}/evidencias?${params}`, { headers: authHeaders() });
            setEvidencias(res.data);
        } catch (e) {
            console.error(e);
        } finally { setLoading(false); }
    };

    const loadCatalogs = async () => {
        try {
            const [tdRes, arRes, usRes] = await Promise.all([
                axios.get(`${API}/configuracion/tipos-defecto`, { headers: authHeaders() }),
                axios.get(`${API}/configuracion/areas`, { headers: authHeaders() }),
                axios.get(`${API}/users`, { headers: authHeaders() }),
            ]);
            setTiposDefecto(tdRes.data.filter(t => t.IsActive));
            setAreas(arRes.data.filter(a => a.IsActive));
            setUsuarios(usRes.data.filter(u => u.IsActive));
        } catch (e) { console.error(e); }
    };

    useEffect(() => { loadCatalogs(); }, []);
    useEffect(() => {
        loadEvidencias();
    }, [search, filterTipo, filterArea, filterResponsable, filterFechaDesde, filterFechaHasta]);

    const openCreate = () => {
        setEditingId(null);
        setForm({ AreaId: '', TipoDefectoId: '', ResponsableUserId: '', AprobacionId: '', FechaRegistro: '', Titulo: '', Descripcion: '' });
        setFotos([]);
        setFotoPreviews([]);
        setShowModal(true);
    };

    const openEdit = (row) => {
        setEditingId(row.Id);
        setForm({
            AreaId: row.AreaId || '',
            TipoDefectoId: row.TipoDefectoId || '',
            ResponsableUserId: row.ResponsableUserId || '',
            AprobacionId: row.AprobacionId || '',
            FechaRegistro: row.FechaRegistro ? row.FechaRegistro.split('T')[0] : '',
            Titulo: row.Titulo || '',
            Descripcion: row.Descripcion || ''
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
        if (!form.ResponsableUserId) return alert('Selecciona el responsable');
        if (!form.FechaRegistro) return alert('La fecha del registro es requerida');
        if (!form.Titulo) return alert('El título es requerido');
        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`${API}/evidencias/${editingId}`, form, { headers: authHeaders() });
            } else {
                const fd = new FormData();
                fd.append('AreaId', form.AreaId);
                fd.append('TipoDefectoId', form.TipoDefectoId);
                fd.append('ResponsableUserId', form.ResponsableUserId);
                fd.append('AprobacionId', form.AprobacionId);
                fd.append('FechaRegistro', form.FechaRegistro);
                fd.append('Titulo', form.Titulo);
                fd.append('Descripcion', form.Descripcion);
                fotos.forEach(f => fd.append('fotos', f));
                await axios.post(`${API}/evidencias`, fd, {
                    headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
                });
            }
            setShowModal(false);
            loadEvidencias();
        } catch (e) {
            alert(e.response?.data?.message || 'Error al guardar');
        } finally { setSaving(false); }
    };

    const handleDelete = async (row) => {
        if (!confirm(`¿Desactivar el registro "${row.Titulo}"?`)) return;
        try {
            await axios.delete(`${API}/evidencias/${row.Id}`, { headers: authHeaders() });
            loadEvidencias();
        } catch (e) { alert('Error al eliminar'); }
    };

    const openDetail = async (id) => {
        try {
            const res = await axios.get(`${API}/evidencias/${id}`, { headers: authHeaders() });
            setDetailData(res.data);
            setAdjuntoUrls({});
        } catch (e) { alert('Error al cargar detalle'); }
    };

    // Abre el visor en la foto elegida. Antes trae los enlaces que falten de
    // todas las fotos del registro, para poder pasar de una a otra.
    const loadAdjuntoUrl = async (adjId) => {
        const adjuntos = detailData?.adjuntos || [];
        const urls = { ...adjuntoUrls };
        const faltantes = adjuntos.filter(a => !urls[a.Id]);
        if (faltantes.length) {
            await Promise.all(faltantes.map(async a => {
                try {
                    const res = await axios.get(`${API}/evidencias/adjuntos/${a.Id}/url`, { headers: authHeaders() });
                    urls[a.Id] = res.data.url;
                } catch (e) { /* esa foto queda fuera del visor */ }
            }));
            setAdjuntoUrls(urls);
        }
        if (!urls[adjId]) { alert('Error al obtener imagen'); return; }
        const conUrl = adjuntos.filter(a => urls[a.Id]);
        setLightbox({
            images: conUrl.map(a => ({ url: urls[a.Id], name: a.FileName, mimeType: a.MimeType, downloadPath: `${API}/evidencias/adjuntos/${a.Id}/raw` })),
            index: conUrl.findIndex(a => a.Id === adjId),
        });
    };

    const selectStyle = { background: '#1e2d3d' };

    return (
        <div className="space-y-4">
            {/* Header con búsqueda y filtros */}
            {/* Mobile: search + filter toggle + new button */}
            <div className="flex sm:hidden items-center gap-2">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text" placeholder="Buscar..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim"
                    />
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
                <button onClick={openCreate}
                    className="p-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl flex-shrink-0">
                    <Plus className="w-5 h-5" />
                </button>
            </div>

            {/* Mobile collapsible filters */}
            {showFilters && (
                <div className="sm:hidden glass-card border border-white/10 rounded-2xl p-4 space-y-3">
                    <div className="relative">
                        <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                            style={selectStyle}>
                            <option value="" style={selectStyle}>Todos los tipos</option>
                            {tiposDefecto.map(t => (
                                <option key={t.Id} value={t.Id} style={selectStyle}>{t.Nombre}</option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="relative">
                        <select value={filterArea} onChange={e => setFilterArea(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                            style={selectStyle}>
                            <option value="" style={selectStyle}>Todas las áreas</option>
                            {areas.map(a => (
                                <option key={a.Id} value={a.Id} style={selectStyle}>{a.Nombre}</option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="relative">
                        <select value={filterResponsable} onChange={e => setFilterResponsable(e.target.value)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                            style={selectStyle}>
                            <option value="" style={selectStyle}>Todos los responsables</option>
                            {usuarios.map(u => (
                                <option key={u.Id} value={u.Id} style={selectStyle}>{u.Name}</option>
                            ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Desde</label>
                            <input type="date" value={filterFechaDesde} onChange={e => setFilterFechaDesde(e.target.value)}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white" />
                        </div>
                        <div>
                            <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Hasta</label>
                            <input type="date" value={filterFechaHasta} onChange={e => setFilterFechaHasta(e.target.value)}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white" />
                        </div>
                    </div>
                    {activeFilterCount > 0 && (
                        <button onClick={() => { setFilterTipo(''); setFilterArea(''); setFilterResponsable(''); setFilterFechaDesde(''); setFilterFechaHasta(''); }}
                            className="w-full px-3 py-2 text-xs text-textDim hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
                            Limpiar filtros
                        </button>
                    )}
                </div>
            )}

            {/* Desktop: full inline filters */}
            <div className="hidden sm:flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text" placeholder="Buscar registros..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim"
                    />
                </div>
                <div className="relative">
                    <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                        style={selectStyle}>
                        <option value="" style={selectStyle}>Todos los tipos</option>
                        {tiposDefecto.map(t => (
                            <option key={t.Id} value={t.Id} style={selectStyle}>{t.Nombre}</option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <div className="relative">
                    <select value={filterArea} onChange={e => setFilterArea(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                        style={selectStyle}>
                        <option value="" style={selectStyle}>Todas las áreas</option>
                        {areas.map(a => (
                            <option key={a.Id} value={a.Id} style={selectStyle}>{a.Nombre}</option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <div className="relative">
                    <select value={filterResponsable} onChange={e => setFilterResponsable(e.target.value)}
                        className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none pr-8"
                        style={selectStyle}>
                        <option value="" style={selectStyle}>Todos los responsables</option>
                        {usuarios.map(u => (
                            <option key={u.Id} value={u.Id} style={selectStyle}>{u.Name}</option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <input type="date" value={filterFechaDesde} onChange={e => setFilterFechaDesde(e.target.value)}
                    title="Desde"
                    className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white" />
                <input type="date" value={filterFechaHasta} onChange={e => setFilterFechaHasta(e.target.value)}
                    title="Hasta"
                    className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white" />
                <button onClick={openCreate}
                    className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all">
                    <Plus className="w-4 h-4" /> Nuevo Registro
                </button>
            </div>

            {/* Table + Cards */}
            <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
                {/* Mobile gallery view */}
                <div className="sm:hidden p-3">
                    {loading ? (
                        <div className="grid grid-cols-2 gap-3">
                            {Array.from({ length: 4 }).map((_, i) => (
                                <div key={i} className="bg-white/5 rounded-xl overflow-hidden">
                                    <div className="aspect-[4/3] bg-white/5 animate-pulse" />
                                    <div className="p-2 space-y-1.5">
                                        <div className="h-3 bg-white/5 rounded animate-pulse w-3/4" />
                                        <div className="h-2.5 bg-white/5 rounded animate-pulse w-1/2" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : evidencias.length === 0 ? (
                        <div className="px-5 py-12 text-center text-textMuted text-sm">No hay registros de evidencia.</div>
                    ) : (
                        <div className="grid grid-cols-2 gap-3">
                            {evidencias.map(r => (
                                <div key={r.Id} onClick={() => openDetail(r.Id)}
                                    className="group bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden cursor-pointer hover:border-primary/20 transition-all">
                                    <div className="relative aspect-[4/3] bg-white/5 overflow-hidden flex items-center justify-center">
                                        <div className="flex flex-col items-center text-textDim/40">
                                            <FileImage className="w-8 h-8 mb-0.5" />
                                            <span className="text-[10px]">{r.NumFotos} foto{r.NumFotos !== 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                            <Eye className="w-6 h-6 text-white/80" />
                                        </div>
                                    </div>
                                    <div className="p-2">
                                        <p className="text-xs font-semibold text-white truncate">{r.Titulo}</p>
                                        <p className="text-[10px] text-textDim mt-0.5 truncate">{r.AreaNombre || '—'}</p>
                                        <div className="flex items-center justify-between mt-1">
                                            <p className="text-[10px] text-textDim">
                                                {r.FechaRegistro ? new Date(r.FechaRegistro).toLocaleDateString() : '—'}
                                            </p>
                                            <div className="flex items-center gap-0.5" onClick={e => e.stopPropagation()}>
                                                <button onClick={() => openEdit(r)}
                                                    className="p-1 text-textDim hover:text-primary hover:bg-primary/10 rounded transition-colors">
                                                    <Pencil className="w-3 h-3" />
                                                </button>
                                                {user?.roleId === 1 && (
                                                    <button onClick={() => handleDelete(r)}
                                                        className="p-1 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded transition-colors">
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Desktop table view */}
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-white/5">
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Título</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Área</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Tipo Defecto</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Responsable</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fecha</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fotos</th>
                                <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.03]">
                            {loading ? (
                                <tr>
                                    <td colSpan="7" className="px-5 py-12 text-center">
                                        <div className="flex items-center justify-center gap-3">
                                            <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                            <span className="text-textMuted text-sm">Cargando...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : evidencias.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-5 py-12 text-center text-textMuted text-sm">
                                        No hay registros de evidencia.
                                    </td>
                                </tr>
                            ) : evidencias.map(r => (
                                <tr key={r.Id} className="hover:bg-white/[0.03] transition-colors">
                                    <td className="px-5 py-3 text-sm text-white font-medium">{r.Titulo}</td>
                                    <td className="px-5 py-3 text-sm text-textMuted">{r.AreaNombre || '—'}</td>
                                    <td className="px-5 py-3 text-sm text-textMuted">{r.TipoDefectoNombre || '—'}</td>
                                    <td className="px-5 py-3 text-sm text-textMuted">{r.ResponsableNombre}</td>
                                    <td className="px-5 py-3 text-sm text-textDim">
                                        {r.FechaRegistro ? new Date(r.FechaRegistro).toLocaleDateString() : '—'}
                                    </td>
                                    <td className="px-5 py-3">
                                        <span className="flex items-center gap-1 text-sm text-textDim">
                                            <Image className="w-3.5 h-3.5" /> {r.NumFotos}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button onClick={() => openDetail(r.Id)}
                                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Ver detalle">
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => openEdit(r)}
                                                className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Editar">
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            {user?.roleId === 1 && (
                                                <button onClick={() => handleDelete(r)}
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
                            <h3 className="font-bold text-white text-lg">
                                {editingId ? 'Editar Registro' : 'Nuevo Registro de Evidencia'}
                            </h3>
                            <button onClick={() => setShowModal(false)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 space-y-4">
                            {/* Título */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Título <span className="text-red-400">*</span></label>
                                <input type="text" value={form.Titulo} onChange={e => setForm(p => ({ ...p, Titulo: e.target.value }))}
                                    placeholder="Título del registro..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim" />
                            </div>
                            {/* Área */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Área</label>
                                <select value={form.AreaId} onChange={e => setForm(p => ({ ...p, AreaId: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                    style={selectStyle}>
                                    <option value="" style={selectStyle}>— Seleccionar —</option>
                                    {areas.map(a => (
                                        <option key={a.Id} value={a.Id} style={selectStyle}>{a.Nombre}</option>
                                    ))}
                                </select>
                            </div>
                            {/* Tipo de Defecto */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Tipo de Defecto</label>
                                <select value={form.TipoDefectoId} onChange={e => setForm(p => ({ ...p, TipoDefectoId: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                    style={selectStyle}>
                                    <option value="" style={selectStyle}>— Seleccionar —</option>
                                    {tiposDefecto.map(t => (
                                        <option key={t.Id} value={t.Id} style={selectStyle}>{t.Nombre}</option>
                                    ))}
                                </select>
                            </div>
                            {/* Responsable */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Responsable <span className="text-red-400">*</span></label>
                                <select value={form.ResponsableUserId} onChange={e => setForm(p => ({ ...p, ResponsableUserId: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                    style={selectStyle}>
                                    <option value="" style={selectStyle}>— Seleccionar usuario —</option>
                                    {usuarios.map(u => (
                                        <option key={u.Id} value={u.Id} style={selectStyle}>{u.Name} ({u.RoleName})</option>
                                    ))}
                                </select>
                            </div>
                            {/* Fecha */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Fecha del Registro <span className="text-red-400">*</span></label>
                                <input type="date" value={form.FechaRegistro}
                                    onChange={e => setForm(p => ({ ...p, FechaRegistro: e.target.value }))}
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm" />
                            </div>
                            {/* Aprobación relacionada (opcional) */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">ID de Aprobación relacionada (opcional)</label>
                                <input type="number" value={form.AprobacionId} onChange={e => setForm(p => ({ ...p, AprobacionId: e.target.value }))}
                                    placeholder="Número de aprobación..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim" />
                            </div>
                            {/* Descripción */}
                            <div>
                                <label className="block text-sm font-semibold text-textMuted mb-1.5">Descripción</label>
                                <textarea value={form.Descripcion}
                                    onChange={e => setForm(p => ({ ...p, Descripcion: e.target.value }))}
                                    rows={3} placeholder="Descripción opcional..."
                                    className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim resize-none" />
                            </div>
                            {/* Fotos (solo al crear) */}
                            {!editingId && (
                                <div>
                                    <label className="block text-sm font-semibold text-textMuted mb-1.5">Fotografías y videos</label>
                                    <input type="file" multiple accept="image/*,video/*" onChange={handleFileChange}
                                        className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-white text-sm file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-sm file:bg-primary/20 file:text-primary" />
                                    {fotoPreviews.length > 0 && (
                                        <div className="flex gap-2 mt-3 flex-wrap">
                                            {fotoPreviews.map((src, i) => (
                                                fotos[i]?.type?.startsWith('video/') ? (
                                                    <video key={i} src={src} muted preload="metadata"
                                                        className="w-16 h-16 object-cover rounded-lg border border-white/10" />
                                                ) : (
                                                    <img key={i} src={src} alt={`Preview ${i}`}
                                                        className="w-16 h-16 object-cover rounded-lg border border-white/10" />
                                                )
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
                    <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <FileImage className="w-5 h-5 text-primary" />
                                <span className="truncate">Registro #{detailData.registro.Id} — {detailData.registro.Titulo}</span>
                            </h3>
                            <button onClick={() => setDetailData(null)} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors flex-shrink-0">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Área</span>
                                    <p className="text-sm text-white mt-1">{detailData.registro.AreaNombre || '—'}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Tipo de Defecto</span>
                                    <p className="text-sm text-white mt-1">{detailData.registro.TipoDefectoNombre || '—'}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Responsable</span>
                                    <p className="text-sm text-white mt-1">{detailData.registro.ResponsableNombre}</p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Fecha del Registro</span>
                                    <p className="text-sm text-white mt-1">
                                        {detailData.registro.FechaRegistro
                                            ? new Date(detailData.registro.FechaRegistro).toLocaleDateString()
                                            : '—'}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Registrado Por</span>
                                    <p className="text-sm text-white mt-1">{detailData.registro.CreatedByNombre}</p>
                                </div>
                                {detailData.registro.AprobacionId && (
                                    <div>
                                        <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Aprobación Relacionada</span>
                                        <p className="text-sm text-white mt-1">#{detailData.registro.AprobacionId}</p>
                                    </div>
                                )}
                            </div>

                            {detailData.registro.Descripcion && (
                                <div className="mb-6">
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Descripción</span>
                                    <p className="text-sm text-textMuted mt-1 whitespace-pre-wrap">{detailData.registro.Descripcion}</p>
                                </div>
                            )}

                            {/* Galería de fotos con lightbox */}
                            {detailData.adjuntos.length > 0 && (
                                <div>
                                    <span className="text-[11px] text-textDim uppercase tracking-widest font-bold mb-3 block">
                                        Fotografías y videos ({detailData.adjuntos.length})
                                    </span>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        {detailData.adjuntos.map(adj => (
                                            <button key={adj.Id} onClick={() => loadAdjuntoUrl(adj.Id)}
                                                className="group relative aspect-square bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:border-primary/30 transition-colors">
                                                {adjuntoUrls[adj.Id] ? (
                                                    adj.MimeType?.startsWith('video/') ? (
                                                        <video src={adjuntoUrls[adj.Id]} muted preload="metadata"
                                                            className="w-full h-full object-cover" />
                                                    ) : (
                                                        <img src={adjuntoUrls[adj.Id]} alt={adj.FileName}
                                                            className="w-full h-full object-cover" />
                                                    )
                                                ) : (
                                                    <div className="flex flex-col items-center justify-center h-full p-3">
                                                        <Image className="w-8 h-8 text-textDim group-hover:text-primary transition-colors mb-2" />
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
            {lightbox && (
                <ImageLightbox images={lightbox.images} index={lightbox.index} onClose={() => setLightbox(null)} />
            )}
        </div>
    );
};

export default Evidencias;
