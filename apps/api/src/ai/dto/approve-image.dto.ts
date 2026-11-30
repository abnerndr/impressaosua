import {
  approveArtImageRequestSchema,
  type ApproveArtImageRequest,
} from "@impressaosua/shared";

export class ApproveImageDto {
  static zodSchema = approveArtImageRequestSchema;

  imageId!: ApproveArtImageRequest["imageId"];
}
