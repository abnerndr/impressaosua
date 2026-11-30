import {
  syncLocalHistorySchema,
  type SyncLocalHistoryInput,
} from "@impressaosua/shared";

export class SyncLocalHistoryDto {
  static zodSchema = syncLocalHistorySchema;

  artProjectIds!: SyncLocalHistoryInput["artProjectIds"];
  anonymousSessionToken?: SyncLocalHistoryInput["anonymousSessionToken"];
}
