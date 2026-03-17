import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { X, Send, Building2, Factory, Paperclip, FileText, Trash2, Search, Loader2 } from 'lucide-react';

const API = '/api';

const PqrsForm = ({ onClose, onSuccess, tipoDefault = 'Externa' }) => {
    const [tipo, setTipo] = useState(tipoDefault);
    const [prioridad, setPrioridad] = useState('Media');
    const [titulo, setTitulo] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [tipoSolicitudId, setTipoSolicitudId] = useState('');
    const [tiposSolicitud, setTiposSolicitud] = useState([]);

    // Externa fields
    const [razonesSociales, setRazonesSociales] = useState([]);
    const [clienteNombre, setClienteNombre] = useState('');
    const [clienteDocumento, setClienteDocumento] = useState('');
    const [ordenCompra, setOrdenCompra] = useState('');
<<<<<<< HEAD
    const [numeroFactura, setNumeroFactura] = useState('');

    // Facturas SIESA
    const [razonesSociales, setRazonesSociales] = useState([]);
    const [razonesLoading, setRazonesLoading] = useState(false);
    const [razonBusqueda, setRazonBusqueda] = useState('');
    const [facturas, setFacturas] = useState([]);
    const [facturasLoading, setFacturasLoading] = useState(false);
    const [facturaSeleccionada, setFacturaSeleccionada] = useState(null);
    const [showRazonesDropdown, setShowRazonesDropdown] = useState(false);
    const razonesRef = useRef(null);
=======
    const [facturas, setFacturas] = useState([]);
    const [numeroFactura, setNumeroFactura] = useState('');
    const [loadingRazones, setLoadingRazones] = useState(false);
    const [loadingFacturas, setLoadingFacturas] = useState(false);

    // Interna fields
>>>>>>> 3034972a282a00038c2c1a663c14a8ff7680246e
    const [loteProduccion, setLoteProduccion] = useState('');
    const [areaDetecta, setAreaDetecta] = useState('');

    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const fileInputRef = useRef(null);

    const authHeaders = { Authorization: `Bearer ${localStorage.getItem('token')}` };

    // Load tipos de solicitud
    useEffect(() => {
        axios.get(`${API}/configuracion/tipos`, { headers: authHeaders })
            .then(res => setTiposSolicitud(res.data.filter(t => t.IsActive)))
            .catch(() => {});
    }, []);

<<<<<<< HEAD
    // Cargar razones sociales cuando el tipo es Externa
    useEffect(() => {
        if (tipo !== 'Externa') return;
        setRazonesLoading(true);
        axios.get(`${API}/facturas/razones-sociales`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }).then(res => setRazonesSociales(res.data || []))
          .catch(() => setRazonesSociales([]))
          .finally(() => setRazonesLoading(false));
    }, [tipo]);

    // Cerrar dropdown al hacer clic fuera
    useEffect(() => {
        const handler = (e) => {
            if (razonesRef.current && !razonesRef.current.contains(e.target)) {
                setShowRazonesDropdown(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // Cargar facturas cuando se selecciona una razón social
    const cargarFacturas = async (razon) => {
        setClienteNombre(razon);
        setRazonBusqueda(razon);
        setShowRazonesDropdown(false);
        setFacturasLoading(true);
        setFacturas([]);
        setFacturaSeleccionada(null);
        setNumeroFactura('');
        setClienteDocumento('');
        setOrdenCompra('');
        try {
            const res = await axios.get(`${API}/facturas`, {
                params: { razon_social: razon },
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            setFacturas(res.data?.Datos || []);
        } catch {
            setFacturas([]);
        } finally {
            setFacturasLoading(false);
        }
    };

    const seleccionarFactura = (factura) => {
        setFacturaSeleccionada(factura);
        setNumeroFactura(factura['No Documento'] || '');
        setClienteDocumento(factura['Documento'] || '');
    };

    const razonesFilteredList = razonesSociales.filter(r =>
        r.toLowerCase().includes(razonBusqueda.toLowerCase())
    );

=======
    // Load razones sociales when tipo is Externa
    useEffect(() => {
        if (tipo === 'Externa') {
            setLoadingRazones(true);
            axios.get(`${API}/siesa/razones-sociales`, { headers: authHeaders })
                .then(res => {
                    const data = res.data;
                    // Handle array of strings or array of objects
                    if (Array.isArray(data)) {
                        setRazonesSociales(data);
                    } else {
                        setRazonesSociales([]);
                    }
                })
                .catch(() => setRazonesSociales([]))
                .finally(() => setLoadingRazones(false));
        }
    }, [tipo]);

    // Load facturas when razon social changes
    useEffect(() => {
        if (tipo === 'Externa' && clienteNombre) {
            setLoadingFacturas(true);
            setNumeroFactura('');
            setFacturas([]);
            axios.get(`${API}/siesa/facturas`, {
                headers: authHeaders,
                params: { razon_social: clienteNombre }
            })
                .then(res => {
                    const data = res.data;
                    if (Array.isArray(data)) {
                        setFacturas(data);
                    } else {
                        setFacturas([]);
                    }
                })
                .catch(() => setFacturas([]))
                .finally(() => setLoadingFacturas(false));
        } else {
            setFacturas([]);
            setNumeroFactura('');
        }
    }, [clienteNombre]);

    // Helper to extract display value from razon social item (string or object)
    const getRazonLabel = (item) => {
        if (typeof item === 'string') return item;
        return item.razon_social || item.nombre || item.RazonSocial || item.Nombre || JSON.stringify(item);
    };

    // Helper to extract display value from factura item
    const getFacturaLabel = (item) => {
        if (typeof item === 'string') return item;
        return item.numero_factura || item.NumeroFactura || item.factura || item.Factura || JSON.stringify(item);
    };

>>>>>>> 3034972a282a00038c2c1a663c14a8ff7680246e
    const handleFilesChange = (e) => {
        const selected = Array.from(e.target.files);
        setFiles(prev => {
            const existing = prev.map(f => f.name);
            const newFiles = selected.filter(f => !existing.includes(f.name));
            return [...prev, ...newFiles];
        });
        e.target.value = '';
    };

    const removeFile = (index) => {
        setFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        const formData = new FormData();
        formData.append('Tipo', tipo);
        formData.append('Prioridad', prioridad);
        formData.append('Titulo', titulo);
        formData.append('Descripcion', descripcion);
        formData.append('TipoSolicitudId', tipoSolicitudId);
        if (tipo === 'Externa') {
            formData.append('Cliente_Nombre', clienteNombre);
            formData.append('Cliente_Documento', clienteDocumento);
            formData.append('OrdenCompra', ordenCompra);
            formData.append('NumeroFactura', numeroFactura);
        } else {
            formData.append('LoteProduccion', loteProduccion);
            formData.append('AreaDetecta', areaDetecta);
        }
        files.forEach(f => formData.append('attachments', f));

        try {
            await axios.post(`${API}/pqrs`, formData, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.message || 'Error al crear el ticket');
            setLoading(false);
        }
    };

    const inputCls = "w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all";
    const selectCls = `${inputCls} appearance-none`;

    const prioridadMap = {
        Baja:  { active: 'border-primary/50 bg-primary/10 text-primary', dot: 'bg-primary' },
        Media: { active: 'border-slaWarning/50 bg-slaWarning/10 text-slaWarning', dot: 'bg-slaWarning' },
        Alta:  { active: 'border-slaDanger/50 bg-slaDanger/10 text-slaDanger', dot: 'bg-slaDanger' },
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
            <div className="glass-card border border-white/10 rounded-[20px] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">

                {/* Header */}
                <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-secondary/20 to-secondary/5 border border-secondary/20 flex items-center justify-center">
                            {tipo === 'Interna' ? <Factory className="w-5 h-5 text-secondary" /> : <Building2 className="w-5 h-5 text-secondary" />}
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">Nuevo Ticket PQRS</h2>
                            <p className="text-[11px] text-textDim">Completa la informacion del registro</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-textDim hover:bg-slaDanger/10 hover:text-red-400 rounded-xl transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form */}
                <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    {error && (
                        <div className="p-3 bg-slaDanger/10 text-red-400 rounded-xl text-sm border border-slaDanger/20">
                            {error}
                        </div>
                    )}

                    <form id="pqrs-form" onSubmit={handleSubmit} className="space-y-5">

                        {/* Tipo */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">Tipo de Registro</label>
                            <div className="grid grid-cols-2 gap-3">
                                {['Externa', 'Interna'].map(t => (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => setTipo(t)}
                                        className={`p-3.5 rounded-xl border-2 text-sm font-semibold transition-all flex items-center gap-2 justify-center ${
                                            tipo === t
                                                ? 'border-primary/50 bg-primary/10 text-white'
                                                : 'border-white/10 bg-white/5 text-textMuted hover:border-white/20 hover:text-white'
                                        }`}
                                    >
                                        {t === 'Externa' ? <Building2 className="w-4 h-4" /> : <Factory className="w-4 h-4" />}
                                        {t === 'Externa' ? 'Externa (Cliente)' : 'Interna (Calidad)'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Prioridad */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">Nivel de Prioridad <span className="text-red-400">*</span></label>
                            <div className="grid grid-cols-3 gap-3">
                                {['Baja', 'Media', 'Alta'].map(p => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setPrioridad(p)}
                                        className={`p-3 rounded-xl border-2 text-sm font-semibold transition-all flex items-center gap-2 justify-center ${
                                            prioridad === p
                                                ? prioridadMap[p].active
                                                : 'border-white/10 bg-white/5 text-textMuted hover:border-white/20 hover:text-white'
                                        }`}
                                    >
                                        <div className={`w-2 h-2 rounded-full ${prioridad === p ? prioridadMap[p].dot : 'bg-textDim'}`}></div>
                                        {p}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Tipo de Solicitud */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">
                                Tipo de Solicitud <span className="text-red-400">*</span>
                            </label>
                            <select
                                required
                                value={tipoSolicitudId}
                                onChange={e => setTipoSolicitudId(e.target.value)}
                                className={`${inputCls} ${!tipoSolicitudId ? 'text-textDim' : ''}`}
                                style={{ background: '#0f1923' }}
                            >
                                <option value="" disabled style={{ background: '#0f1923' }}>— Seleccionar tipo de solicitud —</option>
                                {tiposSolicitud.map(t => (
                                    <option key={t.Id} value={t.Id} style={{ background: '#0f1923' }}>{t.Nombre}</option>
                                ))}
                            </select>
                        </div>

                        {/* Titulo */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">Titulo del Reporte <span className="text-red-400">*</span></label>
                            <input
                                type="text" required
                                value={titulo} onChange={(e) => setTitulo(e.target.value)}
                                placeholder="Ej. Vasos defectuosos en el ultimo lote"
                                className={inputCls}
                            />
                        </div>

                        {/* Descripcion */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">Descripcion Detallada <span className="text-red-400">*</span></label>
                            <textarea
                                required rows="3"
                                value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
                                placeholder="Describe que ocurrio, donde y por que se realiza este registro..."
                                className={`${inputCls} resize-none`}
                            />
                        </div>

                        <div className="border-t border-white/5 pt-5">
                            {tipo === 'Externa' ? (
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
                                        <Building2 className="w-3.5 h-3.5 text-primary" /> Informacion del Cliente
                                    </h3>

<<<<<<< HEAD
                                    {/* Paso 1: Buscar Razón Social */}
                                    <div ref={razonesRef} className="relative">
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">
                                            Razon Social <span className="text-red-400">*</span>
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                required
                                                value={razonBusqueda}
                                                onChange={(e) => {
                                                    setRazonBusqueda(e.target.value);
                                                    setShowRazonesDropdown(true);
                                                    if (!e.target.value) {
                                                        setClienteNombre('');
                                                        setFacturas([]);
                                                        setFacturaSeleccionada(null);
                                                        setNumeroFactura('');
                                                    }
                                                }}
                                                onFocus={() => setShowRazonesDropdown(true)}
                                                placeholder={razonesLoading ? 'Cargando razones sociales...' : 'Buscar razon social del cliente...'}
                                                className={`${inputCls} pr-10`}
                                            />
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-textDim">
                                                {razonesLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                                            </div>
=======
                                    {/* Razon Social - FIRST field, dropdown from SIESA API */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Razon Social <span className="text-red-400">*</span></label>
                                        <select
                                            required
                                            value={clienteNombre}
                                            onChange={(e) => setClienteNombre(e.target.value)}
                                            className={`${inputCls} ${!clienteNombre ? 'text-textDim' : ''}`}
                                            style={{ background: '#0f1923' }}
                                            disabled={loadingRazones}
                                        >
                                            <option value="" disabled style={{ background: '#0f1923' }}>
                                                {loadingRazones ? 'Cargando razones sociales...' : '— Seleccionar razon social —'}
                                            </option>
                                            {razonesSociales.map((item, idx) => {
                                                const label = getRazonLabel(item);
                                                return (
                                                    <option key={idx} value={label} style={{ background: '#0f1923' }}>{label}</option>
                                                );
                                            })}
                                        </select>
                                    </div>

                                    {/* Numero de Factura - dropdown filtered by Razon Social */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Numero de Factura <span className="text-red-400">*</span></label>
                                        <select
                                            required
                                            value={numeroFactura}
                                            onChange={(e) => setNumeroFactura(e.target.value)}
                                            className={`${inputCls} ${!numeroFactura ? 'text-textDim' : ''}`}
                                            style={{ background: '#0f1923' }}
                                            disabled={!clienteNombre || loadingFacturas}
                                        >
                                            <option value="" disabled style={{ background: '#0f1923' }}>
                                                {!clienteNombre
                                                    ? '— Primero seleccione una razon social —'
                                                    : loadingFacturas
                                                        ? 'Cargando facturas...'
                                                        : facturas.length === 0
                                                            ? '— No hay facturas disponibles —'
                                                            : '— Seleccionar factura —'}
                                            </option>
                                            {facturas.map((item, idx) => {
                                                const label = getFacturaLabel(item);
                                                return (
                                                    <option key={idx} value={label} style={{ background: '#0f1923' }}>{label}</option>
                                                );
                                            })}
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-textMuted mb-1.5">Documento / NIT <span className="text-red-400">*</span></label>
                                            <input type="text" required value={clienteDocumento} onChange={(e) => setClienteDocumento(e.target.value)} className={inputCls} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-textMuted mb-1.5">N Orden de Compra <span className="text-red-400">*</span></label>
                                            <input type="text" required value={ordenCompra} onChange={(e) => setOrdenCompra(e.target.value)} className={inputCls} />
>>>>>>> 3034972a282a00038c2c1a663c14a8ff7680246e
                                        </div>
                                        {showRazonesDropdown && razonesFilteredList.length > 0 && (
                                            <ul className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto rounded-xl bg-[#0f1923] border border-white/10 shadow-xl">
                                                {razonesFilteredList.slice(0, 50).map((r, i) => (
                                                    <li
                                                        key={i}
                                                        onClick={() => cargarFacturas(r)}
                                                        className="px-4 py-2.5 text-sm text-textMuted hover:bg-primary/10 hover:text-white cursor-pointer transition-colors"
                                                    >
                                                        {r}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>

                                    {/* Paso 2: Seleccionar Factura */}
                                    {clienteNombre && (
                                        <div>
                                            <label className="block text-sm font-medium text-textMuted mb-1.5">
                                                Factura <span className="text-red-400">*</span>
                                            </label>
                                            {facturasLoading ? (
                                                <div className="flex items-center gap-2 text-textDim text-sm py-3">
                                                    <Loader2 className="w-4 h-4 animate-spin" /> Cargando facturas...
                                                </div>
                                            ) : facturas.length === 0 ? (
                                                <p className="text-sm text-textDim py-2">No se encontraron facturas para este cliente.</p>
                                            ) : (
                                                <select
                                                    required
                                                    value={facturaSeleccionada ? JSON.stringify(facturaSeleccionada) : ''}
                                                    onChange={(e) => {
                                                        if (e.target.value) seleccionarFactura(JSON.parse(e.target.value));
                                                    }}
                                                    className={`${inputCls} ${!facturaSeleccionada ? 'text-textDim' : ''}`}
                                                    style={{ background: '#0f1923' }}
                                                >
                                                    <option value="" disabled style={{ background: '#0f1923' }}>
                                                        — Seleccionar factura ({facturas.length} encontradas) —
                                                    </option>
                                                    {facturas.map((f, i) => (
                                                        <option key={i} value={JSON.stringify(f)} style={{ background: '#0f1923' }}>
                                                            {f['No Documento'] || `Factura ${i + 1}`}
                                                            {f['Documento'] ? ` — ${f['Documento']}` : ''}
                                                            {f['Referencia'] ? ` — ${f['Referencia']}` : ''}
                                                            {f['Fecha'] ? ` — ${f['Fecha']}` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    )}

                                    {/* Campos auto-llenados / editables */}
                                    {facturaSeleccionada && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 rounded-xl bg-white/5 border border-white/10">
                                            <div>
                                                <label className="block text-sm font-medium text-textMuted mb-1.5">Documento / NIT</label>
                                                <input type="text" value={clienteDocumento} onChange={(e) => setClienteDocumento(e.target.value)} className={inputCls} />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-medium text-textMuted mb-1.5">N Factura</label>
                                                <input type="text" readOnly value={numeroFactura} className={`${inputCls} opacity-70`} />
                                            </div>
                                            <div className="md:col-span-2">
                                                <label className="block text-sm font-medium text-textMuted mb-1.5">N Orden de Compra (Opcional)</label>
                                                <input type="text" value={ordenCompra} onChange={(e) => setOrdenCompra(e.target.value)} className={inputCls} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
                                        <Factory className="w-3.5 h-3.5 text-primary" /> Informacion de Produccion
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-textMuted mb-1.5">Lote de Produccion <span className="text-red-400">*</span></label>
                                            <input type="text" required value={loteProduccion} onChange={(e) => setLoteProduccion(e.target.value)} placeholder="Ej. L-2053A" className={inputCls} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-textMuted mb-1.5">Area que Detecta <span className="text-red-400">*</span></label>
                                            <input type="text" required value={areaDetecta} onChange={(e) => setAreaDetecta(e.target.value)} placeholder="Ej. Bodega, Impresion, Empaque" className={inputCls} />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Adjuntos */}
                        <div className="border-t border-white/5 pt-5">
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2 flex items-center gap-2">
                                <Paperclip className="w-3.5 h-3.5" /> Documentos Adjuntos (opcional)
                            </label>
                            <div
                                className="border-2 border-dashed border-white/10 rounded-xl p-4 hover:border-primary/30 transition-colors cursor-pointer text-center"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <FileText className="w-6 h-6 text-textDim mx-auto mb-1" />
                                <p className="text-xs text-textDim">Haz clic para seleccionar archivos</p>
                                <p className="text-[10px] text-textDim mt-0.5">PDF, Word, Excel, Imagen — max 20 MB c/u</p>
                            </div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                className="hidden"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.gif,.webp"
                                onChange={handleFilesChange}
                            />
                            {files.length > 0 && (
                                <ul className="mt-3 space-y-2">
                                    {files.map((f, i) => (
                                        <li key={i} className="flex items-center justify-between px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <FileText className="w-4 h-4 text-primary flex-shrink-0" />
                                                <span className="text-textMuted truncate">{f.name}</span>
                                                <span className="text-textDim text-xs flex-shrink-0">({(f.size / 1024).toFixed(0)} KB)</span>
                                            </div>
                                            <button type="button" onClick={() => removeFile(i)} className="p-1 text-textDim hover:text-red-400 transition-colors flex-shrink-0">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </form>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-white/5 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-5 py-2.5 text-sm font-medium text-textMuted hover:bg-white/5 hover:text-white rounded-xl transition-colors">
                        Cancelar
                    </button>
                    <button
                        type="submit" form="pqrs-form" disabled={loading}
                        className="px-6 py-2.5 bg-gradient-to-r from-secondary to-secondary-dark text-white font-semibold rounded-xl transition-all flex items-center gap-2 disabled:opacity-60 hover:shadow-glow-orange text-sm"
                    >
                        {loading ? (
                            <><div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div> Guardando...</>
                        ) : (
                            <>Crear Registro <Send className="w-4 h-4" /></>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PqrsForm;
