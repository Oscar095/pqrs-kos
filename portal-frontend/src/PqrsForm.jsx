import { useState, useRef, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X, Send, Building2, Factory, Paperclip, FileText, Trash2, Loader2, Search } from 'lucide-react';
import SearchableSelect from './components/SearchableSelect';

const API = '/api';

// SIESA entrega la fecha ISO completa ("2026-08-25T14:44:41.253"); en el
// desplegable de facturas la hora solo estorba.
const fechaCorta = (valor) => {
    if (!valor) return '';
    const fecha = new Date(valor);
    return isNaN(fecha)
        ? String(valor).slice(0, 10)
        : fecha.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

// El texto corto es para el usuario; el detalle tecnico que devuelve SIESA
// queda en el tooltip, que es donde sirve para diagnosticar.
const mensajeError = (err, porDefecto) => ({
    texto: err?.response?.data?.message || porDefecto,
    detalle: err?.response?.data?.detail || '',
});

const PqrsForm = ({ onClose, onSuccess, tipoDefault = 'Externa' }) => {
    const [tipo, setTipo] = useState(tipoDefault);
    const [prioridad, setPrioridad] = useState('Media');
    const [titulo, setTitulo] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [tipoSolicitudId, setTipoSolicitudId] = useState('');
    const [tiposSolicitud, setTiposSolicitud] = useState([]);
    const [referencias, setReferencias] = useState([]);
    const [referenciaId, setReferenciaId] = useState('');
    const [marca, setMarca] = useState('');

    // Externa fields
    const [razonesSociales, setRazonesSociales] = useState([]);
    const [clienteNombre, setClienteNombre] = useState('');
    const [facturas, setFacturas] = useState([]);
    const [numeroFactura, setNumeroFactura] = useState('');
    // El indice de la factura elegida se guarda tal cual. Reconstruirlo a partir
    // del numero no sirve: el consecutivo es por tipo de documento, asi que KN 96
    // y KX 96 son facturas distintas y el numero solo no las diferencia.
    const [facturaSel, setFacturaSel] = useState('');
    const [loadingRazones, setLoadingRazones] = useState(false);
    const [loadingFacturas, setLoadingFacturas] = useState(false);
    const [errorRazones, setErrorRazones] = useState(null);
    // De donde salio la lista: siesa, siesa-cache o historial-portal
    const [origenRazones, setOrigenRazones] = useState(null);
    // Motivo real por el que fallo SIESA, para diagnosticar sin entrar al servidor
    const [detalleSiesa, setDetalleSiesa] = useState(null);
    const [errorFacturas, setErrorFacturas] = useState(null);
    const [valorReclamo, setValorReclamo] = useState('');
    const [documentoTrazabilidad, setDocumentoTrazabilidad] = useState('');

    // Interna fields
    const [areas, setAreas] = useState([]);
    const [areaDetecta, setAreaDetecta] = useState('');
    const [ordenProduccion, setOrdenProduccion] = useState('');
    const [opData, setOpData] = useState(null);
    const [opValidated, setOpValidated] = useState(false);
    const [loadingOp, setLoadingOp] = useState(false);
    const [opError, setOpError] = useState('');
    const [recentOps, setRecentOps] = useState([]);
    const [loadingRecentOps, setLoadingRecentOps] = useState(false);

    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const fileInputRef = useRef(null);

    const isDirty = titulo.trim() !== '' || descripcion.trim() !== '' || tipoSolicitudId !== '' ||
        referenciaId !== '' || marca.trim() !== '' ||
        clienteNombre !== '' || numeroFactura !== '' || valorReclamo !== '' || documentoTrazabilidad !== '' ||
        areaDetecta !== '' || ordenProduccion.trim() !== '' || files.length > 0;

    const handleClose = () => {
        if (isDirty && !window.confirm('Tienes información diligenciada que se perderá.\n¿Deseas salir sin guardar?')) return;
        onClose();
    };

    const authHeaders = { Authorization: `Bearer ${localStorage.getItem('token')}` };

    const referenciaOptions = useMemo(
        () => referencias.map(r => ({ label: r.Nombre, value: String(r.Id) })),
        [referencias]
    );


    // Load tipos de solicitud y referencias (ítems)
    useEffect(() => {
        axios.get(`${API}/configuracion/tipos`, { headers: authHeaders })
            .then(res => setTiposSolicitud(res.data.filter(t => t.IsActive)))
            .catch(() => {});
        axios.get(`${API}/configuracion/referencias`, { headers: authHeaders })
            .then(res => setReferencias(res.data.filter(r => r.IsActive)))
            .catch(() => setReferencias([]));
    }, []);

    // Load razones sociales when tipo is Externa
    useEffect(() => {
        if (tipo === 'Externa') cargarRazones();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tipo]);

    // Se declara aparte para poder reintentar sin recargar el formulario
    const cargarRazones = (refrescar = false) => {
        setLoadingRazones(true);
        setErrorRazones(null);
        axios.get(`${API}/siesa/razones-sociales${refrescar ? '?refrescar=1' : ''}`, { headers: authHeaders })
            .then(res => {
                    const lista = Array.isArray(res.data) ? res.data : [];
                    setOrigenRazones(res.headers['x-clientes-origen'] || null);
                    setDetalleSiesa(res.headers['x-siesa-error']
                        ? { error: res.headers['x-siesa-error'], url: res.headers['x-siesa-url'] || '' }
                        : null);
                    setRazonesSociales(lista);
                    // Antes un fallo del servicio se veia igual que "no hay
                    // clientes": el buscador decia "Sin resultados" y nadie
                    // sabia que el problema estaba en SIESA.
                    if (!lista.length) setErrorRazones({ texto: 'SIESA no devolvio ninguna razon social.', detalle: '' });
                })
                .catch(err => {
                    setRazonesSociales([]);
                    setOrigenRazones(null);
                    setErrorRazones(mensajeError(err, 'No se pudo consultar la lista de clientes en SIESA.'));
                })
                .finally(() => setLoadingRazones(false));
    };

    // Load areas and recent OPs when tipo is Interna
    useEffect(() => {
        if (tipo === 'Interna') {
            axios.get(`${API}/configuracion/areas`, { headers: authHeaders })
                .then(res => setAreas(res.data.filter(a => a.IsActive)))
                .catch(() => setAreas([]));

            setLoadingRecentOps(true);
            axios.get(`${API}/siesa/ops/recientes`, { headers: authHeaders })
                .then(res => {
                    const datos = Array.isArray(res.data) ? res.data : [];
                    setRecentOps(datos);
                })
                .catch(() => setRecentOps([]))
                .finally(() => setLoadingRecentOps(false));
        }
    }, [tipo]);

    // Load facturas when razon social changes
    useEffect(() => {
        if (tipo === 'Externa' && clienteNombre) {
            setLoadingFacturas(true);
            setErrorFacturas(null);
            setNumeroFactura('');
            setFacturaSel('');
            setFacturas([]);
            axios.get(`${API}/siesa/facturas`, {
                headers: authHeaders,
                params: { razon_social: clienteNombre }
            })
                .then(res => {
                    const data = res.data?.Datos || res.data;
                    setFacturas(Array.isArray(data) ? data : []);
                })
                .catch(err => {
                    setFacturas([]);
                    setErrorFacturas(mensajeError(err, 'No se pudieron consultar las facturas en SIESA.'));
                })
                .finally(() => setLoadingFacturas(false));
        } else {
            setFacturas([]);
            setNumeroFactura('');
            setFacturaSel('');
            setErrorFacturas(null);
        }
    }, [clienteNombre]);

    // When a factura is selected, auto-fill fields
    const onFacturaChange = (e) => {
        const idx = e.target.value;
        setFacturaSel(idx);
        if (idx === '') {
            setNumeroFactura('');
            return;
        }
        const factura = facturas[parseInt(idx)];
        if (factura) {
            setNumeroFactura(factura['No Documento'] || '');
        }
    };

    const buscarOP = async (opOverride) => {
        const opValue = (opOverride || ordenProduccion).trim();
        if (!opValue) return;
        if (opOverride) setOrdenProduccion(opValue);
        setLoadingOp(true);
        setOpData(null);
        setOpError('');
        setOpValidated(false);
        try {
            const res = await axios.get(`${API}/siesa/ops`, {
                headers: authHeaders,
                params: { op: opValue }
            });
            setOpData(res.data);
            if (res.data?.Datos?.length) {
                setOpValidated(true);
            } else {
                setOpError('No se encontraron registros para esa OP.');
            }
        } catch {
            setOpError('Error al consultar la OP. Verifique que el servicio este activo.');
        } finally {
            setLoadingOp(false);
        }
    };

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
        if (tipo === 'Interna' && !opValidated) {
            setError('Debes buscar y validar una Orden de Produccion (OP) antes de crear el registro.');
            return;
        }
        if (!referenciaId) {
            setError('El Ítem (Referencia) es obligatorio.');
            return;
        }
        setLoading(true);
        setError('');

        const formData = new FormData();
        formData.append('Tipo', tipo);
        formData.append('Prioridad', prioridad);
        formData.append('Titulo', titulo);
        formData.append('Descripcion', descripcion);
        formData.append('TipoSolicitudId', tipoSolicitudId);
        formData.append('ReferenciaId', referenciaId);
        if (marca.trim()) formData.append('Marca', marca.trim());
        if (valorReclamo) formData.append('ValorReclamo', valorReclamo);
        if (tipo === 'Externa') {
            formData.append('Cliente_Nombre', clienteNombre);
            formData.append('NumeroFactura', numeroFactura);
            formData.append('DocumentoTrazabilidad', documentoTrazabilidad);
        } else {
            formData.append('AreaDetecta', areaDetecta);
            formData.append('OrdenProduccion', ordenProduccion);
        }
        files.forEach(f => formData.append('attachments', f));

        try {
            const res = await axios.post(`${API}/pqrs`, formData, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            onSuccess(res.data);
        } catch (err) {
            setError(err.response?.data?.message || 'Error al crear el ticket');
            setLoading(false);
        }
    };

    const inputCls = "w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all";

    const prioridadMap = {
        Baja:  { active: 'border-primary/50 bg-primary/10 text-primary', dot: 'bg-primary' },
        Media: { active: 'border-slaWarning/50 bg-slaWarning/10 text-slaWarning', dot: 'bg-slaWarning' },
        Alta:  { active: 'border-slaDanger/50 bg-slaDanger/10 text-slaDanger', dot: 'bg-slaDanger' },
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
            <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-2xl h-[100dvh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">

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
                    <button onClick={handleClose} className="p-2 text-textDim hover:bg-slaDanger/10 hover:text-red-400 rounded-xl transition-colors">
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

                        {/* Ítem (Referencia) */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">
                                Ítem <span className="text-red-400">*</span>
                            </label>
                            <SearchableSelect
                                options={referenciaOptions}
                                value={referenciaId ? String(referenciaId) : ''}
                                onChange={setReferenciaId}
                                placeholder={referencias.length === 0
                                    ? 'No hay referencias. Agregalas en Configuracion'
                                    : 'Buscar item por palabras clave...'}
                                disabled={referencias.length === 0}
                                required
                            />
                        </div>

                        {/* Marca / Cliente */}
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">
                                Marca / Cliente <span className="text-textDim normal-case font-medium tracking-normal">(opcional)</span>
                            </label>
                            <input
                                type="text"
                                value={marca}
                                onChange={e => setMarca(e.target.value)}
                                placeholder="Ej. Marca propia, Cliente XYZ..."
                                className={inputCls}
                            />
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

                                    {/* Paso 1: Razon Social */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Razon Social <span className="text-red-400">*</span></label>
                                        <SearchableSelect
                                            options={razonesSociales}
                                            value={clienteNombre}
                                            onChange={(val) => setClienteNombre(val)}
                                            placeholder="Buscar razon social..."
                                            disabled={loadingRazones}
                                            required
                                            loading={loadingRazones}
                                            loadingText="Cargando razones sociales..."
                                            allowCustom
                                            customLabel="Agregar cliente"
                                        />
                                        {origenRazones === 'historial-portal' ? (
                                            <div className="mt-1.5 flex items-start flex-wrap gap-2 px-2.5 py-2 rounded-lg bg-slaWarning/10 border border-slaWarning/20">
                                                <p className="text-[11px] text-slaWarning flex-1">
                                                    SIESA no respondio y el portal aun no tiene copia del listado:
                                                    estas viendo solo los {razonesSociales.length} clientes con PQRS
                                                    previas, no el listado completo.
                                                </p>
                                                <button type="button" onClick={() => cargarRazones(true)}
                                                    className="text-[11px] font-bold text-slaWarning underline flex-shrink-0">
                                                    Reintentar
                                                </button>
                                                {detalleSiesa && (
                                                    <div className="basis-full mt-1 pt-2 border-t border-slaWarning/20">
                                                        <p className="text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">
                                                            Detalle tecnico
                                                        </p>
                                                        <p className="text-[10px] text-textMuted font-mono break-words">{detalleSiesa.error}</p>
                                                        {detalleSiesa.url && (
                                                            <p className="text-[10px] text-textDim font-mono break-words mt-0.5">{detalleSiesa.url}</p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="mt-1.5 flex items-center justify-between gap-2">
                                                <p className="text-[11px] text-textDim">
                                                    {origenRazones === 'siesa-guardado' && (
                                                        <span className="text-sky-400">Listado guardado (SIESA no respondio ahora). </span>
                                                    )}
                                                    Si el cliente no aparece, escribe su razon social y elige
                                                    &quot;Agregar cliente&quot;.
                                                </p>
                                                {razonesSociales.length > 0 && (
                                                    <button type="button" onClick={() => cargarRazones(true)}
                                                        title="Vuelve a consultar SIESA sin esperar la cache"
                                                        className="text-[11px] text-textDim hover:text-primary underline flex-shrink-0 whitespace-nowrap">
                                                        {razonesSociales.length} clientes &middot; actualizar
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        {errorRazones && !loadingRazones && (
                                            <p className="mt-1.5 text-xs text-red-400" title={errorRazones.detalle}>
                                                {errorRazones.texto}
                                            </p>
                                        )}
                                    </div>

                                    {/* Paso 2: Factura */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Factura <span className="text-xs text-textDim">(opcional)</span></label>
                                        {loadingFacturas ? (
                                            <div className="flex items-center gap-2 text-textDim text-sm py-3">
                                                <Loader2 className="w-4 h-4 animate-spin" /> Cargando facturas...
                                            </div>
                                        ) : (
                                            <select
                                                value={facturaSel}
                                                onChange={onFacturaChange}
                                                className={`${inputCls} ${!numeroFactura ? 'text-textDim' : ''}`}
                                                style={{ background: '#0f1923' }}
                                                disabled={!clienteNombre || loadingFacturas}
                                            >
                                                <option value="" disabled style={{ background: '#0f1923' }}>
                                                    {!clienteNombre
                                                        ? '— Primero seleccione una razon social —'
                                                        : facturas.length === 0
                                                            ? (errorFacturas ? '— No se pudieron cargar las facturas —' : '— No hay facturas disponibles —')
                                                            : `— Seleccionar factura (${facturas.length} encontradas) —`}
                                                </option>
                                                {facturas.map((f, idx) => (
                                                    <option key={`${f['Documento'] ?? ''}-${f['No Documento'] ?? idx}`} value={idx} style={{ background: '#0f1923' }}>
                                                        {[
                                                            f['No Documento'] || `Factura ${idx + 1}`,
                                                            f['Documento'],
                                                            fechaCorta(f['Fecha']),
                                                            f['Lineas'] > 1 ? `${f['Lineas']} items` : '',
                                                        ].filter(Boolean).join('  —  ')}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                        {errorFacturas && !loadingFacturas && (
                                            <p className="mt-1.5 text-xs text-red-400" title={errorFacturas.detalle}>
                                                {errorFacturas.texto}
                                            </p>
                                        )}
                                    </div>

                                    {/* Valor del Reclamo */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Valor del Reclamo <span className="text-xs text-textDim">(opcional)</span></label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-textDim text-sm font-medium">$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={valorReclamo}
                                                onChange={e => setValorReclamo(e.target.value)}
                                                placeholder="0"
                                                className={`${inputCls} pl-7`}
                                            />
                                        </div>
                                        {valorReclamo && (
                                            <p className="text-xs text-textDim mt-1">
                                                {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(Number(valorReclamo))}
                                            </p>
                                        )}
                                    </div>

                                    {/* Documento de Trazabilidad */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Documento de Trazabilidad <span className="text-xs text-textDim">(opcional)</span></label>
                                        <input
                                            type="text"
                                            value={documentoTrazabilidad}
                                            onChange={e => setDocumentoTrazabilidad(e.target.value)}
                                            placeholder="Ej. OC-001234, REF-5678..."
                                            className={inputCls}
                                        />
                                    </div>

                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
                                        <Factory className="w-3.5 h-3.5 text-primary" /> Informacion de Produccion
                                    </h3>
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Area que Detecta <span className="text-red-400">*</span></label>
                                        <select
                                            required
                                            value={areaDetecta}
                                            onChange={e => setAreaDetecta(e.target.value)}
                                            className={`${inputCls} ${!areaDetecta ? 'text-textDim' : ''}`}
                                            style={{ background: '#0f1923' }}
                                        >
                                            <option value="" disabled style={{ background: '#0f1923' }}>— Seleccionar area —</option>
                                            {areas.map(a => (
                                                <option key={a.Id} value={a.Nombre} style={{ background: '#0f1923' }}>{a.Nombre}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Orden de Produccion */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Orden de Produccion (OP) <span className="text-red-400">*</span></label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                required
                                                value={ordenProduccion}
                                                onChange={(e) => { setOrdenProduccion(e.target.value); setOpData(null); setOpError(''); setOpValidated(false); }}
                                                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), buscarOP())}
                                                placeholder="Ej. OP-00123"
                                                className={`${inputCls} flex-1 ${opValidated ? 'border-slaSafe/50 bg-slaSafe/5' : ''}`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => buscarOP()}
                                                disabled={loadingOp || !ordenProduccion.trim()}
                                                className="px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 transition-colors disabled:opacity-40 flex items-center gap-2 text-sm font-medium flex-shrink-0"
                                            >
                                                {loadingOp
                                                    ? <Loader2 className="w-4 h-4 animate-spin" />
                                                    : <Search className="w-4 h-4" />}
                                                Buscar
                                            </button>
                                        </div>

                                        {/* OP validated confirmation */}
                                        {opValidated && (
                                            <p className="mt-2 text-xs text-slaSafe flex items-center gap-1.5">
                                                <span className="w-4 h-4 rounded-full bg-slaSafe/20 flex items-center justify-center text-[10px]">✓</span>
                                                OP <strong>{ordenProduccion}</strong> validada correctamente
                                            </p>
                                        )}

                                        {/* Error OP */}
                                        {opError && (
                                            <p className="mt-2 text-xs text-red-400">{opError}</p>
                                        )}

                                        {/* Resultados OP */}
                                        {opData?.Datos?.length > 0 && (
                                            <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 overflow-hidden">
                                                <div className="px-4 py-2 border-b border-primary/10 flex items-center justify-between">
                                                    <span className="text-xs font-bold text-primary uppercase tracking-widest">Especificaciones de la OP</span>
                                                    <span className="text-[10px] text-textDim">{opData.total} registro(s)</span>
                                                </div>
                                                <div className="p-4 space-y-2 max-h-48 overflow-y-auto">
                                                    {opData.Datos.map((item, idx) => (
                                                        <div key={idx} className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                                            {Object.entries(item).map(([key, val]) => (
                                                                <div key={key} className="contents">
                                                                    <span className="text-textDim truncate">{key}</span>
                                                                    <span className="text-white truncate">{val ?? '—'}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Ultimas OPs buscadas */}
                                        {!opData && (
                                            <div className="mt-4">
                                                <div className="flex items-center justify-between mb-2">
                                                    <span className="text-xs font-bold text-textMuted uppercase tracking-widest">
                                                        Ultimas Ordenes Buscadas
                                                    </span>
                                                    {loadingRecentOps && (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-textDim" />
                                                    )}
                                                </div>
                                                {recentOps.length > 0 ? (
                                                    <div className="rounded-xl border border-white/10 overflow-hidden max-h-56 overflow-y-auto">
                                                        <table className="w-full text-xs">
                                                            <thead className="bg-white/5 sticky top-0">
                                                                <tr>
                                                                    <th className="px-3 py-2 text-left text-textDim font-medium">OP</th>
                                                                    <th className="px-3 py-2 text-left text-textDim font-medium">Registros</th>
                                                                    <th className="px-3 py-2 text-left text-textDim font-medium">Fecha busqueda</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-white/5">
                                                                {recentOps.map((item, idx) => (
                                                                    <tr
                                                                        key={idx}
                                                                        className="hover:bg-primary/5 cursor-pointer transition-colors"
                                                                        onClick={() => buscarOP(item.op)}
                                                                    >
                                                                        <td className="px-3 py-2 text-primary font-medium">{item.op}</td>
                                                                        <td className="px-3 py-2 text-white">{item.data?.total ?? '—'}</td>
                                                                        <td className="px-3 py-2 text-textDim">
                                                                            {item.timestamp ? new Date(item.timestamp).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                ) : !loadingRecentOps ? (
                                                    <p className="text-textDim text-xs">No hay ordenes buscadas recientemente. Busca una OP para que aparezca aqui.</p>
                                                ) : null}
                                            </div>
                                        )}
                                    </div>

                                    {/* Valor del Reclamo */}
                                    <div>
                                        <label className="block text-sm font-medium text-textMuted mb-1.5">Valor del Reclamo <span className="text-xs text-textDim">(opcional)</span></label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-textDim text-sm font-medium">$</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={valorReclamo}
                                                onChange={e => setValorReclamo(e.target.value)}
                                                placeholder="0"
                                                className={`${inputCls} pl-7`}
                                            />
                                        </div>
                                        {valorReclamo && (
                                            <p className="text-xs text-textDim mt-1">
                                                {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(Number(valorReclamo))}
                                            </p>
                                        )}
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
                    <button type="button" onClick={handleClose} className="px-5 py-2.5 text-sm font-medium text-textMuted hover:bg-white/5 hover:text-white rounded-xl transition-colors">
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
