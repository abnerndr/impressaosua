import {
  approveArtModelRequestSchema,
  type ApproveArtModelRequest,
} from "@impressaosua/shared";

export class ApproveModelDto {
  static zodSchema = approveArtModelRequestSchema;

  modelId!: ApproveArtModelRequest["modelId"];
}
