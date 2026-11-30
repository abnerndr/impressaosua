import { z } from "zod";

export const uploadPhotoSchema = z.object({
  /** Conteúdo em data URL (`data:image/...;base64,...`) ou base64 puro. */
  dataUrl: z.string().min(32).max(8_000_000),
  filename: z.string().min(1).max(200).optional(),
});

export type UploadPhotoInput = z.infer<typeof uploadPhotoSchema>;

export class UploadPhotoDto {
  static zodSchema = uploadPhotoSchema;

  dataUrl!: UploadPhotoInput["dataUrl"];
  filename?: UploadPhotoInput["filename"];
}
