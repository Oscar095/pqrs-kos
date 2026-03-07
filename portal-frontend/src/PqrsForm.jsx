import React, { useState } from 'react';
import axios from 'axios';
import { X, Send } from 'lucide-react';

const PqrsForm = ({ onClose, onSuccess }) => {
    const [tipo, setTipo] = useState('Externa');
    const [prioridad, setPrioridad] = useState('Media');
    const [titulo, setTitulo] = useState('');
    const [descripcion, setDescripcion] = useState('');

    // Campos Externos
    const [clienteNombre, setClienteNombre] = useState('');
    const [clienteDocumento, setClienteDocumento] = useState('');
    const [ordenCompra, setOrdenCompra] = useState('');

    // Campos Internos
    const [loteProduccion, setLoteProduccion] = useState('');
    const [areaDetecta, setAreaDetecta] = useState('');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        const payload = {
            Tipo: tipo,
            Prioridad: prioridad,
            Titulo: titulo,
            Descripcion: descripcion,
            ...(tipo === 'Externa' && {
                Cliente_Nombre: clienteNombre,
                Cliente_Documento: clienteDocumento,
                OrdenCompra: ordenCompra
            }),
            ...(tipo === 'Interna' && {
                LoteProduccion: loteProduccion,
                AreaDetecta: areaDetecta
            })
        };

        try {
            await axios.post('http://localhost:4000/api/pqrs', payload, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.message || 'Error al crear el ticket');
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden ring-1 ring-black/5">

                {/* Header Modals */}
                <div className="px-6 py-4 border-b border-borderLight flex justify-between items-center bg-gray-50/50">
                    <h2 className="text-xl font-bold text-primary flex items-center gap-2">
                        Nuevo Ticket PQRS
                        <span className={`px-2 py-0.5 rounded text-xs ml-2 font-semibold ${tipo === 'Interna' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                            {tipo}
                        </span>
                    </h2>
                    <button onClick={onClose} className="p-2 text-textMuted hover:bg-gray-200 rounded-full transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Content Scrollable */}
                <div className="p-6 overflow-y-auto flex-1">
                    {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm border border-red-200">{error}</div>}

                    <form id="pqrs-form" onSubmit={handleSubmit} className="space-y-6">

                        {/* Tipo y Prioridad */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-textMain mb-1">Tipo de Registro</label>
                                <select
                                    value={tipo}
                                    onChange={(e) => setTipo(e.target.value)}
                                    className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                                >
                                    <option value="Externa">Externa (Cliente)</option>
                                    <option value="Interna">Interna (Calidad/Planta)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-textMain mb-1">Nivel de Prioridad</label>
                                <select
                                    value={prioridad}
                                    onChange={(e) => setPrioridad(e.target.value)}
                                    className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                                >
                                    <option value="Baja">Baja (Informativo)</option>
                                    <option value="Media">Media (Normal)</option>
                                    <option value="Alta">Alta (Urgente / Crítico)</option>
                                </select>
                            </div>
                        </div>

                        {/* Titulo y Descripcion */}
                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-1">Título del Reporte</label>
                            <input
                                type="text" required
                                value={titulo} onChange={(e) => setTitulo(e.target.value)}
                                placeholder="Ej. Vasos defectuosos en el último lote"
                                className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-1">Descripción Detallada</label>
                            <textarea
                                required rows="3"
                                value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
                                placeholder="Describe qué ocurrió, dónde y por qué se está realizando este registro..."
                                className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none resize-none"
                            />
                        </div>

                        <hr className="border-borderLight" />

                        {/* Campos condicionales según tipo */}
                        {tipo === 'Externa' ? (
                            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                                <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider">Información del Cliente</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-textMain mb-1">Nombre Completo / Razón Social</label>
                                        <input
                                            type="text" required
                                            value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)}
                                            className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-textMain mb-1">Documento / NIT</label>
                                        <input
                                            type="text"
                                            value={clienteDocumento} onChange={(e) => setClienteDocumento(e.target.value)}
                                            className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary outline-none"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-textMain mb-1">Nº Orden de Compra (Opcional)</label>
                                        <input
                                            type="text"
                                            value={ordenCompra} onChange={(e) => setOrdenCompra(e.target.value)}
                                            className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary outline-none"
                                        />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                                <h3 className="text-sm font-bold text-textMuted uppercase tracking-wider">Información de Producción</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-textMain mb-1">Lote de Producción (Opcional)</label>
                                        <input
                                            type="text"
                                            value={loteProduccion} onChange={(e) => setLoteProduccion(e.target.value)}
                                            placeholder="Ej. L-2053A"
                                            className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-textMain mb-1">Área que Detecta</label>
                                        <input
                                            type="text" required
                                            value={areaDetecta} onChange={(e) => setAreaDetecta(e.target.value)}
                                            placeholder="Ej. Bodega, Impresión, Empaque"
                                            className="w-full px-3 py-2 border border-borderLight rounded-lg focus:ring-2 focus:ring-primary outline-none"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </form>
                </div>

                {/* Footer actions */}
                <div className="px-6 py-4 border-t border-borderLight bg-gray-50 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 font-medium text-textMuted hover:bg-gray-200 rounded-lg transition-colors"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        form="pqrs-form"
                        disabled={loading}
                        className="px-5 py-2 bg-secondary hover:bg-orange-600 text-white font-medium rounded-lg transition-colors flex items-center gap-2 disabled:opacity-70"
                    >
                        {loading ? 'Guardando...' : 'Crear Registro'}
                        {!loading && <Send className="w-4 h-4" />}
                    </button>
                </div>

            </div>
        </div>
    );
};

export default PqrsForm;
