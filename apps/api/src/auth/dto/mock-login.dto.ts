import { mockLoginSchema, type MockLoginInput } from "@impressaosua/shared";

export class MockLoginDto {
  static zodSchema = mockLoginSchema;

  provider!: MockLoginInput["provider"];
  email!: MockLoginInput["email"];
  name?: MockLoginInput["name"];
  providerUserId?: MockLoginInput["providerUserId"];
}
