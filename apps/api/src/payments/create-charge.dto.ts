import {
  createPaymentChargeSchema,
  type CreatePaymentCharge,
} from "@impressaosua/shared";

/** DTO tipado + schema Zod para o pipe global de validação. */
export class CreateChargeDto {
  static zodSchema = createPaymentChargeSchema;

  method!: CreatePaymentCharge["method"];
}
