import type { AuthUser } from '@workspace/api-zod';
import { type NextFunction, type Request, type Response } from 'express';

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;

      user?: User | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

export function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request['isAuthenticated'];

  // Explicitly public demo personas, not real staff authorization.
  const demoRole = req.cookies?.fs_demo_role;
  if (demoRole === 'user' || demoRole === 'admin') {
    req.user = {
      id: `demo-${demoRole}`,
      email: null,
      firstName: 'Demo',
      lastName: demoRole === 'admin' ? 'Admin' : 'User',
      profileImageUrl: null,
    };
  }

  next();
}
