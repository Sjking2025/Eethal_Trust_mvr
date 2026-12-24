import { and, eq } from "drizzle-orm";
import { ValidationError } from "../lib/errors.ts";
import { sha256Hex } from "../lib/paymentValidation.ts";
import { redactSensitiveText, sanitizeGatewayMetadata } from "../lib/pii.ts";
import { db } from "./index.ts";
import { clamp, requireRow, sanitizeError, writeAuditLog } from "./queryHelpers.ts";
import {
  runPaymentTx,
  type DbTx,
  type RecordWebhookEventParams,
  type RecordWebhookEventResult,
} from "./paymentTypes.ts";
import { webhookEvents, type WebhookEventRow } from "./schema.ts";

async function writeWebhookAuditTx(
  tx: DbTx,
  event: WebhookEventRow,
  params: RecordWebhookEventParams
): Promise<void> {
  await writeAuditLog(
    {
      action: params.signatureValid ? "webhook.received" : "webhook.invalid_signature",
      resourceType: "webhook_event",
      resourceId: String(event.id),
      requestId: params.requestId ?? "",
      metadata: {
        gateway: params.gateway,
        gatewayEventId: event.gatewayEventId,
        eventType: event.eventType,
        signatureValid: params.signatureValid,
      },
    },
    tx
  );
}

/**
 * Records a gateway webhook event atomically with replay deduplication by
 * `(gateway, gateway_event_id)` and strips/masks PII before persistence.
 *
 * @param params - Verified or rejected raw webhook event payload and metadata
 * @returns Deduplication result (`isDuplicate` flag + persisted `WebhookEventRow`)
 * @throws {ValidationError | AppError}
 * @nist au-2 "Audit events"
 */
export async function recordWebhookEventTx(
  params: RecordWebhookEventParams
): Promise<RecordWebhookEventResult> {
  const cleanEventId = clamp(params.gatewayEventId, 160);
  if (!cleanEventId) {
    throw new ValidationError("gatewayEventId is required for webhook deduplication.");
  }
  const cleanEventType = clamp(params.eventType, 120);
  const rawPayloadHash = sha256Hex(params.rawBody);
  const sanitizedPayload = sanitizeGatewayMetadata(params.payload);

  return runPaymentTx("Database recordWebhookEventTx failed", async (tx) => {
    const [inserted] = await tx
      .insert(webhookEvents)
      .values({
        gateway: params.gateway,
        gatewayEventId: cleanEventId,
        eventType: cleanEventType,
        signatureValid: params.signatureValid,
        rawPayloadHash,
        payload: sanitizedPayload,
        processingStatus: params.signatureValid ? "pending" : "failed",
        relatedIntentId: params.relatedIntentId ?? null,
        errorMessage: params.signatureValid ? "" : "Webhook signature verification failed.",
      })
      .onConflictDoNothing({
        target: [webhookEvents.gateway, webhookEvents.gatewayEventId],
      })
      .returning();

    if (inserted) {
      await writeWebhookAuditTx(tx, inserted, params);
      return { isDuplicate: false, event: inserted };
    }

    const [existingRow] = await tx
      .select()
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.gateway, params.gateway),
          eq(webhookEvents.gatewayEventId, cleanEventId)
        )
      )
      .limit(1);
    return { isDuplicate: true, event: requireRow(existingRow, "recordWebhookEventTx") };
  });
}

/**
 * Updates a webhook event's processing status after asynchronous settlement or rejection.
 *
 * @param webhookEventId - Row ID in `webhook_events`
 * @param processingStatus - Terminal processing state
 * @param relatedIntentId - Optional linked payment intent ID
 * @param errorMessage - Optional diagnostic reason (redacted automatically)
 * @returns Updated `WebhookEventRow`
 * @throws {AppError} Translated database error
 */
export async function markWebhookProcessedTx(
  webhookEventId: number,
  processingStatus: "processed" | "ignored" | "failed",
  relatedIntentId?: number | null,
  errorMessage = ""
): Promise<WebhookEventRow> {
  try {
    const [row] = await db
      .update(webhookEvents)
      .set({
        processingStatus,
        ...(relatedIntentId !== undefined ? { relatedIntentId } : {}),
        errorMessage: clamp(redactSensitiveText(errorMessage), 240),
        processedAt: new Date(),
      })
      .where(eq(webhookEvents.id, webhookEventId))
      .returning();
    return requireRow(row, "markWebhookProcessedTx");
  } catch (error) {
    throw sanitizeError("Database markWebhookProcessedTx failed", error);
  }
}
