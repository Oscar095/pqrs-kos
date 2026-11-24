import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw, Download } from 'lucide-react';

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const STEP = 0.5;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Visor de imagenes a pantalla completa.
// images: [{ url, name, downloadPath? }] — downloadPath: ruta /api/... que
//   entrega el archivo desde el portal (para descargarlo con su nombre).  ·  index: la que se abre  ·  onClose()
// - Flechas (botones, teclado ← → o deslizar en el celular) para pasar de foto.
// - Zoom con los botones +/-, la rueda del mouse o doble clic; con zoom se
//   arrastra la imagen para recorrerla. Al cambiar de foto el zoom se reinicia.
// OJO: en este portal "white" de Tailwind es el color de texto del tema (casi
// negro en modo claro); el visor siempre es oscuro, asi que usa colores fijos.
const ImageLightbox = ({ images, index: initialIndex = 0, onClose }) => {
    const [index, setIndex] = useState(initialIndex);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const drag = useRef(null);
    const [dragging, setDragging] = useState(false);
    const touch = useRef(null);
    const total = images.length;
    const current = images[index];

    const [downloading, setDownloading] = useState(false);

    // Descarga la foto actual con su nombre original. Se baja como blob desde
    // el portal (mismo dominio) porque el atributo download no funciona con la
    // URL de Azure; si algo falla, se abre la imagen en otra pestaña.
    const download = async () => {
        const img = images[index];
        if (!img) return;
        setDownloading(true);
        try {
            const res = await fetch(img.downloadPath || img.url, img.downloadPath
                ? { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
                : undefined);
            if (!res.ok) throw new Error(res.status);
            const blobUrl = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = img.name || 'imagen';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch {
            window.open(img.url, '_blank', 'noopener');
        } finally {
            setDownloading(false);
        }
    };

    const resetView = useCallback(() => { setZoom(1); setOffset({ x: 0, y: 0 }); }, []);

    const go = useCallback((delta) => {
        if (total < 2) return;
        setIndex(i => (i + delta + total) % total);
        resetView();
    }, [total, resetView]);

    const changeZoom = useCallback((delta) => {
        setZoom(z => {
            const next = clamp(Math.round((z + delta) * 10) / 10, MIN_ZOOM, MAX_ZOOM);
            if (next === 1) setOffset({ x: 0, y: 0 });
            return next;
        });
    }, []);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowRight') go(1);
            else if (e.key === 'ArrowLeft') go(-1);
            else if (e.key === '+' || e.key === '=') changeZoom(STEP);
            else if (e.key === '-') changeZoom(-STEP);
            else if (e.key === '0') resetView();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [go, changeZoom, resetView, onClose]);

    if (!current) return null;

    const onWheel = (e) => changeZoom(e.deltaY < 0 ? STEP / 2 : -STEP / 2);

    const onMouseDown = (e) => {
        if (zoom === 1) return;
        e.preventDefault();
        drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
        setDragging(true);
    };
    const onMouseMove = (e) => {
        if (!drag.current) return;
        setOffset({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
    };
    const endDrag = () => { drag.current = null; setDragging(false); };

    // Celular: un dedo sin zoom = deslizar para cambiar de foto; con zoom = mover.
    const onTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        touch.current = { startX: t.clientX, startY: t.clientY, ox: offset.x, oy: offset.y };
    };
    const onTouchMove = (e) => {
        if (!touch.current || zoom === 1 || e.touches.length !== 1) return;
        const t = e.touches[0];
        setOffset({ x: touch.current.ox + t.clientX - touch.current.startX, y: touch.current.oy + t.clientY - touch.current.startY });
    };
    const onTouchEnd = (e) => {
        if (touch.current && zoom === 1) {
            const dx = e.changedTouches[0].clientX - touch.current.startX;
            const dy = e.changedTouches[0].clientY - touch.current.startY;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        }
        touch.current = null;
    };

    const btn = 'p-2 text-[#ffffffcc] hover:text-[#ffffff] bg-[#ffffff26] hover:bg-[#ffffff40] rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed';

    // Se monta en <body>: si quedara dentro de la ventana del ticket (que usa
    // backdrop-filter), el "fixed" se mediria contra esa ventana y no contra la
    // pantalla, y la barra de arriba con los botones quedaba recortada.
    return createPortal(
        <div
            className="fixed inset-0 z-[200] flex flex-col bg-black/90 backdrop-blur-sm select-none"
            onClick={onClose}
        >
            {/* Barra superior */}
            <div className="flex items-center justify-between gap-2 p-3 sm:p-4 flex-shrink-0" onClick={e => e.stopPropagation()}>
                <div className="min-w-0 text-[#ffffffcc] text-xs sm:text-sm">
                    {total > 1 && <span className="font-semibold mr-2">{index + 1} / {total}</span>}
                    <span className="text-[#ffffff99] truncate hidden sm:inline">{current.name}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button className={btn} onClick={() => changeZoom(-STEP)} disabled={zoom <= MIN_ZOOM} title="Alejar (-)">
                        <ZoomOut className="w-5 h-5" />
                    </button>
                    <span className="text-[#ffffffcc] text-xs w-11 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
                    <button className={btn} onClick={() => changeZoom(STEP)} disabled={zoom >= MAX_ZOOM} title="Acercar (+)">
                        <ZoomIn className="w-5 h-5" />
                    </button>
                    <button className={btn} onClick={resetView} disabled={zoom === 1} title="Tamaño original (0)">
                        <RotateCcw className="w-5 h-5" />
                    </button>
                    <button className={`${btn} ml-2`} onClick={download} disabled={downloading} title="Descargar imagen">
                        <Download className={`w-5 h-5 ${downloading ? 'animate-pulse' : ''}`} />
                    </button>
                    <button className={btn} onClick={onClose} title="Cerrar (Esc)">
                        <X className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Imagen */}
            <div
                className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden px-2 sm:px-16 pb-4"
                onWheel={onWheel}
                onMouseMove={onMouseMove}
                onMouseUp={endDrag}
                onMouseLeave={endDrag}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
            >
                {current.mimeType?.startsWith('video/') ? (
                    <video
                        key={current.url}
                        src={current.url}
                        controls
                        autoPlay
                        playsInline
                        onClick={e => e.stopPropagation()}
                        className="max-w-full max-h-full rounded-xl shadow-2xl bg-black"
                    />
                ) : (
                <img
                    key={current.url}
                    src={current.url}
                    alt={current.name || 'Imagen'}
                    draggable={false}
                    onClick={e => e.stopPropagation()}
                    onMouseDown={onMouseDown}
                    onDoubleClick={() => (zoom === 1 ? setZoom(2) : resetView())}
                    className={`max-w-full max-h-full object-contain rounded-xl shadow-2xl ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'} ${dragging ? '' : 'transition-transform duration-150'}`}
                    style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
                />
                )}

                {total > 1 && (
                    <>
                        <button
                            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2 sm:p-3 text-[#ffffff] bg-[#00000080] hover:bg-[#000000b3] border border-[#ffffff40] shadow-lg rounded-full transition-colors"
                            onClick={e => { e.stopPropagation(); go(-1); }}
                            title="Anterior (←)"
                        >
                            <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
                        </button>
                        <button
                            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2 sm:p-3 text-[#ffffff] bg-[#00000080] hover:bg-[#000000b3] border border-[#ffffff40] shadow-lg rounded-full transition-colors"
                            onClick={e => { e.stopPropagation(); go(1); }}
                            title="Siguiente (→)"
                        >
                            <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
                        </button>
                    </>
                )}
            </div>
        </div>
    , document.body);
};

export default ImageLightbox;
