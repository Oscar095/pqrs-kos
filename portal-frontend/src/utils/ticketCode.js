// Código visible del ticket: INT-001 / EXT-001 según consecutivo por tipo.
// Fallback a #Id para registros sin consecutivo (anteriores a la migración).
export const ticketCode = (t) =>
    t?.Consecutivo != null
        ? `${t.Tipo === 'Interna' ? 'INT' : 'EXT'}-${String(t.Consecutivo).padStart(3, '0')}`
        : `#${t?.Id ?? ''}`;
