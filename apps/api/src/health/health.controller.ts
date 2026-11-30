import { Controller, Get } from "@nestjs/common";
import {
  healthResponseSchema,
  type HealthResponse,
} from "@impressaosua/shared";

@Controller("health")
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    const payload = {
      status: "ok" as const,
      service: "impressaosua-api",
      timestamp: new Date().toISOString(),
    };

    return healthResponseSchema.parse(payload);
  }
}
