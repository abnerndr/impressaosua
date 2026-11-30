import {
  updatePrintStatusSchema,
  type UpdatePrintStatus,
} from "@impressaosua/shared";

export class UpdatePrintStatusDto {
  static zodSchema = updatePrintStatusSchema;

  status!: UpdatePrintStatus["status"];
}
