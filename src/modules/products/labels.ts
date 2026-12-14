import { z } from "zod";

export const LABEL_MODES = ["qr", "barcode", "both"] as const;
export const LABEL_LAYOUTS = [12, 24, 40] as const;
export const MAX_LABEL_PRODUCTS = 500;
export const MAX_LABEL_COPIES = 200;
export const MAX_LABELS_PER_PDF = 2000;
export const LABEL_PDF_FILENAME = "etiquetas_don_lucho.pdf";

export const labelRequestSchema = z.object({
  mode: z.enum(LABEL_MODES),
  perPage: z.literal(LABEL_LAYOUTS),
  products: z.array(z.object({
    id: z.string().trim().min(1).max(128),
    copies: z.number().int().min(1).max(MAX_LABEL_COPIES)
  })).min(1).max(MAX_LABEL_PRODUCTS)
}).refine(({ products }) => new Set(products.map(product => product.id)).size === products.length,
  "Hay productos repetidos en la selección.");

export type LabelRequest = z.infer<typeof labelRequestSchema>;
