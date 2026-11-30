import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeliveryStatus,
  NotificationChannel,
  type ArtStyle,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  EVOLUTION_CLIENT,
  type EvolutionClient,
} from "./evolution-client.interface";
import {
  buildNewQuoteAlertMessage,
  buildQuoteApprovedCustomerMessage,
  normalizeWhatsappNumber,
} from "./whatsapp.templates";

export type NotifyNewQuoteInput = {
  quoteOrderId: string;
  customerName: string;
  customerWhatsapp: string;
  style: ArtStyle;
  optionalPrompt?: string | null;
};

export type NotifyQuoteApprovedInput = {
  quoteOrderId: string;
  customerName: string;
  customerWhatsapp: string;
  finalPrice: number;
  paymentUrl: string;
  /** Admin que aprovou — usado no log de entrega WhatsApp. */
  approvedByAdminId: string;
};

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(EVOLUTION_CLIENT) private readonly evolution: EvolutionClient,
  ) {}

  /**
   * Alerta de novo orçamento: notificação backoffice + WhatsApp
   * para admins ativos com receive_quote_alerts = true.
   */
  async notifyNewQuote(input: NotifyNewQuoteInput) {
    const recipients = await this.prisma.adminUser.findMany({
      where: {
        active: true,
        receiveQuoteAlerts: true,
      },
      select: {
        id: true,
        name: true,
        whatsapp: true,
      },
    });

    const adminBase =
      this.config.get<string>("ADMIN_ORIGIN") ?? "http://localhost:3001";
    const adminQuoteUrl = `${adminBase.replace(/\/$/, "")}/orcamentos/${input.quoteOrderId}`;
    const message = buildNewQuoteAlertMessage({
      quoteId: input.quoteOrderId,
      customerName: input.customerName,
      customerWhatsapp: input.customerWhatsapp,
      style: input.style as never,
      optionalPrompt: input.optionalPrompt,
      adminQuoteUrl,
    });

    const results: Array<{
      adminId: string;
      backofficeNotificationId: string;
      whatsappNotificationId?: string;
      deliveryStatus: DeliveryStatus;
    }> = [];

    for (const admin of recipients) {
      const backoffice = await this.prisma.notification.create({
        data: {
          targetAdminId: admin.id,
          quoteOrderId: input.quoteOrderId,
          channel: NotificationChannel.backoffice,
          message,
          deliveryStatus: DeliveryStatus.sent,
        },
      });

      let whatsappNotificationId: string | undefined;
      let deliveryStatus: DeliveryStatus = DeliveryStatus.pending;

      if (admin.whatsapp) {
        const number = normalizeWhatsappNumber(admin.whatsapp);
        const send = await this.evolution.sendText({ number, text: message });
        deliveryStatus = send.ok ? DeliveryStatus.sent : DeliveryStatus.failed;

        const wa = await this.prisma.notification.create({
          data: {
            targetAdminId: admin.id,
            quoteOrderId: input.quoteOrderId,
            channel: NotificationChannel.whatsapp,
            message,
            deliveryStatus,
          },
        });
        whatsappNotificationId = wa.id;

        if (!send.ok) {
          this.logger.warn(
            `Falha WhatsApp alerta orçamento para admin ${admin.id}: ${send.error}`,
          );
        }
      }

      results.push({
        adminId: admin.id,
        backofficeNotificationId: backoffice.id,
        whatsappNotificationId,
        deliveryStatus,
      });
    }

    return { recipientCount: recipients.length, results };
  }

  /**
   * Mensagem ao cliente após aprovação: valor final + link de pagamento,
   * com log em `notifications` (channel whatsapp + delivery_status).
   */
  async notifyQuoteApproved(input: NotifyQuoteApprovedInput) {
    const message = buildQuoteApprovedCustomerMessage({
      customerName: input.customerName,
      finalPrice: input.finalPrice,
      paymentUrl: input.paymentUrl,
    });

    const number = normalizeWhatsappNumber(input.customerWhatsapp);
    const send = await this.evolution.sendText({ number, text: message });
    const deliveryStatus = send.ok
      ? DeliveryStatus.sent
      : DeliveryStatus.failed;

    const notification = await this.prisma.notification.create({
      data: {
        targetAdminId: input.approvedByAdminId,
        quoteOrderId: input.quoteOrderId,
        channel: NotificationChannel.whatsapp,
        message,
        deliveryStatus,
      },
    });

    if (!send.ok) {
      this.logger.warn(
        `Falha WhatsApp aprovação orçamento ${input.quoteOrderId}: ${send.error}`,
      );
    }

    return {
      notificationId: notification.id,
      deliveryStatus,
      messageId: send.messageId,
      message,
    };
  }
}
