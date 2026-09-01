import { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Loader2, ChevronDown, Plus } from 'lucide-react';

// Normaliza para comparar: sin tildes, sin mayusculas y con los espacios
// colapsados. La base de clientes trae nombres con doble espacio y con tildes
// inconsistentes ("COMPANIA" / "COMPANIA" con y sin acento), que de otro modo
// no se encuentran al escribirlos de la forma natural.
const fold = (s) => (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const SearchableSelect = ({
    options = [],
    value,
    onChange,
    placeholder = 'Buscar...',
    disabled = false,
    required = false,
    loading = false,
    loadingText = 'Cargando...',
    // Permite usar un valor que no figura en la lista. Sirve para clientes que
    // SIESA todavia no reporta: el reclamo no puede quedar bloqueado por eso.
    allowCustom = false,
    customLabel = 'Agregar',
}) => {
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const containerRef = useRef(null);
    const listRef = useRef(null);
    const inputRef = useRef(null);

    const normalized = useMemo(() =>
        options.map(opt =>
            typeof opt === 'string'
                ? { label: opt, value: opt }
                : { label: opt.Cliente || opt.razon_social || opt.label || '', value: opt.Cliente || opt.razon_social || opt.value || '' }
        ),
    [options]);

    // Cada palabra escrita debe aparecer en el nombre, en cualquier orden:
    // "distribuciones ltda" encuentra "FC DISTRIBUCIONES  LTDA".
    const filtered = useMemo(() => {
        const words = fold(query).split(' ').filter(Boolean);
        if (!words.length) return normalized;
        return normalized.filter(opt => {
            const label = fold(opt.label);
            return words.every(w => label.includes(w));
        });
    }, [normalized, query]);

    // El indice resaltado se acota al tamano de la lista visible
    const safeIdx = filtered.length ? Math.min(highlightIdx, filtered.length - 1) : 0;

    const escrito = query.trim();
    const puedeAgregar = allowCustom && escrito.length > 1 &&
        !normalized.some(o => fold(o.label) === fold(escrito));

    // Close on outside click/touch
    useEffect(() => {
        const handler = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', handler);
        document.addEventListener('touchstart', handler);
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, []);

    // Scroll highlighted item into view
    useEffect(() => {
        if (!listRef.current) return;
        // La opcion "Agregar" ocupa la primera fila cuando esta visible, asi que
        // el indice de la lista no coincide con el del DOM.
        const item = listRef.current.children[safeIdx + (puedeAgregar ? 1 : 0)];
        if (item) item.scrollIntoView({ block: 'nearest' });
    }, [safeIdx, puedeAgregar]);

    const selectOption = (opt) => {
        onChange(opt.value);
        setIsOpen(false);
        setQuery('');
    };

    const onKeyDown = (e) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter') {
                e.preventDefault();
                setIsOpen(true);
            }
            return;
        }
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setHighlightIdx(i => (i + 1) % filtered.length);
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightIdx(i => (i - 1 + filtered.length) % filtered.length);
                break;
            case 'Enter':
                e.preventDefault();
                if (filtered[safeIdx]) selectOption(filtered[safeIdx]);
                else if (puedeAgregar) selectOption({ label: escrito, value: escrito });
                break;
            case 'Escape':
                e.preventDefault();
                setIsOpen(false);
                setQuery('');
                break;
        }
    };

    // Resalta cada palabra buscada, no solo la frase completa
    const highlightMatch = (text, q) => {
        const words = q.trim().split(/\s+/).filter(Boolean);
        if (!words.length) return text;
        const escaped = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const partes = text.split(new RegExp(`(${escaped.join('|')})`, 'gi'));
        return partes.map((parte, i) =>
            escaped.some(w => new RegExp(`^${w}$`, 'i').test(parte))
                ? <span key={i} className="bg-primary/30 text-white rounded-sm px-0.5">{parte}</span>
                : <span key={i}>{parte}</span>
        );
    };

    // El valor puede ser un Id (p. ej. el item), asi que se muestra su etiqueta
    const selectedLabel = normalized.find(o => o.value === value)?.label ?? (value || '');
    const displayValue = isOpen ? query : selectedLabel;
    const inputCls = "w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all";

    return (
        <div ref={containerRef} className="relative">
            {/* Hidden input for form validation */}
            {required && (
                <input
                    type="text"
                    required
                    value={value || ''}
                    onChange={() => {}}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                />
            )}

            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={displayValue}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setHighlightIdx(0);
                        if (!isOpen) setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={onKeyDown}
                    placeholder={loading ? loadingText : placeholder}
                    disabled={disabled || loading}
                    className={`${inputCls} pr-10 dark-field-bg ${!value && !isOpen ? 'text-textDim' : ''}`}
                    autoComplete="off"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    {loading
                        ? <Loader2 className="w-4 h-4 animate-spin text-textDim" />
                        : <ChevronDown className={`w-4 h-4 text-textDim transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    }
                </div>
            </div>

            {isOpen && !loading && (
                <ul
                    ref={listRef}
                    className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto rounded-xl border border-white/10 shadow-lg dark-field-bg"
                >
                    {puedeAgregar && (
                        <li
                            onMouseDown={(e) => { e.preventDefault(); selectOption({ label: escrito, value: escrito }); }}
                            className="px-4 py-2.5 text-sm cursor-pointer flex items-center gap-2 text-primary hover:bg-primary/10 border-b border-white/10 font-semibold"
                        >
                            <Plus className="w-4 h-4 flex-shrink-0" />
                            <span className="truncate">{customLabel} &quot;{escrito}&quot;</span>
                        </li>
                    )}
                    {filtered.length === 0 && !puedeAgregar ? (
                        <li className="px-4 py-3 text-textDim text-sm flex items-center gap-2">
                            <Search className="w-4 h-4" />
                            Sin resultados para "{query}"
                        </li>
                    ) : (
                        filtered.map((opt, idx) => (
                            <li
                                key={opt.value}
                                onMouseDown={(e) => { e.preventDefault(); selectOption(opt); }}
                                className={`px-4 py-2.5 text-sm cursor-pointer transition-colors ${
                                    idx === safeIdx
                                        ? 'bg-primary/15 text-white'
                                        : 'text-textMuted hover:bg-white/5'
                                } ${opt.value === value ? 'border-l-2 border-primary' : ''}`}
                            >
                                {highlightMatch(opt.label, query)}
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
};

export default SearchableSelect;
