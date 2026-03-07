import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    LogOut, LayoutDashboard, FileText, AlertTriangle, CheckCircle, Clock, Search, Plus
} from 'lucide-react';

import PqrsForm from './PqrsForm';
import PqrsDetail from './PqrsDetail';

const Dashboard = ({ user, onLogout }) => {
    const [activeTab, setActiveTab] = useState('list');
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [selectedTicketId, setSelectedTicketId] = useState(null);

    useEffect(() => {
        fetchTickets();
    }, [activeTab]);

    const fetchTickets = async () => {
        try {
            setLoading(true);
            const res = await axios.get('http://localhost:4000/api/pqrs', {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            setTickets(res.data);
        } catch (err) {
            console.error(err);
            if (err.response?.status === 401) onLogout();
        } finally {
            setLoading(false);
        }
    };

    const getSlaColor = (prioridad, estado) => {
        if (estado === 'Cerrado' || estado === 'Resuelto') return 'bg-slaSafe text-white';
        if (prioridad === 'Alta') return 'bg-slaDanger text-white animate-pulse';
        if (prioridad === 'Media') return 'bg-slaWarning text-white';
        return 'bg-secondary text-white';
    };

    return (
        <div className="min-h-screen bg-bgLight flex">
            {/* Sidebar */}
            <aside className="w-64 bg-primary text-white flex flex-col transition-all duration-300">
                <div className="p-6 border-b border-white/10">
                    <h2 className="text-2xl font-bold tracking-tight">Portal PQRS</h2>
                </div>

                <nav className="flex-1 py-4">
                    <button
                        onClick={() => setActiveTab('dashboard')}
                        className={`w-full flex items-center px-6 py-3 text-sm transition-colors ${activeTab === 'dashboard' ? 'bg-white/10 border-r-4 border-secondary' : 'hover:bg-white/5'}`}
                    >
                        <LayoutDashboard className="w-5 h-5 mr-3" /> Dashboard
                    </button>
                    <button
                        onClick={() => setActiveTab('list')}
                        className={`w-full flex items-center px-6 py-3 text-sm transition-colors ${activeTab === 'list' ? 'bg-white/10 border-r-4 border-secondary' : 'hover:bg-white/5'}`}
                    >
                        <FileText className="w-5 h-5 mr-3" /> Gestionar PQRS
                    </button>
                </nav>

                <div className="p-4 border-t border-white/10">
                    <div className="flex items-center mb-4">
                        <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center font-bold text-sm">
                            {user.name.charAt(0)}
                        </div>
                        <div className="ml-3 overflow-hidden">
                            <p className="text-sm font-medium truncate">{user.name}</p>
                            <p className="text-xs text-secondary truncate">{user.roleName}</p>
                        </div>
                    </div>
                    <button
                        onClick={onLogout}
                        className="w-full flex items-center justify-center px-4 py-2 bg-white/10 hover:bg-white/20 rounded text-sm transition-colors"
                    >
                        <LogOut className="w-4 h-4 mr-2" /> Salir
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col overflow-hidden">
                {/* Top Header */}
                <header className="bg-white border-b border-borderLight h-16 flex items-center justify-between px-8">
                    <h1 className="text-xl font-semibold text-textMain capitalize">
                        {activeTab === 'dashboard' ? 'Visión General' : 'Listado de PQRS'}
                    </h1>

                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 transform -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Buscar ticket..."
                                className="pl-9 pr-4 py-2 bg-bgLight rounded-full text-sm border border-transparent focus:border-secondary focus:outline-none focus:bg-white transition-colors"
                                disabled // Placeholder until implement basic filtering
                            />
                        </div>
                    </div>
                </header>

                {/* Content Area */}
                <div className="flex-1 overflow-auto p-8">
                    {activeTab === 'dashboard' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                            <div className="bg-white rounded-xl p-6 card-shadow border-t-4 border-slaWarning hover:-translate-y-1 transition-transform">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="text-sm text-textMuted font-medium">En Revisión</p>
                                        <h3 className="text-3xl font-bold text-textMain mt-2">
                                            {tickets.filter(t => t.Estado === 'En Revisión').length}
                                        </h3>
                                    </div>
                                    <Clock className="w-8 h-8 text-slaWarning opacity-80" />
                                </div>
                            </div>

                            <div className="bg-white rounded-xl p-6 card-shadow border-t-4 border-slaDanger hover:-translate-y-1 transition-transform">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="text-sm text-textMuted font-medium">Prioridad Alta</p>
                                        <h3 className="text-3xl font-bold text-textMain mt-2">
                                            {tickets.filter(t => t.Prioridad === 'Alta' && t.Estado !== 'Cerrado').length}
                                        </h3>
                                    </div>
                                    <AlertTriangle className="w-8 h-8 text-slaDanger opacity-80" />
                                </div>
                            </div>

                            <div className="bg-white rounded-xl p-6 card-shadow border-t-4 border-slaSafe hover:-translate-y-1 transition-transform">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="text-sm text-textMuted font-medium">Resueltos (Últ. 7 días)</p>
                                        <h3 className="text-3xl font-bold text-textMain mt-2">
                                            {tickets.filter(t => t.Estado === 'Resuelto' || t.Estado === 'Cerrado').length}
                                        </h3>
                                    </div>
                                    <CheckCircle className="w-8 h-8 text-slaSafe opacity-80" />
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'list' && (
                        <div className="bg-white rounded-xl card-shadow overflow-hidden">
                            <div className="p-4 border-b border-borderLight flex justify-between items-center bg-gray-50">
                                <h3 className="font-semibold text-textMain">Registros Recientes</h3>
                                {user.roleId !== 4 && (
                                    <button onClick={() => setShowForm(true)} className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-opacity-90 transition-colors flex items-center">
                                        <Plus className="w-4 h-4 mr-2" /> Nueva PQRS
                                    </button>
                                )}
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse cursor-default">
                                    <thead>
                                        <tr className="bg-white border-b border-borderLight text-xs uppercase tracking-wider text-textMuted">
                                            <th className="p-4 font-semibold">ID</th>
                                            <th className="p-4 font-semibold">Tipo</th>
                                            <th className="p-4 font-semibold">Título</th>
                                            <th className="p-4 font-semibold">Estado</th>
                                            <th className="p-4 font-semibold">Prioridad</th>
                                            <th className="p-4 font-semibold">Fecha</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan="6" className="p-8 text-center text-textMuted">Cargando...</td></tr>
                                        ) : tickets.length === 0 ? (
                                            <tr><td colSpan="6" className="p-8 text-center text-textMuted">No hay registros encontrados.</td></tr>
                                        ) : (
                                            tickets.map(ticket => (
                                                <tr key={ticket.Id} onClick={() => setSelectedTicketId(ticket.Id)} className="border-b border-borderLight hover:bg-gray-50 transition-colors cursor-pointer">
                                                    <td className="p-4 text-sm font-medium text-textMain">#{ticket.Id}</td>
                                                    <td className="p-4">
                                                        <span className={`px-2 py-1 rounded text-xs font-semibold ${ticket.Tipo === 'Interna' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                                                            {ticket.Tipo}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-sm text-textMain max-w-xs truncate" title={ticket.Titulo}>
                                                        {ticket.Titulo}
                                                    </td>
                                                    <td className="p-4">
                                                        <span className={`px-2 py-1 rounded-full text-xs font-medium border ${ticket.Estado === 'Abierto' ? 'border-gray-300 text-gray-700 bg-gray-50' :
                                                            ticket.Estado === 'En Revisión' ? 'border-yellow-300 text-yellow-700 bg-yellow-50' :
                                                                ticket.Estado === 'Resuelto' ? 'border-green-300 text-green-700 bg-green-50' :
                                                                    'border-blue-300 text-blue-700 bg-blue-50'
                                                            }`}>
                                                            {ticket.Estado}
                                                        </span>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="flex items-center">
                                                            <div className={`w-2 h-2 rounded-full mr-2 ${getSlaColor(ticket.Prioridad, ticket.Estado)}`}></div>
                                                            <span className="text-xs font-medium text-textMain">{ticket.Prioridad}</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-sm text-textMuted">
                                                        {new Date(ticket.CreatedAt).toLocaleDateString()}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* Modals */}
            {showForm && (
                <PqrsForm
                    onClose={() => setShowForm(false)}
                    onSuccess={() => { setShowForm(false); fetchTickets(); }}
                />
            )}

            {selectedTicketId && (
                <PqrsDetail
                    ticketId={selectedTicketId}
                    user={user}
                    onClose={() => setSelectedTicketId(null)}
                    onUpdate={fetchTickets}
                />
            )}
        </div>
    );
};

export default Dashboard;
