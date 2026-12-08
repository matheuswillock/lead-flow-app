import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { IInvoicePdfService, InvoicePdfDocumentInput } from "./IInvoicePdfService";

const PAGE_WIDTH = 595.28; // A4 portrait
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const BRAND_ORANGE = rgb(1, 0.412, 0); // #ff6900
const DARK_TEXT = rgb(0.09, 0.09, 0.11); // #17171c
const MUTED_TEXT = rgb(0.42, 0.42, 0.46);
const BORDER_COLOR = rgb(0.88, 0.88, 0.9);
const SURFACE_BG = rgb(0.96, 0.96, 0.97);
const WHITE = rgb(1, 1, 1);

const STATUS_META: Record<string, { label: string; bg: RGB; text: RGB }> = {
  CONFIRMED: { label: "Confirmada", bg: rgb(0.88, 0.97, 0.93), text: rgb(0.08, 0.45, 0.3) },
  RECEIVED: { label: "Recebida", bg: rgb(0.88, 0.97, 0.93), text: rgb(0.08, 0.45, 0.3) },
  RECEIVED_IN_CASH: { label: "Paga", bg: rgb(0.88, 0.97, 0.93), text: rgb(0.08, 0.45, 0.3) },
  PENDING: { label: "Pendente", bg: rgb(0.99, 0.95, 0.86), text: rgb(0.62, 0.4, 0.05) },
  OVERDUE: { label: "Vencida", bg: rgb(0.99, 0.9, 0.9), text: rgb(0.72, 0.14, 0.14) },
  REFUNDED: { label: "Estornada", bg: rgb(0.93, 0.93, 0.95), text: DARK_TEXT },
};

const BILLING_TYPE_LABELS: Record<string, string> = {
  CREDIT_CARD: "Cartão de Crédito",
  PIX: "PIX",
  BOLETO: "Boleto Bancário",
  UNDEFINED: "A definir",
};

function sanitizePdfText(value: string): string {
  // StandardFonts.Helvetica usa WinAnsi; substitui caracteres fora do conjunto suportado.
  return value.replace(/[^\u0020-\u00FF\u2013\u2014\u2022]/g, " ").replace(/\s+/g, " ").trim();
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(value) ? value : 0,
  );
}

function formatDatePtBr(raw?: string | null): string {
  if (!raw) return "-";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const parsed = dateOnly ? new Date(`${raw}T12:00:00Z`) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(parsed);
}

function formatDateTimePtBr(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function formatDocument(raw?: string | null): string {
  if (!raw) return "-";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
  if (digits.length === 14) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  }
  return raw;
}

function formatPhone(raw?: string | null): string {
  if (!raw) return "-";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  }
  return raw;
}

function formatAddress(input: InvoicePdfDocumentInput["customer"]["address"]): string | null {
  if (!input) return null;
  const line1 = [input.street, input.number, input.complement].filter(Boolean).join(", ");
  const line2 = [
    input.neighborhood,
    input.city && input.state ? `${input.city}/${input.state}` : input.city || input.state,
    input.postalCode ? `CEP ${input.postalCode}` : null,
  ]
    .filter(Boolean)
    .join(" - ");
  const joined = [line1, line2].filter(Boolean).join(" | ");
  return joined || null;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return ["-"];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawLabelValue(
  page: PDFPage,
  fonts: { regular: PDFFont; bold: PDFFont },
  x: number,
  y: number,
  label: string,
  value: string,
  maxWidth: number,
): number {
  page.drawText(sanitizePdfText(label), { x, y, size: 8.5, font: fonts.regular, color: MUTED_TEXT });
  const lines = wrapText(value, fonts.bold, 10, maxWidth);
  let cursor = y - 13;
  for (const line of lines) {
    page.drawText(line, { x, y: cursor, size: 10, font: fonts.bold, color: DARK_TEXT });
    cursor -= 13;
  }
  return cursor - 4;
}

export class InvoicePdfService implements IInvoicePdfService {
  async generate(input: InvoicePdfDocumentInput): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fonts = { regular, bold };

    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const generatedAt = input.generatedAt ?? new Date();
    const invoiceCode = input.invoice.invoiceNumber || input.invoice.id;

    // Faixa superior da marca Corretor Studio
    page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 8, width: PAGE_WIDTH, height: 8, color: BRAND_ORANGE });

    let y = PAGE_HEIGHT - 44;

    // Cabeçalho
    page.drawText("Corretor Studio", { x: MARGIN_X, y, size: 20, font: bold, color: DARK_TEXT });
    page.drawText("Demonstrativo Detalhado de Fatura", {
      x: MARGIN_X,
      y: y - 18,
      size: 10.5,
      font: regular,
      color: MUTED_TEXT,
    });

    const statusMeta = STATUS_META[input.invoice.status] ?? {
      label: input.invoice.status,
      bg: SURFACE_BG,
      text: DARK_TEXT,
    };
    const badgeWidth = bold.widthOfTextAtSize(statusMeta.label, 9.5) + 20;
    const badgeX = PAGE_WIDTH - MARGIN_X - badgeWidth;
    page.drawRectangle({
      x: badgeX,
      y: y - 4,
      width: badgeWidth,
      height: 22,
      color: statusMeta.bg,
    });
    page.drawText(statusMeta.label, {
      x: badgeX + 10,
      y: y + 3,
      size: 9.5,
      font: bold,
      color: statusMeta.text,
    });

    const refLabel = `Fatura #${sanitizePdfText(invoiceCode)}`;
    const refWidth = regular.widthOfTextAtSize(refLabel, 9.5);
    page.drawText(refLabel, {
      x: PAGE_WIDTH - MARGIN_X - refWidth,
      y: y - 20,
      size: 9.5,
      font: regular,
      color: MUTED_TEXT,
    });

    y -= 40;
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: PAGE_WIDTH - MARGIN_X, y },
      thickness: 1,
      color: BORDER_COLOR,
    });

    // Bloco Emissor e Cliente
    y -= 24;
    const colWidth = (CONTENT_WIDTH - 24) / 2;
    const rightColX = MARGIN_X + colWidth + 24;

    page.drawText("EMISSOR", { x: MARGIN_X, y, size: 8.5, font: bold, color: BRAND_ORANGE });
    page.drawText("CLIENTE / RESPONSÁVEL", {
      x: rightColX,
      y,
      size: 8.5,
      font: bold,
      color: BRAND_ORANGE,
    });

    let leftY = y - 18;
    leftY = drawLabelValue(page, fonts, MARGIN_X, leftY, "Plataforma", "Corretor Studio", colWidth);
    leftY = drawLabelValue(
      page,
      fonts,
      MARGIN_X,
      leftY,
      "Emissão do demonstrativo",
      formatDateTimePtBr(generatedAt),
      colWidth,
    );
    if (input.subscription?.id) {
      leftY = drawLabelValue(page, fonts, MARGIN_X, leftY, "Assinatura", input.subscription.id, colWidth);
    }

    let rightY = y - 18;
    rightY = drawLabelValue(page, fonts, rightColX, rightY, "Nome", input.customer.name || "-", colWidth);
    rightY = drawLabelValue(page, fonts, rightColX, rightY, "E-mail", input.customer.email || "-", colWidth);
    if (input.customer.cpfCnpj) {
      rightY = drawLabelValue(
        page,
        fonts,
        rightColX,
        rightY,
        "CPF/CNPJ",
        formatDocument(input.customer.cpfCnpj),
        colWidth,
      );
    }
    if (input.customer.phone) {
      rightY = drawLabelValue(
        page,
        fonts,
        rightColX,
        rightY,
        "Telefone",
        formatPhone(input.customer.phone),
        colWidth,
      );
    }
    const formattedAddress = formatAddress(input.customer.address);
    if (formattedAddress) {
      rightY = drawLabelValue(page, fonts, rightColX, rightY, "Endereço", formattedAddress, colWidth);
    }

    y = Math.min(leftY, rightY) - 8;
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: PAGE_WIDTH - MARGIN_X, y },
      thickness: 1,
      color: BORDER_COLOR,
    });

    // Resumo da Cobrança
    y -= 22;
    page.drawText("RESUMO DA COBRANÇA", { x: MARGIN_X, y, size: 8.5, font: bold, color: BRAND_ORANGE });
    y -= 18;

    const cardWidth = CONTENT_WIDTH;
    const thirdWidth = (cardWidth - 24) / 3;
    const billingLabel = BILLING_TYPE_LABELS[input.invoice.billingType] ?? input.invoice.billingType;
    const cardSuffix =
      input.invoice.billingType === "CREDIT_CARD" && input.subscription?.creditCard?.last4
        ? ` (${[input.subscription.creditCard.brand, `•••• ${input.subscription.creditCard.last4}`].filter(Boolean).join(" ")})`
        : "";

    const row1BottomA = drawLabelValue(
      page,
      fonts,
      MARGIN_X,
      y,
      "Vencimento",
      formatDatePtBr(input.invoice.dueDate),
      thirdWidth,
    );
    const row1BottomB = drawLabelValue(
      page,
      fonts,
      MARGIN_X + thirdWidth + 12,
      y,
      "Data do pagamento",
      formatDatePtBr(input.invoice.paymentDate),
      thirdWidth,
    );
    const row1BottomC = drawLabelValue(
      page,
      fonts,
      MARGIN_X + (thirdWidth + 12) * 2,
      y,
      "Forma de pagamento",
      `${billingLabel}${cardSuffix}`,
      thirdWidth,
    );

    y = Math.min(row1BottomA, row1BottomB, row1BottomC) - 4;
    const descBottom = drawLabelValue(
      page,
      fonts,
      MARGIN_X,
      y,
      "Descrição",
      input.invoice.description || input.subscription?.description || "Assinatura Corretor Studio",
      input.subscription?.cycleLabel ? colWidth : CONTENT_WIDTH,
    );

    let cycleBottom = descBottom;
    if (input.subscription?.cycleLabel) {
      const nextDueSuffix = input.subscription.nextDueDate
        ? ` (próxima: ${formatDatePtBr(input.subscription.nextDueDate)})`
        : "";
      cycleBottom = drawLabelValue(
        page,
        fonts,
        rightColX,
        y,
        "Ciclo da assinatura",
        `${input.subscription.cycleLabel}${nextDueSuffix}`,
        colWidth,
      );
    }

    y = Math.min(descBottom, cycleBottom) - 10;

    // Tabela de Detalhamento
    page.drawText("DETALHAMENTO DOS ITENS", { x: MARGIN_X, y, size: 8.5, font: bold, color: BRAND_ORANGE });
    y -= 14;

    const headerHeight = 26;
    page.drawRectangle({
      x: MARGIN_X,
      y: y - headerHeight,
      width: CONTENT_WIDTH,
      height: headerHeight,
      color: SURFACE_BG,
      borderColor: BORDER_COLOR,
      borderWidth: 1,
    });
    page.drawText("Item", { x: MARGIN_X + 12, y: y - 17, size: 9, font: bold, color: DARK_TEXT });
    const valHeader = "Valor";
    const valHeaderW = bold.widthOfTextAtSize(valHeader, 9);
    page.drawText(valHeader, {
      x: PAGE_WIDTH - MARGIN_X - 12 - valHeaderW,
      y: y - 17,
      size: 9,
      font: bold,
      color: DARK_TEXT,
    });
    y -= headerHeight;

    const lineItems = this.buildLineItems(input);
    for (const item of lineItems) {
      const rowHeight = 28;
      page.drawRectangle({
        x: MARGIN_X,
        y: y - rowHeight,
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: WHITE,
        borderColor: BORDER_COLOR,
        borderWidth: 1,
      });
      page.drawText(sanitizePdfText(item.label), {
        x: MARGIN_X + 12,
        y: y - 18,
        size: 9.5,
        font: regular,
        color: DARK_TEXT,
      });
      const priceText = formatCurrency(item.amount);
      const priceW = bold.widthOfTextAtSize(priceText, 9.5);
      page.drawText(priceText, {
        x: PAGE_WIDTH - MARGIN_X - 12 - priceW,
        y: y - 18,
        size: 9.5,
        font: bold,
        color: DARK_TEXT,
      });
      y -= rowHeight;
    }

    // Total da Fatura
    const totalHeight = 34;
    page.drawRectangle({
      x: MARGIN_X,
      y: y - totalHeight,
      width: CONTENT_WIDTH,
      height: totalHeight,
      color: SURFACE_BG,
      borderColor: BORDER_COLOR,
      borderWidth: 1,
    });
    page.drawText("Total da fatura", {
      x: MARGIN_X + 12,
      y: y - 21,
      size: 10.5,
      font: bold,
      color: DARK_TEXT,
    });
    const totalText = formatCurrency(input.invoice.value);
    const totalW = bold.widthOfTextAtSize(totalText, 12);
    page.drawText(totalText, {
      x: PAGE_WIDTH - MARGIN_X - 12 - totalW,
      y: y - 21,
      size: 12,
      font: bold,
      color: BRAND_ORANGE,
    });
    y -= totalHeight;

    // Capacidade contratada (quando disponível)
    if (input.billingSummary) {
      y -= 22;
      page.drawText("CAPACIDADE DA CONTA", { x: MARGIN_X, y, size: 8.5, font: bold, color: BRAND_ORANGE });
      y -= 16;
      const summary = input.billingSummary;
      const teamsText = `${summary.usedTeamSlots} de ${summary.totalTeamSlots} times em uso`;
      const usersText = summary.hasUnlimitedUsers
        ? `${summary.usedUserSlots} usuários em uso (ilimitado)`
        : `${summary.usedUserSlots} de ${summary.totalUserSlots} usuários em uso`;

      page.drawText(sanitizePdfText(`• Times: ${teamsText}`), {
        x: MARGIN_X,
        y,
        size: 9.5,
        font: regular,
        color: DARK_TEXT,
      });
      page.drawText(sanitizePdfText(`• Usuários: ${usersText}`), {
        x: rightColX,
        y,
        size: 9.5,
        font: regular,
        color: DARK_TEXT,
      });
    }

    // Rodapé institucional
    page.drawLine({
      start: { x: MARGIN_X, y: 54 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 54 },
      thickness: 1,
      color: BORDER_COLOR,
    });
    page.drawText(
      sanitizePdfText(
        `Corretor Studio • Documento gerado automaticamente em ${formatDateTimePtBr(generatedAt)} (horário de Brasília).`,
      ),
      {
        x: MARGIN_X,
        y: 38,
        size: 8.5,
        font: regular,
        color: MUTED_TEXT,
      },
    );

    return pdfDoc.save();
  }

  private buildLineItems(input: InvoicePdfDocumentInput): Array<{ label: string; amount: number }> {
    const summary = input.billingSummary;
    if (!summary) {
      return [
        {
          label: input.invoice.description || input.subscription?.description || "Assinatura Corretor Studio",
          amount: input.invoice.value,
        },
      ];
    }

    const items: Array<{ label: string; amount: number }> = [
      { label: "Plano Base (1 time + 1 usuário)", amount: summary.basePrice },
    ];

    if (summary.billableTeams > 0) {
      const unit = summary.extraTeamsPrice / summary.billableTeams;
      items.push({
        label: `Times adicionais (${summary.billableTeams} x ${formatCurrency(unit)})`,
        amount: summary.extraTeamsPrice,
      });
    }

    if (summary.billableUsers > 0) {
      const unit = summary.extraUsersPrice / summary.billableUsers;
      items.push({
        label: `Usuários adicionais (${summary.billableUsers} x ${formatCurrency(unit)})`,
        amount: summary.extraUsersPrice,
      });
    }

    // Se o valor da fatura divergir do total recorrente atual (ex: fatura avulsa ou pró-rata),
    // registra o ajuste para que os itens somem exatamente o valor cobrado na fatura.
    const itemsSum = items.reduce((acc, item) => acc + item.amount, 0);
    const diff = Math.round((input.invoice.value - itemsSum) * 100) / 100;
    if (Math.abs(diff) >= 0.01) {
      items.push({
        label: diff > 0 ? "Acréscimo / Ajuste proporcional da fatura" : "Desconto / Crédito proporcional",
        amount: diff,
      });
    }

    return items;
  }
}

export const invoicePdfService = new InvoicePdfService();
