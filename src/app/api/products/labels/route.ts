import bwipjs from "bwip-js";
import QRCode from "qrcode";
import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

import { apiError, checkOrigin } from "@/lib/http";
import { pdfText } from "@/lib/exports/pdf";
import { AppError } from "@/lib/errors";
import { LABEL_LAYOUTS, LABEL_PDF_FILENAME, MAX_LABEL_COPIES, MAX_LABELS_PER_PDF, labelRequestSchema, type LabelRequest } from "@/modules/products/labels";
type LabelItem = { name: string; price: string; sku: string; code: string };

function fitText(text: string, font: PDFFont, size: number, maxWidth: number) {
  text = pdfText(text,font).replace(/\n/g," ");
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  const suffix = "...";
  let value = text;
  while (value.length && font.widthOfTextAtSize(`${value}${suffix}`, size) > maxWidth) value = value.slice(0, -1);
  return `${value}${suffix}`;
}

export async function GET(request: Request) {
  try {
    await requirePermission("products.view");
    const params = new URL(request.url).searchParams;
    const mode = params.get("mode") === "qr" ? "qr" : params.get("mode") === "barcode" ? "barcode" : "both";
    const requestedLayout = Number(params.get("perPage"));
    const perPage = LABEL_LAYOUTS.find(layout => layout === requestedLayout) ?? 24;
    const ids = [...new Set((params.get("ids") ?? "").split(",").map(id => id.trim()).filter(Boolean))];
    let copies: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(params.get("copies") ?? "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) copies = parsed as Record<string, unknown>;
    } catch { /* Use one copy per product if a legacy link contains invalid counts. */ }
    const products = ids.map(id => ({
      id, copies: Math.min(MAX_LABEL_COPIES, Math.max(1, Math.ceil(Number(copies[id]) || 1)))
    }));
    return await generatePdf(labelRequestSchema.parse({ mode, perPage, products }));
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await requirePermission("products.view");
    return await generatePdf(labelRequestSchema.parse(await request.json().catch(() => null)));
  } catch (error) { return apiError(error); }
}

async function generatePdf({ mode, perPage, products: selected }: LabelRequest) {
  const total = selected.reduce((sum, item) => sum + item.copies, 0);
  if (total > MAX_LABELS_PER_PDF) {
    throw new AppError("LABEL_LIMIT", `Puedes imprimir hasta ${MAX_LABELS_PER_PDF} etiquetas por PDF. Reduce las copias o divide la selección.`, 400);
  }

  const products = await db.product.findMany({
    where: { id: { in: selected.map(item => item.id) }, active: true, deletedAt: null },
    include: { barcodes: { orderBy: { id: "asc" } } }
  });
  const byId = new Map(products.map(p => [p.id, p]));
  const items: LabelItem[] = [];

  for (const { id, copies } of selected) {
    const product = byId.get(id);
    if (!product) throw new AppError("LABEL_PRODUCT_MISSING", "Algún producto seleccionado ya no está disponible.", 409);
    const code = product.barcodes.find(barcode => barcode.primary)?.code ?? product.barcodes[0]?.code ?? product.sku;
    const item = { name: product.name, price: product.salePrice.toString(), sku: product.sku, code };
    for (let i = 0; i < copies; i++) items.push(item);
  }

  const cols = perPage === 12 ? 3 : perPage === 24 ? 4 : 5;
  const rows = perPage === 12 ? 4 : perPage === 24 ? 6 : 8;
  const doc = await PDFDocument.create();
  doc.setTitle("Etiquetas de productos"); doc.setAuthor("Minimarket Don Lucho");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const PW = 595.28;
  const PH = 841.89;
  const margin = perPage === 40 ? 14 : 18;
  const gap = perPage === 40 ? 4 : 6;
  const cw = (PW - margin * 2 - gap * (cols - 1)) / cols;
  const ch = (PH - margin * 2 - gap * (rows - 1)) / rows;

  const style = perPage === 12
    ? { pad: 7, name: 9.5, price: 13, sku: 7.5, header: 48, footer: 10 }
    : perPage === 24
      ? { pad: 5.5, name: 8, price: 11, sku: 6.5, header: 41, footer: 8 }
      : { pad: 4, name: 6.5, price: 9, sku: 5.5, header: 34, footer: 6 };

  for (let pageIndex = 0; pageIndex < Math.ceil(items.length / perPage); pageIndex++) {
    const page = doc.addPage([PW, PH]);
    const current = items.slice(pageIndex * perPage, pageIndex * perPage + perPage);

    for (let i = 0; i < current.length; i++) {
      const item = current[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = margin + col * (cw + gap);
      const y = PH - margin - (row + 1) * ch - row * gap;
      const pad = style.pad;
      const contentX = x + pad;
      const contentW = cw - pad * 2;
      const contentBottom = y + pad;
      const contentTop = y + ch - pad;
      const headerBottom = contentTop - style.header;
      const codeTop = headerBottom - 2;
      const codeBottom = contentBottom + style.footer;
      const codeH = Math.max(10, codeTop - codeBottom);

      page.drawRectangle({ x, y, width: cw, height: ch, color: rgb(1, 1, 1), borderColor: rgb(0.76, 0.76, 0.78), borderWidth: 0.5 });

      page.drawRectangle({x:contentX,y:contentTop-2,width:Math.min(contentW,18),height:1.2,color:rgb(.15,.15,.17)});
      const name = fitText(item.name.trim(), bold, style.name, contentW);
      page.drawText(name, { x: contentX, y: contentTop - style.name - 4, size: style.name, font: bold, color: rgb(0.08, 0.08, 0.08) });

      const priceText = `S/ ${Number(item.price).toFixed(2)}`;
      page.drawText(priceText, { x: contentX, y: contentTop - style.name - style.price - 7, size: style.price, font: bold, color: rgb(0.03, 0.03, 0.03) });

      const sku = fitText("SKU "+item.sku, font, style.sku, contentW);
      page.drawText(sku, { x: contentX, y: headerBottom + 4, size: style.sku, font, color: rgb(0.42, 0.42, 0.42) });
      page.drawLine({ start: { x: contentX, y: headerBottom }, end: { x: contentX + contentW, y: headerBottom }, thickness: 0.45, color: rgb(0.9, 0.9, 0.9) });

      try {
        if (mode === "qr") {
          const qrBuffer = await QRCode.toBuffer(JSON.stringify({ sku: item.sku }), { width: 260, margin: 4, errorCorrectionLevel: "M" });
          const qr = await doc.embedPng(qrBuffer);
          const side = Math.min(contentW, codeH) * 0.88;
          page.drawImage(qr, { x: contentX + (contentW - side) / 2, y: codeBottom + (codeH - side) / 2, width: side, height: side });
        }

        if (mode === "barcode") {
          const buffer = await bwipjs.toBuffer({ bcid: "code128", text: item.code, scale: 3, height: 10, includetext: false });
          const barcode = await doc.embedPng(buffer);
          const maxW = contentW * 0.94;
          const maxH = codeH * 0.64;
          const ratio = barcode.width / barcode.height;
          let w = maxW;
          let h = w / ratio;
          if (h > maxH) { h = maxH; w = h * ratio; }

          page.drawImage(barcode, { x: contentX + (contentW - w) / 2, y: codeBottom + codeH - h - 3, width: w, height: h });

          const codeText = fitText(item.code, font, style.sku, contentW);
          const textWidth = font.widthOfTextAtSize(codeText, style.sku);
          page.drawText(codeText, { x: contentX + (contentW - textWidth) / 2, y: codeBottom + 2, size: style.sku, font, color: rgb(0.25, 0.25, 0.25) });
        }

        if (mode === "both") {
          const qrBuffer = await QRCode.toBuffer(JSON.stringify({ sku: item.sku }), { width: 240, margin: 4, errorCorrectionLevel: "M" });
          const qr = await doc.embedPng(qrBuffer);
          const barcodeBuffer = await bwipjs.toBuffer({ bcid: "code128", text: item.code, scale: 3, height: 9, includetext: false });
          const barcode = await doc.embedPng(barcodeBuffer);

          const qrAreaW = contentW * 0.36;
          const barcodeAreaX = contentX + qrAreaW + 4;
          const barcodeAreaW = contentW - qrAreaW - 4;
          const qrSide = Math.min(qrAreaW, codeH) * 0.9;

          page.drawImage(qr, { x: contentX + (qrAreaW - qrSide) / 2, y: codeBottom + (codeH - qrSide) / 2, width: qrSide, height: qrSide });

          const maxBarcodeH = codeH * 0.5;
          const ratio = barcode.width / barcode.height;
          let barcodeW = barcodeAreaW * 0.96;
          let barcodeH = barcodeW / ratio;
          if (barcodeH > maxBarcodeH) { barcodeH = maxBarcodeH; barcodeW = barcodeH * ratio; }

          page.drawImage(barcode, { x: barcodeAreaX + (barcodeAreaW - barcodeW) / 2, y: codeBottom + codeH - barcodeH - 4, width: barcodeW, height: barcodeH });

          const codeText = fitText(item.code, font, style.sku, barcodeAreaW);
          const textWidth = font.widthOfTextAtSize(codeText, style.sku);
          page.drawText(codeText, { x: barcodeAreaX + (barcodeAreaW - textWidth) / 2, y: codeBottom + 3, size: style.sku, font, color: rgb(0.25, 0.25, 0.25) });
        }
      } catch {
        const fallback = fitText(item.code, font, style.sku, contentW);
        page.drawText(fallback, { x: contentX, y: codeBottom + codeH / 2, size: style.sku, font, color: rgb(0.35, 0.35, 0.35) });
      }
    }

    page.drawText(`Minimarket Don Lucho · Página ${pageIndex + 1} de ${Math.ceil(items.length/perPage)}`, { x: margin, y: 6, size: 6, font, color: rgb(0.58, 0.58, 0.58) });
  }

  const bytes = await doc.save();
  return new NextResponse(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${LABEL_PDF_FILENAME}"`, "cache-control": "no-store" } });
}