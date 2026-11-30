import { Module } from "@nestjs/common";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AdminUploadsController } from "./admin-uploads.controller";

@Module({
  imports: [AdminAuthModule],
  controllers: [AdminUploadsController],
})
export class UploadsModule {}
