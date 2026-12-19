import {
  Inject,
  Injectable,
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";

import { AppError } from "../common/app-error.js";
import { USER_COOKIE_NAME } from "./auth.constants.js";
import { AuthService } from "./auth.service.js";
import type { AuthUser, AuthenticatedRequest } from "./auth.types.js";
import { readCookie } from "./cookies.js";

async function authenticate(
  auth: AuthService,
  context: ExecutionContext,
  allowGuest: boolean,
): Promise<boolean> {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  const token = readCookie(request.headers.cookie, USER_COOKIE_NAME);
  const user = token === null ? null : await auth.resolveSession(token);
  if (user === null || (user.guest && !allowGuest)) {
    throw new AppError(401, "unauthorized", "Bạn cần xác nhận email để tiếp tục.");
  }
  request.authUser = user;
  return true;
}

@Injectable()
export class UserSessionGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return authenticate(this.auth, context, false);
  }
}

@Injectable()
export class LearnerSessionGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return authenticate(this.auth, context, true);
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (request.authUser === undefined) {
    throw new AppError(401, "unauthorized", "Bạn cần xác nhận email để tiếp tục.");
  }
  return request.authUser;
});
