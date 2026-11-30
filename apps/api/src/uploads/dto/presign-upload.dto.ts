import { presignUploadSchema, type PresignUpload } from "@impressaosua/shared";

export class PresignUploadDto {
  static zodSchema = presignUploadSchema;

  folder!: PresignUpload["folder"];
  filename!: PresignUpload["filename"];
  contentType!: PresignUpload["contentType"];
}
