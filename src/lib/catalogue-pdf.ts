import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import * as cheerio from "cheerio";

import type { CatalogueProduct } from "@/lib/catalogue";

type PdfCategory = "gazebo" | "banner" | "flag" | "event";

type CatalogueCard = {
  title: string;
  categoryLabel: string;
  description: string;
  imagePath: string | null;
  priceBlocks: Array<{
    label: string;
    value: string;
    detail: string;
  }>;
  notes: string[];
  customFields: Array<{
    label: string;
    value: string;
  }>;
};

const pdfTargets: Record<PdfCategory, string[]> = {
  gazebo: [
    path.join(process.cwd(), "public", "services", "banners", "pdfs", "banners", "gazebo.pdf"),
    path.join(process.cwd(), "pdfs", "banners", "gazebo.pdf"),
    path.join(process.cwd(), "_deploy_banners", "pdfs", "banners", "gazebo.pdf"),
    path.join(process.cwd(), "_deploy_pages", "pdfs", "banners", "gazebo.pdf"),
  ],
  banner: [
    path.join(process.cwd(), "public", "services", "banners", "pdfs", "banners", "banner.pdf"),
    path.join(process.cwd(), "pdfs", "banners", "banner.pdf"),
    path.join(process.cwd(), "_deploy_banners", "pdfs", "banners", "banner.pdf"),
    path.join(process.cwd(), "_deploy_pages", "pdfs", "banners", "banner.pdf"),
  ],
  flag: [
    path.join(process.cwd(), "public", "services", "banners", "pdfs", "banners", "flag.pdf"),
    path.join(process.cwd(), "pdfs", "banners", "flag.pdf"),
    path.join(process.cwd(), "_deploy_banners", "pdfs", "banners", "flag.pdf"),
    path.join(process.cwd(), "_deploy_pages", "pdfs", "banners", "flag.pdf"),
  ],
  event: [
    path.join(process.cwd(), "public", "services", "banners", "pdfs", "banners", "event.pdf"),
    path.join(process.cwd(), "pdfs", "banners", "event.pdf"),
    path.join(process.cwd(), "_deploy_banners", "pdfs", "banners", "event.pdf"),
    path.join(process.cwd(), "_deploy_pages", "pdfs", "banners", "event.pdf"),
  ],
};

const categoryLabels: Record<PdfCategory, string> = {
  gazebo: "Gazebos",
  banner: "Banners",
  flag: "Flags",
  event: "Event display",
};

const categoryAccents: Record<PdfCategory, string> = {
  gazebo: "#24665d",
  banner: "#c05a42",
  flag: "#31587a",
  event: "#8a6331",
};

export async function regenerateCataloguePdfs(products: CatalogueProduct[]): Promise<void> {
  for (const category of Object.keys(pdfTargets) as PdfCategory[]) {
    const categoryProducts = products.filter((product) => product.category === category);
    const pdf = await renderCategoryPdf(category, categoryProducts);

    await Promise.all(pdfTargets[category].map(async (targetPath) => {
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, pdf);
    }));
  }
}

async function renderCategoryPdf(category: PdfCategory, products: CatalogueProduct[]): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 44, bottom: 44, left: 44, right: 44 },
      bufferPages: true,
      autoFirstPage: true,
    });

    const chunks: Buffer[] = [];
    const accent = categoryAccents[category];
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - doc.page.margins.left - doc.page.margins.right;
    const cardPadding = 18;
    const imageWidth = 132;
    const imageHeight = 112;
    const cardGap = 14;

    doc.on("data", (chunk: Buffer | Uint8Array | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const drawHeader = () => {
      const top = doc.page.margins.top;
      doc.save();
      doc.rect(doc.page.margins.left, top - 6, 72, 8).fill(accent);
      doc.restore();
      doc.fillColor("#12282b").font("Helvetica-Bold").fontSize(22).text(`${categoryLabels[category]} PDF`, doc.page.margins.left, top + 10);
      doc.fillColor("#607071").font("Helvetica").fontSize(10).text(
        "Generated from the current admin catalogue data. Larger page margins and card padding keep text and imagery clear of the document edge.",
        doc.page.margins.left,
        top + 40,
        { width: contentWidth, lineGap: 3 },
      );
    };

    const ensureSpace = (height: number) => {
      const bottomLimit = doc.page.height - doc.page.margins.bottom;
      if (doc.y + height <= bottomLimit) {
        return;
      }

      doc.addPage();
      drawHeader();
      doc.y = doc.page.margins.top + 74;
    };

    const getTextHeight = (text: string, width: number, fontSize: number, font = "Helvetica") => {
      doc.font(font).fontSize(fontSize);
      return doc.heightOfString(text || " ", { width, lineGap: 2 });
    };

    const drawWrappedText = (
      text: string,
      x: number,
      y: number,
      width: number,
      fontSize: number,
      options: { bold?: boolean; color?: string; lineGap?: number } = {},
    ) => {
      doc.font(options.bold ? "Helvetica-Bold" : "Helvetica").fontSize(fontSize).fillColor(options.color || "#12282b").text(text, x, y, {
        width,
        lineGap: options.lineGap ?? 2,
      });
    };

    const drawCard = (product: CatalogueCard) => {
      const hasImage = Boolean(product.imagePath);
      const textX = doc.page.margins.left + cardPadding + (hasImage ? imageWidth + cardPadding : 0);
      const textWidth = contentWidth - (cardPadding * 2) - (hasImage ? imageWidth + cardPadding : 0);

      const titleHeight = getTextHeight(product.title, textWidth, 16, "Helvetica-Bold");
      const categoryHeight = getTextHeight(product.categoryLabel.toUpperCase(), textWidth, 8, "Helvetica");
      const descriptionHeight = product.description ? getTextHeight(product.description, textWidth, 10.5, "Helvetica") : 0;
      const priceHeight = product.priceBlocks.length
        ? product.priceBlocks.reduce((total, block) => total + getTextHeight(`${block.label}\n${block.value}${block.detail ? `\n${block.detail}` : ""}`, textWidth, 9.5, "Helvetica") + 14, 0)
        : 0;
      const notesHeight = product.notes.length
        ? product.notes.reduce((total, note) => total + getTextHeight(note, textWidth, 9, "Helvetica") + 8, 0)
        : 0;
      const customFieldsHeight = product.customFields.length
        ? product.customFields.reduce((total, field) => total + getTextHeight(`${field.label}: ${field.value}`, textWidth, 9, "Helvetica") + 5, 0)
        : 0;

      const contentHeight = categoryHeight + 4 + titleHeight + (descriptionHeight ? 6 + descriptionHeight : 0) + (priceHeight ? 10 + priceHeight : 0) + (notesHeight ? 10 + notesHeight : 0) + (customFieldsHeight ? 10 + customFieldsHeight : 0);
      const cardHeight = Math.max(imageHeight + cardPadding * 2, contentHeight + cardPadding * 2, 164);

      ensureSpace(cardHeight + cardGap);

      const x = doc.page.margins.left;
      const y = doc.y;
      const innerX = x + cardPadding;
      const innerY = y + cardPadding;

      doc.save();
      doc.roundedRect(x, y, contentWidth, cardHeight).fillAndStroke("#fffdf7", "#d9ddd1");
      doc.rect(x, y, contentWidth, 5).fill(accent);
      doc.restore();

      if (hasImage && product.imagePath) {
        const imageBoxX = innerX;
        const imageBoxY = innerY;
        doc.save();
        doc.roundedRect(imageBoxX, imageBoxY, imageWidth, imageHeight).fill("#eef2ea");
        doc.restore();

        try {
          doc.image(product.imagePath, imageBoxX, imageBoxY, {
            fit: [imageWidth, imageHeight],
            align: "center",
            valign: "center",
          });
        } catch {
          doc.save();
          doc.fillColor("#607071").font("Helvetica").fontSize(8).text("Image unavailable", imageBoxX, imageBoxY + imageHeight / 2 - 4, {
            width: imageWidth,
            align: "center",
          });
          doc.restore();
        }
      }

      const contentStartY = innerY;
      doc.fillColor(accent).font("Helvetica-Bold").fontSize(8).text(product.categoryLabel.toUpperCase(), textX, contentStartY, {
        width: textWidth,
        lineGap: 1,
      });
      drawWrappedText(product.title, textX, contentStartY + categoryHeight + 3, textWidth, 16, { bold: true });

      let nextY = contentStartY + categoryHeight + 3 + titleHeight + 6;
      if (product.description) {
        drawWrappedText(product.description, textX, nextY, textWidth, 10.5, { color: "#607071" });
        nextY += descriptionHeight + 8;
      }

      if (product.priceBlocks.length) {
        const labelWidth = Math.max(84, Math.min(150, Math.floor(textWidth * 0.42)));
        const valueWidth = textWidth - labelWidth - 10;

        product.priceBlocks.forEach((block) => {
          const blockHeight = Math.max(38, getTextHeight(block.value, valueWidth, 11, "Helvetica-Bold") + getTextHeight(block.label, labelWidth, 8, "Helvetica") + (block.detail ? getTextHeight(block.detail, valueWidth, 8, "Helvetica") : 0) + 14);
          doc.save();
          doc.roundedRect(textX, nextY, textWidth, blockHeight).fill("#f1f1e8");
          doc.restore();

          doc.fillColor("#607071").font("Helvetica-Bold").fontSize(8).text(block.label, textX + 10, nextY + 8, { width: labelWidth, lineGap: 1 });
          doc.fillColor("#12282b").font("Helvetica-Bold").fontSize(11).text(block.value, textX + 10, nextY + 20, { width: valueWidth, lineGap: 1 });
          if (block.detail) {
            doc.fillColor(accent).font("Helvetica").fontSize(8).text(block.detail, textX + 10 + labelWidth + 6, nextY + 20, { width: valueWidth, lineGap: 1, align: "right" });
          }

          nextY += blockHeight + 8;
        });
      }

      if (product.notes.length) {
        product.notes.forEach((note) => {
          const noteHeight = getTextHeight(note, textWidth, 9, "Helvetica");
          doc.save();
          doc.moveTo(textX, nextY + 1).lineTo(textX + textWidth, nextY + 1).dash(3, { space: 3 }).strokeColor("#d9ddd1").stroke();
          doc.undash();
          doc.restore();
          drawWrappedText(note, textX, nextY + 8, textWidth, 9, { bold: true, color: accent });
          nextY += noteHeight + 14;
        });
      }

      if (product.customFields.length) {
        product.customFields.forEach((field) => {
          const line = `${field.label}: ${field.value}`;
          drawWrappedText(line, textX, nextY, textWidth, 9, { color: "#12282b" });
          nextY += getTextHeight(line, textWidth, 9, "Helvetica") + 4;
        });
      }

      doc.y = y + cardHeight + cardGap;
    };

    drawHeader();
    doc.y = doc.page.margins.top + 74;

    if (!products.length) {
      ensureSpace(150);
      doc.fillColor("#607071").font("Helvetica").fontSize(12).text("No products are currently assigned to this category.", doc.page.margins.left, doc.y, { width: contentWidth });
    } else {
      products.forEach((product) => drawCard(parseCatalogueCard(product)));
    }

    doc.end();
  });
}

function parseCatalogueCard(product: CatalogueProduct): CatalogueCard {
  const $ = cheerio.load(product.html);
  const card = $("article.product").first();
  const photoSlot = card.find(".photo-slot img").first();

  const notes = card
    .find(".card-note:not(.admin-custom-field)")
    .toArray()
    .map((element) => normalizeText($(element).html() || ""))
    .filter(Boolean);

  const priceBlocks = card.find(".prices .price, .variant-list .variant").toArray().map((element) => {
    const row = $(element);
    const label = normalizeText(row.find(".price-label, .variant-code").first().text()) || "Price";
    const size = normalizeText(row.find(".variant-size").first().text());
    const value = normalizeText(row.find(".price-value, .variant-price").first().text());
    const detail = normalizeText(row.find("small").first().text());

    return {
      label: size ? `${label} · ${size}` : label,
      value: value || "",
      detail,
    };
  }).filter((block) => block.value || block.detail);

  return {
    title: normalizeText(card.find("h3").first().text()) || product.id,
    categoryLabel: normalizeText(card.find(".category").first().text()) || categoryLabels[product.category as PdfCategory] || "Catalogue item",
    description: normalizeText(card.find(".dimensions").first().text()),
    imagePath: resolveImagePath(photoSlot.attr("src")),
    priceBlocks,
    notes,
    customFields: card
      .find(".admin-custom-field")
      .toArray()
      .map((element) => ({
        label: normalizeText($(element).attr("data-label")) || "Note",
        value: normalizeText($(element).text()),
      }))
      .filter((field) => Boolean(field.value)),
  };
}

function normalizeText(value: string | undefined): string {
  return (value || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\s+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function resolveImagePath(src: string | undefined): string | null {
  if (!src) {
    return null;
  }

  const cleaned = src.startsWith("/") ? src.slice(1) : path.join("services", "banners", src);
  return path.join(process.cwd(), "public", cleaned);
}
