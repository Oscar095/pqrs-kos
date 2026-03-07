import { useState } from 'react';
import axios from 'axios';
import { X, Send, Building2, Factory } from 'lucide-react';

const API = 'http://localhost:4000/api';

const PqrsForm = ({ onClose, onSuccess }) => {
    const [tipo, setTipo] = useState('Externa');
    const [prioridad, setPrioridad] = useState('Media');
    const [titulo, setTitulo] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [clienteNombre, setClienteNombre] = useState('');
    const [clienteDocumento, setClienteDocumento] = useState('');
    const [ordenCompra, setOrdenCompra] = useState('');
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
            await axios.post(`${API}/pqrs`, payload, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.message || 'Error al crear el ticket');
            setLoading(false);
        }
    };

    const prioridadColors = {
        Baja: 'bg-primary/10 text-primary border-primary/20',
        Media: 'bg-slaWarning/10 text-slaWarning border-slaWarning/20',
        Alta: 'bg-slaDanger/10 text-slaDanger border-slaDanger/20',
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="glass-strong rounded-[20px] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">

                {/* Header */}
                <div className="px-6 py-4 border-b border-borderLight/50 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center">
                            {tipo === 'Interna' ? <Factory className="w-5 h-5 text-secondary" /> : <Building2 className="w-5 h-5 text-secondary" />}
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-textMain">Nuevo Ticket PQRS</h2>
                            <p className="text-xs text-textMuted">Completa la informacion del registro</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-textMuted hover:bg-slaDanger/10 hover:text-slaDanger rounded-xl transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Content */}
                <div className="p-6 overflow-y-auto flex-1">
                    {error && (
                        <div className="mb-4 p-3 bg-slaDanger/10 text-slaDanger rounded-kos text-sm border border-slaDanger/20 font-medium">
                            {error}
                        </div>
                    )}

                    <form id="pqrs-form" onSubmit={handleSubmit} className="space-y-5">

                        {/* Tipo selector */}
                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-2">Tipo de Registro</label>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setTipo('Externa')}
                                    className={`p-3 rounded-xl border-2 text-sm font-semibold transition-all flex items-center gap-2 justify-center ${
                                        tipo === 'Externa'
                                            ? 'border-primary bg-primary/10 text-primary'
                                            : 'border-borderLight text-textMuted hover:border-primary/30'
                                    }`}
                                >
                                    <Building2 className="w-4 h-4" /> Externa (Cliente)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTipo('Interna')}
                                    className={`p-3 rounded-xl border-2 text-sm font-semibold transition-all flex items-center gap-2 justify-center ${
                                        tipo === 'Interna'
                                            ? 'border-primary bg-primary/10 text-primary'
                                            : 'border-borderLight text-textMuted hover:border-primary/30'
                                    }`}
                                >
                                    <Factory className="w-4 h-4" /> Interna (Calidad)
                                </button>
                            </div>
                        </div>

                        {/* Prioridad */}
                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-2">Nivel de Prioridad</label>
                            <div className="grid grid-cols-3 gap-3">
                                {['Baja', 'Media', 'Alta'].map(p => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setPrioridad(p)}
                                        className={`p-2.5 rounded-xl border-2 text-sm font-semibold transition-all ${
                                            prioridad === p
                                                ? `${prioridadColors[p]} border-current`
                                                : 'border-borderLight text-textMuted hover:border-primary/30'
                                        }`}
                                    >
                                        {p}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Titulo */}
                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-2">Titulo del Reporte</label>
                            <input
                                type="text" required
                                value={titulo} onChange={(e) => setTitulo(e.target.value)}
                                placeholder="Ej. Vasos defectuosos en el ultimo lote"
                                className="w-full px-4 py-3 border border-borderLight rounded-kos bg-white/60 text-sm transition-all"
                            />
                        </div>

                        {/* Descripcion */}
                        <div>
                            <label className="block text-sm font-semibold text-textMain mb-2">Descripcion Detallada</label>
                            <textarea
                                required rows="3"
                                value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
                                placeholder="Describe que ocurrio, donde y por que se realiza este registro..."
                                className="w-full px-4 py-3 border border-borderLight rounded-kos bg-white/60 text-sm transition-all resize-none"
                            />
                        </div>

                        <div className="border-t border-borderLight/50 pt-5">
                            {/* Campos condicionales */}
                            {tipo === 'Externa' ? (
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
                                        <Building2 className="w-3.5 h-3.5" /> Informacion del Cliente
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-textMain mb-1">Nombre / Razon Social</label>
                                            <input
                                                type="text" required
                                                value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)}
                                                className="w-full px-4 py-2.5 border border-borderLight rounded-kos bg-white/60 text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-textMain mb-1">Documento / NIT</label>
                                            <input
                                                type="text"
                                                value={clienteDocumento} onChange={(e) => setClienteDocumento(e.target.value)}
                                                className="w-full px-4 py-2.5 border border-borderLight rounded-kos bg-white/60 text-sm"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-medium text-textMain mb-1">N&ordm; Orden de Compra (Opcional)</label>
                                            <input
                                                type="text"
                                                value={ordenCompra} onChange={(e) => setOrdenCompra(e.target.value)}
                                                className="w-full px-4 py-2.5 border border-borderLight rounded-kos bg-white/60 text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-textMuted uppercase tracking-widest flex items-center gap-2">
                                        <Factory className="w-3.5 h-3.5" /> Informacion de Produccion
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-textMain mb-1">Lote de Produccion</label>
                                            <input
                                                type="text"
                                                value={loteProduccion} onChange={(e) => setLoteProduccion(e.target.value)}
                                                placeholder="Ej. L-2053A"
                                                className="w-full px-4 py-2.5 border border-borderLight rounded-kos bg-white/60 text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-textMain mb-1">Area que Detecta</label>
                                            <input
                                                type="text" required
                                                value={areaDetecta} onChange={(e) => setAreaDetecta(e.target.value)}
                                                placeholder="Ej. Bodega, Impresion, Empaque"
                                                className="w-full px-4 py-2.5 border border-borderLight rounded-kos bg-white/60 text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </form>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-borderLight/50 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 font-medium text-textMuted hover:bg-gray-100 rounded-xl transition-colors text-sm"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        form="pqrs-form"
                        disabled={loading}
                        className="px-6 py-2.5 bg-gradient-to-r from-secondary to-secondary-dark text-white font-semibold rounded-xl transition-all flex items-center gap-2 disabled:opacity-70 hover:shadow-lg hover:shadow-secondary/25 text-sm"
                    >
                        {loading ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                Guardando...
                            </>
                        ) : (
                            <>
                                Crear Registro
                                <Send className="w-4 h-4" />
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PqrsForm;
