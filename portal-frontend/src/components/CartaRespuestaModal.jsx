import { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Save, Printer, Loader2, Mail } from 'lucide-react';
import { ticketCode } from '../utils/ticketCode';
import { imprimirCarta } from './cartaPrint';

const API = '/api';
const authHdr = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const soloFecha = (v) => (v ? String(v).slice(0, 10) : '');
const hoy = () => new Date().toISOString().slice(0, 10);

const inputCls = 'w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim disabled:opacity-60';
const labelCls = 'block text-[10px] font-bold text-textDim uppercase tracking-widest mb-1';

const CartaRespuestaModal = ({ ticket, user, firma, onClose, onSaved }) => {
    const [carta, setCarta] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    const puedeEditar = user?.roleId === 1 || user?.modules?.includes('investigacion');

    useEffect(() => {
        let vivo = true;
        const enBlanco = {
            Ciudad: 'Yumbo',
            Fecha: hoy(),
            Destinatario: ticket.Cliente_Nombre || '',
            Asunto: ticket.MotivoDetalleNombre ? `Respuesta reclamo por ${ticket.MotivoDetalleNombre.toLowerCase()}.` : '',
            Cuerpo: '',
            Despedida: 'Atentamente,',
            FirmanteNombre: user?.name || '',
            FirmanteCargo: '',
        };

        axios.get(`${API}/carta-respuesta/ticket/${ticket.Id}`, { headers: authHdr() })
            .then(res => {
                if (!vivo) return;
                setCarta(res.data
                    ? {
                        Ciudad: res.data.Ciudad || 'Yumbo',
                        Fecha: soloFecha(res.data.Fecha) || hoy(),
                        Destinatario: res.data.Destinatario || '',
                        Asunto: res.data.Asunto || '',
                        Cuerpo: res.data.Cuerpo || '',
                        Despedida: res.data.Despedida || 'Atentamente,',
                        FirmanteNombre: res.data.FirmanteNombre || '',
                        FirmanteCargo: res.data.FirmanteCargo || '',
                    }
                    : enBlanco);
            })
            .catch(() => { if (vivo) setCarta(enBlanco); })
            .finally(() => { if (vivo) setCargando(false); });
        return () => { vivo = false; };
    }, [ticket, user]);

    const set = (campo) => (e) => setCarta(c => ({ ...c, [campo]: e.target.value }));

    const guardar = async ({ cerrar = false } = {}) => {
        setError('');
        setGuardando(true);
        try {
            await axios.put(`${API}/carta-respuesta/ticket/${ticket.Id}`, carta, { headers: authHdr() });
            onSaved?.(carta);
            if (cerrar) onClose();
        } catch (e) {
            setError(e.response?.data?.message || 'No se pudo guardar la carta');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4">
            <div className="modal-sheet glass-card border border-white/10 rounded-2xl w-full max-w-3xl max-h-[95vh] flex flex-col">

                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-white/5">
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-white flex items-center gap-2">
                            <Mail className="w-4 h-4 text-primary" /> Carta de respuesta
                        </h3>
                        <p className="text-[11px] text-textDim mt-1">
                            N° <span className="font-mono font-bold text-primary">{ticketCode(ticket)}</span>
                            {ticket.Cliente_Nombre ? ` · ${ticket.Cliente_Nombre}` : ''}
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
                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                        {error && (
                            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                                {error}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className={labelCls}>Ciudad</label>
                                <input type="text" value={carta.Ciudad} onChange={set('Ciudad')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Fecha</label>
                                <input type="date" value={carta.Fecha} onChange={set('Fecha')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Destinatario</label>
                                <input type="text" value={carta.Destinatario} onChange={set('Destinatario')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                        </div>

                        <div>
                            <label className={labelCls}>Asunto del correo</label>
                            <input type="text" value={carta.Asunto} onChange={set('Asunto')} disabled={!puedeEditar}
                                placeholder="Respuesta reclamo por mezcla de productos."
                                className={inputCls} />
                        </div>

                        <div>
                            <label className={labelCls}>Cuerpo de la carta</label>
                            <textarea rows={14} value={carta.Cuerpo} onChange={set('Cuerpo')} disabled={!puedeEditar}
                                placeholder={'Agradecemos la informacion suministrada respecto a la novedad presentada...\n\nDeja una linea en blanco entre parrafos.'}
                                className={`${inputCls} resize-y leading-relaxed`} />
                            <p className="text-[10px] text-textDim mt-1">
                                Separa los parrafos con una linea en blanco; asi se maquetan en la carta.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className={labelCls}>Despedida</label>
                                <input type="text" value={carta.Despedida} onChange={set('Despedida')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Firma de</label>
                                <input type="text" value={carta.FirmanteNombre} onChange={set('FirmanteNombre')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                            <div>
                                <label className={labelCls}>Cargo</label>
                                <input type="text" value={carta.FirmanteCargo} onChange={set('FirmanteCargo')} disabled={!puedeEditar} className={inputCls} />
                            </div>
                        </div>

                        <p className="text-[10px] text-textDim">
                            {firma?.imagen
                                ? 'Tu firma digital se incluira sobre el nombre.'
                                : 'Aun no has firmado la investigacion, asi que la carta saldra con el espacio de firma en blanco.'}
                        </p>
                    </div>
                )}

                {!cargando && (
                    <div className="p-4 sm:p-5 border-t border-white/5 flex flex-wrap items-center justify-end gap-2">
                        <button type="button" onClick={() => imprimirCarta({ ticket, carta, firma })}
                            className="flex items-center gap-1.5 px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-textMuted hover:text-white rounded-xl text-xs font-semibold transition-colors">
                            <Printer className="w-3.5 h-3.5" /> Guardar en PDF
                        </button>
                        {puedeEditar && (
                            <button type="button" onClick={() => guardar({ cerrar: true })} disabled={guardando}
                                className="flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 hover:shadow-glow-blue">
                                {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                Guardar carta
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default CartaRespuestaModal;
