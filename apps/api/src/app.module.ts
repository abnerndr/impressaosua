import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { QuotesModule } from "./quotes/quotes.module";

@Module({
  imports: [HealthModule, QuotesModule],
})
export class AppModule {}
