import { Module } from "@nestjs/common";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AdminCatalogController } from "./admin-catalog.controller";
import { CatalogService } from "./catalog.service";

@Module({
  imports: [AdminAuthModule],
  controllers: [AdminCatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
