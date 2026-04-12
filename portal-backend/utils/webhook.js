import dotenv from 'dotenv';
dotenv.config();

/**
 * Fire-and-forget POST al webhook de n8n cuando se crea una PQRS.
 * Llamar SIN await — nunca debe bloquear ni romper la creación del ticket.
 *
 * @param {object} data
 * @param {string} data.email_creador  - Email del usuario que creó la PQRS
 * @param {string} data.titulo         - Título de la PQRS
 * @param {string} data.cliente        - Razón Social (Externa) o Área (Interna)
 * @param {string} data.descripcion    - Descripción / detalles de la PQRS
 * @param {string} data.link           - URL directa al caso
 * @param {string} data.tipo           - 'Externa' | 'Interna'
 * @param {number} data.id             - ID del ticket
 * @param {string} data.metodo         - 'Creacion' | 'Actualizacion'
 */
export async function enviarWebhookPQRS(data) {
    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    if (!webhookUrl) {
        console.warn('[webhook] N8N_WEBHOOK_URL no está configurado — notificación omitida');
        return;
    }

    try {
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        });

        if (!response.ok) {
            console.error(`[webhook] n8n respondió HTTP ${response.status} para ticketId=${data.id}`);
        } else {
            console.log(`[webhook] Notificación enviada a n8n para ticketId=${data.id}`);
        }
    } catch (err) {
        console.error(`[webhook] Error al notificar n8n para ticketId=${data.id}:`, err.message);
    }
}
