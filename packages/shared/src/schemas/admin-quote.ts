import { z } from "zod";
import { artStyleSchema } from "./art-style";

export const quoteOrderStatusSchema = z.enum([
  "pending_review",
  "approved_awaiting_payment",
  "paid",
  "printing",
  "shipped",
]);
export type QuoteOrderStatus = z.infer<typeof quoteOrderStatusSchema>;

export const quoteItemTypeSchema = z.enum(["catalog", "custom_art"]);
export type QuoteItemType = z.infer<typeof quoteItemTypeSchema>;

export const updateQuoteEstimateSchema = z
  .object({
    estimatedFilamentG: z.number().positive().max(100_000).optional(),
    estimatedPrintHours: z.number().positive().max(10_000).optional(),
    finalPrice: z.number().positive().max(1_000_000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualizar",
  });
export type UpdateQuoteEstimate = z.infer<typeof updateQuoteEstimateSchema>;

export const printQueueStatusSchema = z.enum(["printing", "shipped"]);
export type PrintQueueStatus = z.infer<typeof printQueueStatusSchema>;

export const updatePrintStatusSchema = z.object({
  status: printQueueStatusSchema,
});
export type UpdatePrintStatus = z.infer<typeof updatePrintStatusSchema>;

export const adminQuoteListItemSchema = z.object({
  id: z.string(),
  status: quoteOrderStatusSchema,
  itemType: quoteItemTypeSchema,
  customerName: z.string().nullable(),
  customerWhatsapp: z.string().nullable(),
  customerEmail: z.string().nullable().optional(),
  style: artStyleSchema.nullable().optional(),
  sizeCm: z.number(),
  estimatedFilamentG: z.number(),
  estimatedPrintHours: z.number(),
  calculatedPrice: z.number(),
  finalPrice: z.number().nullable(),
  paymentToken: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type AdminQuoteListItem = z.infer<typeof adminQuoteListItemSchema>;

export const adminNotificationSchema = z.object({
  id: z.string(),
  quoteOrderId: z.string().nullable(),
  channel: z.enum(["backoffice", "whatsapp"]),
  message: z.string(),
  readAt: z.string().nullable(),
  deliveryStatus: z.enum(["pending", "sent", "failed"]),
  createdAt: z.string(),
});
export type AdminNotification = z.infer<typeof adminNotificationSchema>;

export const presignUploadSchema = z.object({
  folder: z.enum(["catalog/images", "catalog/models", "quotes/models"]),
  filename: z.string().min(1).max(255),
  contentType: z.string().min(3).max(120),
});
export type PresignUpload = z.infer<typeof presignUploadSchema>;
