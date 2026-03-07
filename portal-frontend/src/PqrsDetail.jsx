import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Send, Clock, User, MessageSquare, AlertCircle } from 'lucide-react';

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
            const res = await axios.get(`http://localhost:4000/api/pqrs/${ticketId}`, {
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
            await axios.post(`http://localhost:4000/api/pqrs/${ticketId}/comment`,
                { Comment: newComment },
                { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
            );
            setNewComment('');
            fetchDetail(); // Recargar historial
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
            await axios.put(`http://localhost:4000/api/pqrs/${ticketId}/status`,
                { Estado: nuevoEstado },
                { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
            );
            fetchDetail();
            if (onUpdate) onUpdate(); // Refrescar lista principal
        } catch (err) {
            console.error(err);
            alert('Error al cambiar estado');
            setNuevoEstado(ticket.Estado); // Revertir select
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <div className="bg-white p-6 rounded-xl shadow-xl flex items-center gap-3">
                    <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <p className="font-medium text-textMain">Cargando detalles...</p>
                </div>
            </div>
        );
    }

    if (error || !ticket) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <div className="bg-white p-6 rounded-xl shadow-xl">
                    <p className="text-slaDanger">{error || 'Ticket no encontrado'}</p>
                    <button onClick={onClose} className="mt-4 px-4 py-2 bg-gray-200 rounded">Cerrar</button>
                </div>
            </div>
        );
    }

    const getSlaColor = (prioridad, estado) => {
        if (estado === 'Cerrado' || estado === 'Resuelto') return 'bg-slaSafe text-white';
        if (prioridad === 'Alta') return 'bg-slaDanger text-white';
        if (prioridad === 'Media') return 'bg-slaWarning text-white';
        return 'bg-secondary text-white';
    };

    const canEditStatus = [1, 2, 3].includes(user.roleId); // Admin, Gestor Externo, Gestor Interno

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden ring-1 ring-black/5">

                {/* Header */}
                <div className="px-6 py-4 border-b border-borderLight flex justify-between items-start bg-gray-50/50">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <h2 className="text-2xl font-bold text-textMain">#{ticket.Id} - {ticket.Titulo}</h2>
                            <span className={`px-2 py-0.5 rounded text-xs font-semibold ${ticket.Tipo === 'Interna' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                                {ticket.Tipo}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getSlaColor(ticket.Prioridad, ticket.Estado)}`}>
                                {ticket.Prioridad}
                            </span>
                        </div>
                        <p className="text-sm text-textMuted flex items-center gap-1">
                            <Clock className="w-4 h-4" /> Creado el {new Date(ticket.CreatedAt).toLocaleString()} por {ticket.CreatedByName}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 text-textMuted hover:bg-gray-200 rounded-full transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content Layout */}
                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">

                    {/* Col 1: Details */}
                    <div className="w-full md:w-1/3 bg-gray-50 border-r border-borderLight p-6 overflow-y-auto">
                        <div className="mb-6">
                            <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider mb-2">Estado Actual</h3>
                            {canEditStatus ? (
                                <div className="flex items-center gap-2">
                                    <select
                                        value={nuevoEstado}
                                        onChange={(e) => setNuevoEstado(e.target.value)}
                                        disabled={submitting}
                                        className="flex-1 px-3 py-2 border border-borderLight rounded-lg text-sm focus:ring-2 focus:ring-primary outline-none"
                                    >
                                        <option value="Abierto">Abierto</option>
                                        <option value="En Revisión">En Revisión</option>
                                        <option value="Resuelto">Resuelto</option>
                                        <option value="Cerrado">Cerrado</option>
                                    </select>
                                    <button
                                        onClick={handleStatusChange}
                                        disabled={submitting || nuevoEstado === ticket.Estado}
                                        className="px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-opacity-90"
                                    >
                                        Actualizar
                                    </button>
                                </div>
                            ) : (
                                <span className="px-3 py-1 bg-white border border-borderLight rounded-lg inline-block font-medium">
                                    {ticket.Estado}
                                </span>
                            )}
                        </div>

                        <div className="mb-6 bg-white p-4 rounded-xl border border-borderLight">
                            <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider mb-3 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4" /> Descripción
                            </h3>
                            <p className="text-sm text-textMain whitespace-pre-wrap">{ticket.Descripcion}</p>
                        </div>

                        {ticket.Tipo === 'Externa' && (
                            <div className="mb-6 bg-white p-4 rounded-xl border border-borderLight">
                                <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider mb-3 flex items-center gap-2">
                                    <User className="w-4 h-4" /> Cliente
                                </h3>
                                <dl className="space-y-2 text-sm">
                                    <div>
                                        <dt className="text-textMuted">Nombre/Razón Social</dt>
                                        <dd className="font-medium">{ticket.Cliente_Nombre || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted">Documento</dt>
                                        <dd className="font-medium">{ticket.Cliente_Documento || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted">Orden Compra</dt>
                                        <dd className="font-medium">{ticket.OrdenCompra || 'N/A'}</dd>
                                    </div>
                                </dl>
                            </div>
                        )}

                        {ticket.Tipo === 'Interna' && (
                            <div className="mb-6 bg-white p-4 rounded-xl border border-borderLight">
                                <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider mb-3">Producción</h3>
                                <dl className="space-y-2 text-sm">
                                    <div>
                                        <dt className="text-textMuted">Área que Detecta</dt>
                                        <dd className="font-medium">{ticket.AreaDetecta || 'N/A'}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-textMuted">Lote</dt>
                                        <dd className="font-medium">{ticket.LoteProduccion || 'N/A'}</dd>
                                    </div>
                                </dl>
                            </div>
                        )}
                    </div>

                    {/* Col 2: History Trace */}
                    <div className="w-full md:w-2/3 flex flex-col bg-white">

                        <div className="flex-1 overflow-y-auto p-6 space-y-6">
                            <h3 className="text-lg font-bold text-textMain flex items-center gap-2 border-b border-borderLight pb-4">
                                <MessageSquare className="w-5 h-5 text-primary" /> Historial de Actividad
                            </h3>

                            <div className="space-y-4">
                                {history.map((record, index) => (
                                    <div key={record.Id} className="flex gap-4">
                                        <div className="flex flex-col items-center">
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ${record.ActionType === 'Creación' ? 'bg-secondary' : record.ActionType === 'Cambio de Estado' ? 'bg-blue-500' : 'bg-gray-400'}`}>
                                                {record.UserName?.charAt(0) || 'U'}
                                            </div>
                                            {index !== history.length - 1 && <div className="w-0.5 h-full bg-borderLight mt-2"></div>}
                                        </div>
                                        <div className="flex-1 pb-4">
                                            <div className="bg-gray-50 border border-borderLight rounded-lg p-4">
                                                <div className="flex justify-between items-start mb-2">
                                                    <span className="font-semibold text-sm text-textMain">{record.UserName}</span>
                                                    <span className="text-xs text-textMuted">{new Date(record.CreatedAt).toLocaleString()}</span>
                                                </div>
                                                <span className="text-xs font-semibold text-primary uppercase tracking-wider mb-1 block">
                                                    {record.ActionType}
                                                </span>
                                                <p className="text-sm text-textMain whitespace-pre-wrap">{record.Comment}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Comment Box */}
                        {user.roleId !== 4 && (
                            <div className="p-4 bg-gray-50 border-t border-borderLight">
                                <form onSubmit={handleAddComment} className="flex gap-3">
                                    <input
                                        type="text"
                                        value={newComment}
                                        onChange={(e) => setNewComment(e.target.value)}
                                        placeholder="Escribe un comentario o actualización..."
                                        className="flex-1 px-4 py-2 border border-borderLight rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                                    />
                                    <button
                                        type="submit"
                                        disabled={submitting || !newComment.trim()}
                                        className="bg-primary hover:bg-opacity-90 text-white p-2 px-4 rounded-full flex items-center justify-center transition-colors disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4 mr-2" />
                                        <span className="text-sm font-medium">Enviar</span>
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
