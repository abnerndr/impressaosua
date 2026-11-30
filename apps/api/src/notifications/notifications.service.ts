import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForAdmin(adminId: string, unreadOnly = false) {
    const items = await this.prisma.notification.findMany({
      where: {
        targetAdminId: adminId,
        channel: "backoffice",
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return items.map((n) => ({
      id: n.id,
      quoteOrderId: n.quoteOrderId,
      channel: n.channel,
      message: n.message,
      readAt: n.readAt?.toISOString() ?? null,
      deliveryStatus: n.deliveryStatus,
      createdAt: n.createdAt.toISOString(),
    }));
  }

  async markRead(adminId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, targetAdminId: adminId },
    });

    if (!existing) {
      throw new NotFoundException("Notificação não encontrada");
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });

    return {
      id: updated.id,
      quoteOrderId: updated.quoteOrderId,
      channel: updated.channel,
      message: updated.message,
      readAt: updated.readAt?.toISOString() ?? null,
      deliveryStatus: updated.deliveryStatus,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAllRead(adminId: string) {
    const result = await this.prisma.notification.updateMany({
      where: {
        targetAdminId: adminId,
        channel: "backoffice",
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    return { updated: result.count };
  }
}
