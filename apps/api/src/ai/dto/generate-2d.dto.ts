import {
  generate2dRequestSchema,
  type Generate2dRequest,
} from "@impressaosua/shared";

export class Generate2dDto {
  static zodSchema = generate2dRequestSchema;

  sourcePhotoUrl!: Generate2dRequest["sourcePhotoUrl"];
  style!: Generate2dRequest["style"];
  optionalPrompt?: Generate2dRequest["optionalPrompt"];
}
