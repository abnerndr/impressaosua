import {
  BadRequestException,
  type ArgumentMetadata,
  type PipeTransform,
} from "@nestjs/common";
import type { ZodTypeAny } from "zod";

/**
 * Pipe global: quando o metatype expõe `zodSchema`, valida o body/query/param.
 * Controllers usam classes DTO com `static zodSchema = schema`.
 */
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    const schema = this.getSchema(metadata.metatype);
    if (!schema) {
      return value;
    }

    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    return parsed.data;
  }

  private getSchema(
    metatype?: ArgumentMetadata["metatype"],
  ): ZodTypeAny | undefined {
    if (!metatype) {
      return undefined;
    }

    const candidate = (
      metatype as { zodSchema?: ZodTypeAny }
    ).zodSchema;

    return candidate;
  }
}
