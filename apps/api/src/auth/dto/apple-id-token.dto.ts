import {
  appleIdTokenLoginSchema,
  type AppleIdTokenLoginInput,
} from "@impressaosua/shared";

export class AppleIdTokenLoginDto {
  static zodSchema = appleIdTokenLoginSchema;

  idToken!: AppleIdTokenLoginInput["idToken"];
  fullName?: AppleIdTokenLoginInput["fullName"];
}
