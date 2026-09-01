import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
    X, Save, CheckCircle2, Printer, Plus, Trash2, Loader2, ClipboardList, Lock, PenTool, Camera, Check, Mail
} from 'lucide-react';
import { ticketCode } from '../utils/ticketCode';
import { imprimirInvestigacion, construirInvestigacionHTML, ESTILOS_INVESTIGACION } from './investigacionPrint';
import { construirCartaHTML, ESTILOS_CARTA } from './cartaPrint';
import { htmlAPdfBlob, adjuntoADataUri } from './pdf';
import CartaRespuestaModal from './CartaRespuestaModal';

const API = '/api';
const authHdr = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

// Listas del F-035 (hoja "Datos" del Excel)
const FUENTES = [
    'Auditoria Interna', 'Auditoria Externa', 'Auditoria Cliente', 'Producto No Conforme',
    'Quejas y Reclamos Cliente', 'Quejas y Reclamos Proveedor', 'Quejas y Reclamos interna',
    'Evaluación cliente',
];
const TIPOS_ACCION = ['Acción correctiva', 'Acción preventiva', 'Acción de mejora'];

const soloFecha = (v) => (v ? String(v).slice(0, 10) : '');

const filaVacia = (tipo) => ({ Id: null, Tipo: tipo, Accion: '', Responsable: '', Fecha: '' });

const filaEficaciaVacia = () => ({ Id: null, Metodo: '', EvidenciaEsperada: '', FechaEvaluacion: '' });

const inputCls = 'w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim disabled:opacity-60';
const labelCls = 'block text-[10px] font-bold text-textDim uppercase tracking-widest mb-1';

// Definidos a nivel de modulo a proposito: si vivieran dentro de InvestigacionModal,
// cada render crearia un componente distinto y React remontaria los inputs,
// haciendo que se perdiera el foco tras cada tecla.
const Seccion = ({ titulo, nota, children }) => (
    <div className="space-y-2.5">
        <div className="border-l-[3px] border-primary bg-primary/10 rounded-r-lg pl-3 pr-3 py-2">
            <h4 className="text-[11px] font-extrabold text-primary uppercase tracking-widest">{titulo}</h4>
            {nota && <p className="text-[10px] text-textMuted mt-0.5 normal-case tracking-normal">{nota}</p>}
        </div>
        {children}
    </div>
);

const TablaAcciones = ({ filas, tipo, bloqueado, setAccion, quitar, agregar }) => (
    <div className="space-y-2">
        {filas.length === 0 && (
            <p className="text-xs text-textDim italic px-1">Sin acciones registradas</p>
        )}
        {filas.map(({ a, i }) => (
            <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                <textarea
                    rows={2}
                    value={a.Accion || ''}
                    onChange={e => setAccion(i, 'Accion', e.target.value)}
                    disabled={bloqueado}
                    placeholder="Accion"
                    className={`${inputCls} sm:col-span-6 resize-none`}
                />
                <input
                    type="text"
                    value={a.Responsable || ''}
                    onChange={e => setAccion(i, 'Responsable', e.target.value)}
                    disabled={bloqueado}
                    placeholder="Responsable"
                    className={`${inputCls} sm:col-span-3`}
                />
                <input
                    type="date"
                    value={a.Fecha || ''}
                    onChange={e => setAccion(i, 'Fecha', e.target.value)}
                    disabled={bloqueado}
                    className={`${inputCls} sm:col-span-2`}
                />
                <div className="sm:col-span-1 flex items-center gap-1 pt-1">
                    {a.PlanAccionId && (
                        <span title="Ya tiene plan de accion creado">
                            <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
                        </span>
                    )}
                    {!bloqueado && (
                        <button type="button" onClick={() => quitar(i)}
                            className="p-1 text-textDim hover:text-red-400 rounded-lg transition-colors"
                            title="Quitar fila">
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>
        ))}
        {!bloqueado && (
            <button type="button" onClick={() => agregar(tipo)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-primary hover:bg-primary/10 rounded-lg transition-colors">
                <Plus className="w-3 h-3" /> Agregar accion
            </button>
        )}
    </div>
);

const esImagen = (mimeType) => mimeType && mimeType.startsWith('image/');

const InvestigacionModal = ({ ticket, user, attachments = [], attachmentUrls = {}, onClose, onSaved }) => {
    const [form, setForm] = useState(null);
    const [acciones, setAcciones] = useState([]);
    const [eficacia, setEficacia] = useState([]);
    const [estado, setEstado] = useState('Borrador');
    const [meta, setMeta] = useState({});
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [firma, setFirma] = useState(null);   // firma estampada en la investigacion
    const [evidencias, setEvidencias] = useState([]);   // AttachmentId elegidos
    const [subiendoFoto, setSubiendoFoto] = useState(false);
    const fotoRef = useRef(null);
    const [showCarta, setShowCarta] = useState(false);
    const [carta, setCarta] = useState(null);

    // En las internas no hay cliente ni carta al cliente: hay un area que
    // detecta y un responsable de atenderlo.
    const esInterna = ticket.Tipo === 'Interna';
    const puedeEditar = user?.roleId === 1 || user?.modules?.includes('investigacion');
    const bloqueado = estado === 'Finalizada' || !puedeEditar;

    // Prellena desde el ticket lo que el portal ya sabe, para no re-digitarlo
    const desdeTicket = useCallback(() => ({
        FechaRecepcion: soloFecha(ticket.CreatedAt),
        ClienteNombre: ticket.Cliente_Nombre || '',
        Fuente: ticket.Tipo === 'Externa' ? 'Quejas y Reclamos Cliente' : 'Quejas y Reclamos interna',
        TipoDefecto: ticket.MotivoDetalleNombre || '',
        TipoAccion: 'Acción correctiva',
        ProcesosInvolucrados: ticket.Tipo === 'Interna' ? '' : (ticket.AreaDetecta || ''),
        Area: ticket.AreaDetecta || '',
        ReportadoPor: ticket.CreatedByName || '',
        FechaRespuesta: '',
        Descripcion: ticket.Descripcion || '',
        AnalisisCausa: '',
        CausaRaiz: '',
        ElaboradoPor: user?.name || '',
        CargoElaborado: '',
        EficaciaMetodo: '',
        EficaciaEvidencia: '',
        EficaciaFecha: '',
    }), [ticket, user]);

    useEffect(() => {
        let vivo = true;
        axios.get(`${API}/investigacion/ticket/${ticket.Id}`, { headers: authHdr() })
            .then(res => {
                if (!vivo) return;
                if (res.data) {
                    const d = res.data;
                    setForm({
                        FechaRecepcion: soloFecha(d.FechaRecepcion),
                        ClienteNombre: d.ClienteNombre || '',
                        Fuente: d.Fuente || '',
                        TipoDefecto: d.TipoDefecto || '',
                        TipoAccion: d.TipoAccion || '',
                        ProcesosInvolucrados: d.ProcesosInvolucrados || '',
                        Area: d.Area || '',
                        ReportadoPor: d.ReportadoPor || '',
                        FechaRespuesta: soloFecha(d.FechaRespuesta),
                        Descripcion: d.Descripcion || '',
                        AnalisisCausa: d.AnalisisCausa || '',
                        CausaRaiz: d.CausaRaiz || '',
                        ElaboradoPor: d.ElaboradoPor || '',
                        CargoElaborado: d.CargoElaborado || '',
                        EficaciaMetodo: d.EficaciaMetodo || '',
                        EficaciaEvidencia: d.EficaciaEvidencia || '',
                        EficaciaFecha: soloFecha(d.EficaciaFecha),
                    });
                    setAcciones((d.acciones || []).map(a => ({ ...a, Fecha: soloFecha(a.Fecha) })));
                    const evals = (d.eficacia || []).map(e => ({ ...e, FechaEvaluacion: soloFecha(e.FechaEvaluacion) }));
                    setEficacia(evals.length ? evals : [filaEficaciaVacia()]);
                    setEstado(d.Estado || 'Borrador');
                    setEvidencias((d.evidencias || []).map(e => e.AttachmentId));
                    setFirma(d.FirmaImagen ? { imagen: d.FirmaImagen, nombre: d.FirmaNombre, userId: d.FirmaUserId, at: d.FirmaAt } : null);
                    setMeta({ finalizadaPor: d.FinalizadaPorNombre, finalizadaAt: d.FinalizadaAt });
                } else {
                    setForm(desdeTicket());
                    setAcciones([filaVacia('Correccion'), filaVacia('Correctiva')]);
                    setEficacia([filaEficaciaVacia()]);
                }
            })
            .catch(() => {
                if (!vivo) return;
                setForm(desdeTicket());
                setAcciones([filaVacia('Correccion'), filaVacia('Correctiva')]);
                setEficacia([filaEficaciaVacia()]);
            })
            .finally(() => { if (vivo) setCargando(false); });

        axios.get(`${API}/carta-respuesta/ticket/${ticket.Id}`, { headers: authHdr() })
            .then(res => { if (vivo) setCarta(res.data || null); })
            .catch(() => { if (vivo) setCarta(null); });
        return () => { vivo = false; };
    }, [ticket.Id, desdeTicket]);

    const set = (campo) => (e) => setForm(f => ({ ...f, [campo]: e.target.value }));

    const setAccion = (idx, campo, valor) =>
        setAcciones(prev => prev.map((a, i) => (i === idx ? { ...a, [campo]: valor } : a)));

    const agregar = (tipo) => setAcciones(prev => [...prev, filaVacia(tipo)]);

    const setEval = (idx, campo, valor) =>
        setEficacia(prev => prev.map((e, i) => (i === idx ? { ...e, [campo]: valor } : e)));
    const agregarEval = () => setEficacia(prev => [...prev, filaEficaciaVacia()]);
    const quitarEval = (idx) => setEficacia(prev => prev.filter((_, i) => i !== idx));
    const quitar = (idx) => setAcciones(prev => prev.filter((_, i) => i !== idx));

    const guardar = async ({ finalizar = false } = {}) => {
        setError('');
        setGuardando(true);
        try {
            await axios.put(`${API}/investigacion/ticket/${ticket.Id}`,
                { ...form, acciones, eficacia, evidencias }, { headers: authHdr() });

            if (finalizar) {
                const r = await axios.post(`${API}/investigacion/ticket/${ticket.Id}/finalizar`,
                    {}, { headers: authHdr() });
                setEstado('Finalizada');

                const subidos = await adjuntarDocumentos();
                alert(`Investigacion finalizada. Se crearon ${r.data.planesCreados} plan(es) de accion.`
                    + (subidos ? `\n${subidos}` : ''));
            }
            onSaved?.();
            if (finalizar) onClose();
        } catch (e) {
            setError(e.response?.data?.message || 'No se pudo guardar la investigacion');
        } finally {
            setGuardando(false);
        }
    };

    // El servidor toma la firma de la cuenta autenticada; aqui no se envia
    // ninguna imagen, por lo que solo se puede estampar la firma propia.
    const firmar = async () => {
        setError('');
        try {
            await axios.put(`${API}/investigacion/ticket/${ticket.Id}`,
                { ...form, acciones, eficacia, evidencias }, { headers: authHdr() });
            await axios.post(`${API}/investigacion/ticket/${ticket.Id}/firmar`, {}, { headers: authHdr() });
            const res = await axios.get(`${API}/investigacion/ticket/${ticket.Id}`, { headers: authHdr() });
            setFirma(res.data?.FirmaImagen
                ? { imagen: res.data.FirmaImagen, nombre: res.data.FirmaNombre, userId: res.data.FirmaUserId, at: res.data.FirmaAt }
                : null);
            onSaved?.();
        } catch (e) {
            setError(e.response?.data?.message || 'No se pudo firmar la investigacion');
        }
    };

    const quitarFirma = async () => {
        if (!window.confirm('Se retirara la firma del documento. \u00bfContinuar?')) return;
        setError('');
        try {
            await axios.delete(`${API}/investigacion/ticket/${ticket.Id}/firmar`, { headers: authHdr() });
            setFirma(null);
            onSaved?.();
        } catch (e) {
            setError(e.response?.data?.message || 'No se pudo retirar la firma');
        }
    };

    // Al finalizar se generan los PDF en el navegador y se suben como comentario
    // del ticket. Se hace aqui y no en el servidor porque el documento se arma
    // con el mismo HTML que ves en pantalla.
    const adjuntarDocumentos = async () => {
        try {
            const logo = `${window.location.origin}/logo-kos.png`;

            // Las fotos se incrustan como datos: si vinieran de Azure, el lienzo
            // quedaria contaminado y saldrian en blanco.
            const fotos = [];
            for (const id of evidencias) {
                const att = imagenes.find(a => a.Id === id);
                if (!att) continue;
                try {
                    fotos.push({ att, url: await adjuntoADataUri(id) });
                } catch { /* una foto ilegible no debe frenar el cierre */ }
            }

            const archivos = [];

            const pdfInv = await htmlAPdfBlob(
                construirInvestigacionHTML({ ticket, form, acciones, eficacia, firma, fotos, logo }),
                ESTILOS_INVESTIGACION, { margen: 12 });
            archivos.push(new File([pdfInv], `${ticketCode(ticket)} Investigacion.pdf`, { type: 'application/pdf' }));

            if (carta?.Asunto || carta?.Cuerpo) {
                const pdfCarta = await htmlAPdfBlob(
                    construirCartaHTML({
                        ticket,
                        carta: { ...carta, Fecha: carta.Fecha ? String(carta.Fecha).slice(0, 10) : '' },
                        firma, logo,
                    }),
                    ESTILOS_CARTA, { margen: 0 });   // el aire lo pone la propia carta
                archivos.push(new File([pdfCarta], `${ticketCode(ticket)} Carta de respuesta.pdf`, { type: 'application/pdf' }));
            }

            const fd = new FormData();
            fd.append('Comment', archivos.length > 1
                ? 'Investigacion finalizada. Se adjuntan el formato F-035 y la carta de respuesta al cliente.'
                : 'Investigacion finalizada. Se adjunta el formato F-035.');
            archivos.forEach(f => fd.append('attachments', f));
            await axios.post(`${API}/pqrs/${ticket.Id}/comment`, fd, { headers: authHdr() });

            return archivos.length > 1
                ? 'Se adjuntaron la investigacion y la carta de respuesta.'
                : 'Se adjunto la investigacion. La carta de respuesta aun no esta diligenciada.';
        } catch (e) {
            console.error('No se pudieron adjuntar los PDF:', e);
            return 'La investigacion quedo cerrada, pero no se pudieron adjuntar los PDF. Usa "Guardar en PDF" y subelos manualmente.';
        }
    };

    const alternarEvidencia = (attachmentId) =>
        setEvidencias(prev => prev.includes(attachmentId)
            ? prev.filter(id => id !== attachmentId)
            : [...prev, attachmentId]);

    // Las fotos nuevas se suben como adjuntos del ticket y entran seleccionadas.
    // Antes hay que guardar, porque la evidencia cuelga de la investigacion.
    const subirFotos = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;

        setError('');
        setSubiendoFoto(true);
        try {
            await axios.put(`${API}/investigacion/ticket/${ticket.Id}`,
                { ...form, acciones, eficacia, evidencias }, { headers: authHdr() });

            const fd = new FormData();
            files.forEach(f => fd.append('fotos', f));
            const r = await axios.post(`${API}/investigacion/ticket/${ticket.Id}/evidencias`, fd,
                { headers: authHdr() });

            setEvidencias(prev => [...prev, ...(r.data.attachmentIds || [])]);
            onSaved?.();   // refresca los adjuntos del ticket en PqrsDetail
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudo subir la evidencia');
        } finally {
            setSubiendoFoto(false);
        }
    };

    const reabrir = async () => {
        if (!window.confirm('Se reabrira la investigacion para edicion. Los planes de accion ya creados se conservan. ¿Continuar?')) return;
        try {
            await axios.post(`${API}/investigacion/ticket/${ticket.Id}/reabrir`, {}, { headers: authHdr() });
            setEstado('Borrador');
        } catch { setError('No se pudo reabrir la investigacion'); }
    };


    const imagenes = attachments.filter(a => esImagen(a.MimeType));
    const correcciones = acciones.map((a, i) => ({ a, i })).filter(x => x.a.Tipo === 'Correccion');
    const correctivas = acciones.map((a, i) => ({ a, i })).filter(x => x.a.Tipo !== 'Correccion');

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4">
            <div className="modal-sheet glass-card border border-white/10 rounded-2xl w-full max-w-4xl max-h-[95vh] flex flex-col">

                {/* Encabezado */}
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-white/5">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-white">Investigacion del reclamo</h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white/5 text-textMuted border-white/10">
                                F-035
                            </span>
                            {estado === 'Finalizada' && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-500/10 text-emerald-400 border-emerald-500/20 flex items-center gap-1">
                                    <Lock className="w-2.5 h-2.5" /> Finalizada
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-textDim mt-1">
                            N° <span className="font-mono font-bold text-primary">{ticketCode(ticket)}</span>
                            {ticket.Cliente_Nombre ? ` · ${ticket.Cliente_Nombre}` : ''}
                            {meta.finalizadaPor ? ` · finalizada por ${meta.finalizadaPor}` : ''}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-textDim hover:text-white hover:bg-white/5 rounded-lg transition-colors flex-shrink-0">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {cargando ? (
                    <div className="py-16 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    </div>
                ) : (
                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">

                        {error && (
                            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                                {error}
                            </div>
                        )}
                        {!puedeEditar && (
                            <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-textMuted">
                                Solo puedes consultar e imprimir esta investigacion. Para diligenciarla necesitas el permiso "Investigacion del reclamo".
                            </div>
                        )}

                        {/* Cabecera del formato */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className={labelCls}>Fecha de recepcion</label>
                                <input type="date" value={form.FechaRecepcion} onChange={set('FechaRecepcion')} disabled={bloqueado} className={inputCls} />
                            </div>
                            <div className="sm:col-span-2">
                                <label className={labelCls}>{esInterna ? 'Nombre de responsable' : 'Nombre cliente'}</label>
                                <input type="text" value={form.ClienteNombre} onChange={set('ClienteNombre')} disabled={bloqueado} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Fuente</label>
                                <select value={form.Fuente} onChange={set('Fuente')} disabled={bloqueado} className={inputCls} style={{ background: '#0f1923' }}>
                                    <option value="">—</option>
                                    {FUENTES.map(f => <option key={f} value={f} style={{ background: '#0f1923' }}>{f}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className={labelCls}>Tipo de defecto</label>
                                <input type="text" value={form.TipoDefecto} onChange={set('TipoDefecto')} disabled={bloqueado} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Tipo de accion</label>
                                <select value={form.TipoAccion} onChange={set('TipoAccion')} disabled={bloqueado} className={inputCls} style={{ background: '#0f1923' }}>
                                    <option value="">—</option>
                                    {TIPOS_ACCION.map(t => <option key={t} value={t} style={{ background: '#0f1923' }}>{t}</option>)}
                                </select>
                            </div>
                            {!esInterna && (
                                <div>
                                    <label className={labelCls}>Proceso(s) involucrado(s)</label>
                                    <input type="text" value={form.ProcesosInvolucrados} onChange={set('ProcesosInvolucrados')} disabled={bloqueado} className={inputCls} />
                                </div>
                            )}
                            {esInterna && (
                                <div>
                                    <label className={labelCls}>Area que detecta</label>
                                    <input type="text" value={form.Area} onChange={set('Area')} disabled={bloqueado} className={inputCls} />
                                </div>
                            )}
                            <div>
                                <label className={labelCls}>Reporta (nombre y cargo)</label>
                                <input type="text" value={form.ReportadoPor} onChange={set('ReportadoPor')} disabled={bloqueado} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Fecha de respuesta</label>
                                <input type="date" value={form.FechaRespuesta} onChange={set('FechaRespuesta')} disabled={bloqueado} className={inputCls} />
                            </div>
                        </div>

                        <Seccion titulo="Descripcion de la no conformidad real o potencial u oportunidad de mejora">
                            <textarea rows={4} value={form.Descripcion} onChange={set('Descripcion')} disabled={bloqueado}
                                className={`${inputCls} resize-y`} />
                        </Seccion>

                        <Seccion titulo="Correccion" nota="Accion para eliminar el problema o la no conformidad">
                            <TablaAcciones filas={correcciones} tipo="Correccion"
                                bloqueado={bloqueado} setAccion={setAccion} quitar={quitar} agregar={agregar} />
                        </Seccion>

                        <Seccion titulo="Analisis de la causa"
                            nota="Los cinco porque: cada pregunta con su respuesta, hasta llegar a la causa raiz">
                            <textarea rows={8} value={form.AnalisisCausa} onChange={set('AnalisisCausa')} disabled={bloqueado}
                                placeholder={'¿Por que ...?\nPorque ...\n¿Por que ...?\nPorque ...'}
                                className={`${inputCls} resize-y`} />
                        </Seccion>

                        <Seccion titulo="Causa raiz">
                            <textarea rows={3} value={form.CausaRaiz} onChange={set('CausaRaiz')} disabled={bloqueado}
                                className={`${inputCls} resize-y`} />
                        </Seccion>

                        <Seccion titulo="Accion correctiva / preventiva"
                            nota="Al finalizar la investigacion, estas acciones se guardan como planes de accion del ticket">
                            <TablaAcciones filas={correctivas} tipo="Correctiva"
                                bloqueado={bloqueado} setAccion={setAccion} quitar={quitar} agregar={agregar} />
                        </Seccion>

                        <Seccion titulo="Evaluacion de la eficacia"
                            nota="Se puede registrar mas de una evaluacion; cada una con su metodo, evidencia esperada y fecha">
                            <div className="space-y-3">
                                {eficacia.map((ev, i) => (
                                    <div key={i} className="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-bold text-textDim uppercase tracking-widest">
                                                Evaluacion {i + 1}
                                            </span>
                                            {!bloqueado && eficacia.length > 1 && (
                                                <button type="button" onClick={() => quitarEval(i)}
                                                    className="p-1 text-textDim hover:text-red-400 rounded-lg transition-colors"
                                                    title="Quitar evaluacion">
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="sm:col-span-3">
                                                <label className={labelCls}>Metodo</label>
                                                <textarea rows={3} value={ev.Metodo || ''}
                                                    onChange={e => setEval(i, 'Metodo', e.target.value)}
                                                    disabled={bloqueado} className={`${inputCls} resize-y`} />
                                            </div>
                                            <div className="sm:col-span-2">
                                                <label className={labelCls}>Evidencia esperada</label>
                                                <input type="text" value={ev.EvidenciaEsperada || ''}
                                                    onChange={e => setEval(i, 'EvidenciaEsperada', e.target.value)}
                                                    disabled={bloqueado} className={inputCls} />
                                            </div>
                                            <div>
                                                <label className={labelCls}>Fecha de evaluacion</label>
                                                <input type="date" value={ev.FechaEvaluacion || ''}
                                                    onChange={e => setEval(i, 'FechaEvaluacion', e.target.value)}
                                                    disabled={bloqueado} className={inputCls} />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {!bloqueado && (
                                    <button type="button" onClick={agregarEval}
                                        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                        <Plus className="w-3 h-3" /> Agregar evaluacion
                                    </button>
                                )}
                            </div>
                        </Seccion>

                        <Seccion titulo="Firma">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className={labelCls}>Elaborado por</label>
                                    <input type="text" value={form.ElaboradoPor} onChange={set('ElaboradoPor')} disabled={bloqueado} className={inputCls} />
                                </div>
                                <div>
                                    <label className={labelCls}>Cargo</label>
                                    <input type="text" value={form.CargoElaborado} onChange={set('CargoElaborado')} disabled={bloqueado} className={inputCls} />
                                </div>
                            </div>

                            <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                                <label className={labelCls}>Firma digital</label>
                                {firma ? (
                                    <div className="space-y-2">
                                        {/* Fondo blanco fijo: el trazo es oscuro sobre transparencia */}
                                        <div className="rounded-lg bg-white p-3 flex items-center justify-center">
                                            <img src={firma.imagen} alt="Firma" className="max-h-24 max-w-full object-contain" />
                                        </div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-[11px] text-textDim">
                                                Firmado por {firma.nombre || 'usuario'}
                                                {firma.at ? ` el ${new Date(firma.at).toLocaleDateString()}` : ''}
                                            </p>
                                            {(firma.userId === user?.id || user?.roleId === 1) && (
                                                <button type="button" onClick={quitarFirma}
                                                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-textDim hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
                                                    <Trash2 className="w-3 h-3" /> Retirar firma
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap items-center gap-3">
                                        {!puedeEditar ? (
                                            <p className="text-[11px] text-textDim italic">Sin firmar</p>
                                        ) : (
                                        <button type="button" onClick={firmar}
                                            className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-bold transition-colors">
                                            <PenTool className="w-3.5 h-3.5" /> Incluir mi firma
                                        </button>
                                        )}
                                        <p className="text-[10px] text-textDim flex-1 min-w-[180px]">
                                            Se estampa la firma de tu cuenta, cargada en Configuracion &gt; Firmas.
                                            Nadie puede firmar por otra persona.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </Seccion>

                        <Seccion titulo="Evidencia fotografica"
                            nota="Elige que fotos del reclamo se incluyen en el documento; puedes agregar otras">
                            <div className="space-y-3">
                                {imagenes.length === 0 ? (
                                    <p className="text-xs text-textDim italic px-1">
                                        El reclamo no tiene fotos adjuntas todavia
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {imagenes.map(att => {
                                            const elegida = evidencias.includes(att.Id);
                                            return (
                                                <button
                                                    key={att.Id}
                                                    type="button"
                                                    onClick={() => !bloqueado && alternarEvidencia(att.Id)}
                                                    disabled={bloqueado}
                                                    title={att.FileName}
                                                    className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${
                                                        elegida ? 'border-primary shadow-glow-blue' : 'border-white/10 opacity-70 hover:opacity-100'
                                                    }`}
                                                >
                                                    {attachmentUrls[att.Id] ? (
                                                        <img src={attachmentUrls[att.Id]} alt={att.FileName}
                                                            className="w-full h-full object-cover" />
                                                    ) : (
                                                        <div className="flex items-center justify-center h-full bg-white/5">
                                                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                                        </div>
                                                    )}
                                                    {elegida && (
                                                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                                                            <Check className="w-3 h-3 text-white" />
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                <div className="flex flex-wrap items-center gap-3">
                                    {!bloqueado && (
                                        <button type="button" onClick={() => fotoRef.current?.click()} disabled={subiendoFoto}
                                            className="flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-40">
                                            {subiendoFoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                                            Subir otra foto
                                        </button>
                                    )}
                                    <p className="text-[10px] text-textDim">
                                        {evidencias.length} de {imagenes.length} foto(s) seleccionada(s) para el documento
                                    </p>
                                </div>

                                <input ref={fotoRef} type="file" accept="image/*" multiple
                                    className="hidden" onChange={subirFotos} />
                            </div>
                        </Seccion>
                    </div>
                )}

                {/* Acciones */}
                {!cargando && (
                    <div className="p-4 sm:p-5 border-t border-white/5 flex flex-wrap items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => imprimirInvestigacion({
                                ticket, form, acciones, eficacia, firma,
                                fotos: evidencias
                                    .map(id => ({ att: imagenes.find(a => a.Id === id), url: attachmentUrls[id] }))
                                    .filter(f => f.att && f.url),
                            })}
                            className="flex items-center gap-1.5 px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-textMuted hover:text-white rounded-xl text-xs font-semibold transition-colors"
                        >
                            <Printer className="w-3.5 h-3.5" /> Guardar en PDF
                        </button>

                        {!esInterna && (
                        <button
                            type="button"
                            onClick={() => setShowCarta(true)}
                            className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors border ${
                                carta?.Asunto || carta?.Cuerpo
                                    ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-textMuted hover:text-white'
                            }`}
                        >
                            <Mail className="w-3.5 h-3.5" /> Carta respuesta
                        </button>
                        )}

                        {estado === 'Finalizada' && puedeEditar && (
                            <button type="button" onClick={reabrir}
                                className="px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-textMuted hover:text-white rounded-xl text-xs font-semibold transition-colors">
                                Reabrir
                            </button>
                        )}

                        {!bloqueado && (
                            <>
                                <button type="button" onClick={() => guardar()} disabled={guardando}
                                    className="flex items-center gap-1.5 px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-40">
                                    <Save className="w-3.5 h-3.5" /> Guardar borrador
                                </button>
                                <button type="button" onClick={() => guardar({ finalizar: true })} disabled={guardando}
                                    className="flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 hover:shadow-glow-blue">
                                    {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                    Finalizar investigacion
                                </button>
                            </>
                        )}
                    </div>
                )}
            </div>

            {showCarta && (
                <CartaRespuestaModal
                    ticket={ticket}
                    user={user}
                    firma={firma}
                    onClose={() => setShowCarta(false)}
                    onSaved={(c) => setCarta(c)}
                />
            )}
        </div>
    );
};

export default InvestigacionModal;
