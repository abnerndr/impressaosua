import { ConfigService } from "@nestjs/config";
import {
  DeliveryStatus,
  NotificationChannel,
} from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { EvolutionMockClient } from "./evolution-mock.client";
import { WhatsappService } from "./whatsapp.service";
import {
  buildNewQuoteAlertMessage,
  buildQuoteApprovedCustomerMessage,
  normalizeWhatsappNumber,
} from "./whatsapp.templates";

describe("whatsapp.templates", () => {
  it("normaliza número BR sem DDI", () => {
    expect(normalizeWhatsappNumber("(11) 98888-7777")).toBe("5511988887777");
  });

  it("monta alerta de novo orçamento com link do backoffice", () => {
    const text = buildNewQuoteAlertMessage({
      quoteId: "q1",
      customerName: "Maria",
      customerWhatsapp: "+55 11 98888-7777",
      style: "toy_box",
      optionalPrompt: "chapéu vermelho",
      adminQuoteUrl: "http://localhost:3001/orcamentos/q1",
    });

    expect(text).toContain("Novo orçamento");
    expect(text).toContain("Maria");
    expect(text).toContain("Caixa de Brinquedo Colecionável");
    expect(text).toContain("chapéu vermelho");
    expect(text).toContain("http://localhost:3001/orcamentos/q1");
  });

  it("monta mensagem de aprovação com valor e link", () => {
    const text = buildQuoteApprovedCustomerMessage({
      customerName: "Maria",
      finalPrice: 189.9,
      paymentUrl: "http://localhost:3000/pagar/tok-1",
    });

    expect(text).toContain("Maria");
    expect(text).toContain("R$");
    expect(text).toContain("http://localhost:3000/pagar/tok-1");
  });
});

function mockPrisma() {
  return {
    adminUser: {
      findMany: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
  };
}

describe("WhatsappService", () => {
  it("dispara notificação backoffice + WhatsApp aos admins com alerta ativo", async () => {
    const prisma = mockPrisma();
    const evolution = new EvolutionMockClient();
    const config = {
      get: (key: string) =>
        key === "ADMIN_ORIGIN" ? "http://localhost:3001" : undefined,
    } as unknown as ConfigService;

    prisma.adminUser.findMany.mockResolvedValue([
      {
        id: "admin-1",
        name: "Comercial",
        whatsapp: "11999990000",
      },
      {
        id: "admin-2",
        name: "Sem WA",
        whatsapp: null,
      },
    ]);

    let notifSeq = 0;
    prisma.notification.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        notifSeq += 1;
        return { id: `n-${notifSeq}`, ...data };
      },
    );

    const service = new WhatsappService(
      prisma as never,
      config,
      evolution,
    );

    const result = await service.notifyNewQuote({
      quoteOrderId: "quote-1",
      customerName: "João",
      customerWhatsapp: "11988887777",
      style: "vinyl_chibi",
      optionalPrompt: null,
    });

    expect(prisma.adminUser.findMany).toHaveBeenCalledWith({
      where: { active: true, receiveQuoteAlerts: true },
      select: { id: true, name: true, whatsapp: true },
    });

    expect(result.recipientCount).toBe(2);
    expect(evolution.sent).toHaveLength(1);
    expect(evolution.sent[0]?.number).toBe("5511999990000");
    expect(evolution.sent[0]?.text).toContain("João");

    const channels = prisma.notification.create.mock.calls.map(
      (call) => (call[0] as { data: { channel: NotificationChannel } }).data.channel,
    );
    expect(channels).toEqual([
      NotificationChannel.backoffice,
      NotificationChannel.whatsapp,
      NotificationChannel.backoffice,
    ]);

    expect(result.results[0]?.deliveryStatus).toBe(DeliveryStatus.sent);
  });

  it("registra delivery failed quando Evolution falha no alerta", async () => {
    const prisma = mockPrisma();
    const evolution = new EvolutionMockClient();
    evolution.failNext = true;
    const config = {
      get: () => "http://localhost:3001",
    } as unknown as ConfigService;

    prisma.adminUser.findMany.mockResolvedValue([
      { id: "admin-1", name: "A", whatsapp: "5511999990000" },
    ]);
    prisma.notification.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "n-1",
        ...data,
      }),
    );

    const service = new WhatsappService(
      prisma as never,
      config,
      evolution,
    );

    const result = await service.notifyNewQuote({
      quoteOrderId: "quote-2",
      customerName: "Ana",
      customerWhatsapp: "11977776666",
      style: "realistic_miniature",
    });

    expect(result.results[0]?.deliveryStatus).toBe(DeliveryStatus.failed);
    const waCall = prisma.notification.create.mock.calls.find((call) => {
      const data = (call[0] as { data: { channel: NotificationChannel } }).data;
      return data.channel === NotificationChannel.whatsapp;
    });
    expect(
      (waCall?.[0] as { data: { deliveryStatus: DeliveryStatus } }).data
        .deliveryStatus,
    ).toBe(DeliveryStatus.failed);
  });

  it("envia mensagem de aprovação ao cliente e grava log de entrega", async () => {
    const prisma = mockPrisma();
    const evolution = new EvolutionMockClient();
    const config = { get: () => undefined } as unknown as ConfigService;

    prisma.notification.create.mockResolvedValue({ id: "notif-customer-1" });

    const service = new WhatsappService(
      prisma as never,
      config,
      evolution,
    );

    const result = await service.notifyQuoteApproved({
      quoteOrderId: "quote-3",
      customerName: "Pedro",
      customerWhatsapp: "+55 21 98888-1111",
      finalPrice: 250,
      paymentUrl: "http://localhost:3000/pagar/abc",
      approvedByAdminId: "admin-approver",
    });

    expect(evolution.sent).toHaveLength(1);
    expect(evolution.sent[0]?.number).toBe("5521988881111");
    expect(evolution.sent[0]?.text).toContain("Pedro");
    expect(evolution.sent[0]?.text).toContain("http://localhost:3000/pagar/abc");

    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        targetAdminId: "admin-approver",
        quoteOrderId: "quote-3",
        channel: NotificationChannel.whatsapp,
        message: expect.stringContaining("Valor final") as string,
        deliveryStatus: DeliveryStatus.sent,
      },
    });
    expect(result.deliveryStatus).toBe(DeliveryStatus.sent);
    expect(result.notificationId).toBe("notif-customer-1");
  });
});
