import { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Send, Clock, User, MessageSquare, AlertCircle, Factory, Building2, ArrowRightLeft } from 'lucide-react';

const API = 'http://localhost:4000/api';

const PqrsDetail = ({ ticketId, user, onClose, onUpdate }) => {
    const [ticket, setTicket] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [newComment, setNewComment] = useState('');
    const [nuevoEstado, setNuevoEstado] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        fetchDetail();
    }, [ticketId]);

    const fetchDetail = async () => {
        try {
            setLoading(true);
            const res = await axios.get(`${API}/pqrs/${ticketId}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            setTicket(res.data.ticket);
            setHistory(res.data.history);
            setNuevoEstado(res.data.ticket.Estado);
        } catch (err) {
            setError('Error al cargar los detalles del ticket');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddComment = async (e) => {
        e.preventDefault();
        if (!newComment.trim()) return;

        try {
            setSubmitting(true);
            await axios.post(`${API}/pqrs/${ticketId}/comment`,
                { Comment: newComment },
                { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
            );
            setNewComment('');
            fetchDetail();
        } catch (err) {
            console.error(err);
            alert('Error al agregar comentario');
        } finally {
            setSubmitting(false);
        }
    };

    const handleStatusChange = async () => {
        if (nuevoEstado === ticket.Estado) return;

        try {
            setSubmitting(true);
            await axios.put(`${API}/pqrs/${ticketId}/status`,
                { Estado: nuevoEstado },
                { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
            );
            fetchDetail();
            if (onUpdate) onUpdate();
        } catch (err) {
            console.error(err);
            alert('Error al cambiar estado');
            setNuevoEstado(ticket.Estado);
        } finally {
            setSubmitting(false);
        }
    };

    const getSlaColor = (prioridad, estado) => {
        if (estado === 'Cerrado' || estado === 'Resuelto') return 'bg-slaSafe text-white';
        if (prioridad === 'Alta') return 'bg-slaDanger text-white';
        if (prioridad === 'Media') return 'bg-slaWarning text-white';
        return 'bg-primary text-white';
    };

    const estadoBadge = (estado) => {
        const map = {
            'Abierto': 'bg-gray-100 text-gray-700 border-gray-200',
            'En Revision': 'bg-amber-50 text-amber-700 border-amber-200',
            'Resuelto': 'bg-emerald-50 text-emerald-700 border-emerald-200',
            'Cerrado': 'bg-sky-50 text-sky-700 border-sky-200',
        };
        return map[estado] || 'bg-gray-100 text-gray-600 border-gray-200';
    };

    const canEditStatus = [1, 2, 3].includes(user.roleId);

    if (loading) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                <div className="glass-strong p-6 rounded-2xl flex items-center gap-3 shadow-xl">
                    <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <p className="font-semibold text-textMain">Cargando detalles...</p>
                </div>
            </div>
        );
    }

    if (error || !ticket) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                <div className="glass-strong p-6 rounded-2xl shadow-xl">
                    <p className="text-slaDanger font-medium">{error || 'Ticket no encontrado'}</p>
                    <button onClick={onClose} className="mt-4 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-medium transition-colors">
                        Cerrar
                    </button>
                </div>
            </div>
        );
    }

    const actionIcon = (type) => {
        if (type === 'Creacion') return 'bg-secondary';
        if (type === 'Cambio de Estado') return 'bg-primary';
        return 'bg-textMuted';
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="glass-strong rounded-[20px] w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">

                {/* Header */}
                <div className="px-6 py-4 border-b border-borderLight/50 flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-3 mb-1 flex-wrap">
                            <h2 className="text-xl font-bold text-textMain">#{ticket.Id} - {ticket.Titulo}</h2>
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                                ticket.Tipo === 'Interna' ? 'bg-sky-100 text-sky-700' : 'bg-violet-100 text-violet-700'
                            }`}>
                                {ticket.Tipo}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${getSlaColor(ticket.Prioridad, ticket.Estado)}`}>
                                {ticket.Prioridad}
                            </span>
                        </div>
                        <p className="text-sm text-textMuted flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Creado el {new Date(ticket.CreatedAt).toLocaleString()} por {ticket.CreatedByName}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-textMuted hover:bg-slaDanger/10 hover:text-slaDanger rounded-xl transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">

                    {/* Left: Details Panel */}
                    <div className="w-full md:w-[320px] bg-white/30 border-r border-borderLight/30 p-5 overflow-y-auto space-y-4">

                        {/* Estado */}
                        <div className="glass p-4 rounded-xl">
                            <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest mb-3 flex items-center gap-2">
                                <ArrowRightLeft className="w-3.5 h-3.5" /> Estado Actual
                            </h3>
                            {canEditStatus ? (
                                <div className="flex items-center gap-2">
                                    <select
                                        value={nuevoEstado}
                                        onChange={(e) => setNuevoEstado(e.target.value)}
                                        disabled={submitting}
                                        className="flex-1 px-3 py-2.5 border border-borderLight rounded-xl text-sm bg-white/60"
                                    >
                                        <option value="Abierto">Abierto</option>
                                        <option value="En Revision">En Revision</option>
                                        <option value="Resuelto">Resuelto</option>
                                        <option value="Cerrado">Cerrado</option>
                                    </select>
                                    <button
                                        onClick={handleStatusChange}
                                        disabled={submitting || nuevoEstado === ticket.Estado}
                                        className="px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold disabled:opacity-40 hover:bg-primary-dark transition-colors"
                                    >
                                        Aplicar
                                    </button>
                                </div>
                            ) : (
                                <span className={`px-3 py-1.5 rounded-full text-xs font-semibold border inline-block ${estadoBadge(ticket.Estado)}`}>
                                    {ticket.Estado}
                                </span>
                            )}
                        </div>

                        {/* Descripcion */}
                        <div className="glass p-4 rounded-xl">
                            <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest mb-3 flex items-center gap-2">
                                <AlertCircle className="w-3.5 h-3.5" /> Descripcion
                            </h3>
                            <p className="text-sm text-textMain whitespace-pre-wrap leading-relaxed">{ticket.Descripcion}</p>
                        </div>

                        {/* Datos especificos */}
                        {ticket.Tipo === 'Externa' && (
                            <div className="glass p-4 rounded-xl">
                                <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Building2 className="w-3.5 h-3.5" /> Cliente
                                </h3>
                                <dl className="space-y-2.5 text-sm">
                                    <div>
                                        <dt className="text-textMuted text-xs">Nombre / Razon Social</dt>
                                        <dd className="font-semibold text-textMain">{ticket.Cliente_Nombre || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted text-xs">Documento</dt>
                                        <dd className="font-semibold text-textMain">{ticket.Cliente_Documento || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted text-xs">Orden Compra</dt>
                                        <dd className="font-semibold text-textMain">{ticket.OrdenCompra || 'N/A'}</dd>
                                    </div>
                                </dl>
                            </div>
                        )}

                        {ticket.Tipo === 'Interna' && (
                            <div className="glass p-4 rounded-xl">
                                <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Factory className="w-3.5 h-3.5" /> Produccion
                                </h3>
                                <dl className="space-y-2.5 text-sm">
                                    <div>
                                        <dt className="text-textMuted text-xs">Area que Detecta</dt>
                                        <dd className="font-semibold text-textMain">{ticket.AreaDetecta || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted text-xs">Lote</dt>
                                        <dd className="font-semibold text-textMain">{ticket.LoteProduccion || 'N/A'}</dd>
                                    </div>
                                </dl>
                            </div>
                        )}
                    </div>

                    {/* Right: Timeline */}
                    <div className="w-full md:flex-1 flex flex-col">
                        <div className="flex-1 overflow-y-auto p-6">
                            <h3 className="text-base font-bold text-textMain flex items-center gap-2 border-b border-borderLight/50 pb-4 mb-6">
                                <MessageSquare className="w-5 h-5 text-primary" /> Historial de Actividad
                            </h3>

                            <div className="space-y-1">
                                {history.map((record, index) => (
                                    <div key={record.Id} className="flex gap-4">
                                        <div className="flex flex-col items-center">
                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold ${actionIcon(record.ActionType)} shadow-sm`}>
                                                {record.UserName?.charAt(0) || 'U'}
                                            </div>
                                            {index !== history.length - 1 && <div className="w-0.5 flex-1 bg-borderLight/60 mt-1"></div>}
                                        </div>
                                        <div className="flex-1 pb-5">
                                            <div className="glass p-4 rounded-xl">
                                                <div className="flex justify-between items-start mb-1.5">
                                                    <span className="font-semibold text-sm text-textMain">{record.UserName}</span>
                                                    <span className="text-[11px] text-textMuted">{new Date(record.CreatedAt).toLocaleString()}</span>
                                                </div>
                                                <span className="text-[11px] font-bold text-primary uppercase tracking-widest mb-1 block">
                                                    {record.ActionType}
                                                </span>
                                                <p className="text-sm text-textMain whitespace-pre-wrap leading-relaxed">{record.Comment}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {history.length === 0 && (
                                    <p className="text-center text-textMuted text-sm py-6">Sin actividad registrada.</p>
                                )}
                            </div>
                        </div>

                        {/* Comment input */}
                        {user.roleId !== 4 && (
                            <div className="p-4 border-t border-borderLight/50 bg-white/30">
                                <form onSubmit={handleAddComment} className="flex gap-3">
                                    <input
                                        type="text"
                                        value={newComment}
                                        onChange={(e) => setNewComment(e.target.value)}
                                        placeholder="Escribe un comentario o actualizacion..."
                                        className="flex-1 px-4 py-3 border border-borderLight rounded-xl text-sm bg-white/60 transition-all"
                                    />
                                    <button
                                        type="submit"
                                        disabled={submitting || !newComment.trim()}
                                        className="bg-gradient-to-r from-primary to-primary-dark text-white px-5 py-3 rounded-xl flex items-center gap-2 transition-all disabled:opacity-40 hover:shadow-lg hover:shadow-primary/25"
                                    >
                                        <Send className="w-4 h-4" />
                                        <span className="text-sm font-semibold hidden sm:inline">Enviar</span>
                                    </button>
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PqrsDetail;
