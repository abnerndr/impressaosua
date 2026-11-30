import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthenticatedCustomerRequest } from "./customer-auth.guard";

export const CurrentCustomer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx
      .switchToHttp()
      .getRequest<AuthenticatedCustomerRequest>();
    return request.customer;
  },
);
