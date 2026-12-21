import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { CurrentUserInfo } from '../../modules/auth/auth.types.js';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUserInfo => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { user: CurrentUserInfo }>();
    return request.user;
  },
);
