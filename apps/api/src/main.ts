import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";
import { ZodValidationPipe } from "./common/zod-validation.pipe";

async function bootstrap() {
  // rawBody: necessário para validar HMAC do webhook AbacatePay.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  app.use(cookieParser());

  app.use(cookieParser());

  app.enableCors({
    origin: [
      "http://localhost:3000",
      "http://localhost:3001",
      process.env.WEB_ORIGIN,
      process.env.ADMIN_ORIGIN,
    ].filter(Boolean) as string[],
    credentials: true,
  });

  app.useGlobalPipes(new ZodValidationPipe());

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}`);
}

void bootstrap();
