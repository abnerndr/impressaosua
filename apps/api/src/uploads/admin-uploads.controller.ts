import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { StorageService } from "../storage/storage.service";
import { PresignUploadDto } from "./dto/presign-upload.dto";

@Controller("admin/uploads")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminUploadsController {
  constructor(private readonly storage: StorageService) {}

  @Post("presign")
  async presign(@Body() body: PresignUploadDto) {
    const key = this.storage.buildObjectKey(
      body.folder,
      body.filename,
      body.contentType,
    );
    const uploadUrl = await this.storage.getSignedUploadUrl(
      key,
      body.contentType,
    );
    const publicUrl = this.storage.getPublicUrl(key);

    return {
      key,
      uploadUrl,
      publicUrl,
      contentType: body.contentType,
      expiresInSeconds: 900,
    };
  }
}
