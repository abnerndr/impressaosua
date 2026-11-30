import {
  googleIdTokenLoginSchema,
  type GoogleIdTokenLoginInput,
} from "@impressaosua/shared";

export class GoogleIdTokenLoginDto {
  static zodSchema = googleIdTokenLoginSchema;

  idToken!: GoogleIdTokenLoginInput["idToken"];
}
