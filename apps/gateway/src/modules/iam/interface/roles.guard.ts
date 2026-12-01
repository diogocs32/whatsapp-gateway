import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { decideApiKeyAccess, type ApiKeyScope } from '../domain/api-key-scope';
import { roleMeets, type Role } from '../domain/role';
import type { ApiKeyPrincipal } from './api-key-auth.guard';
import type { JwtPayload } from './auth.guard';
import { MIN_ROLE_KEY, REQUIRED_SCOPE_KEY } from './roles.decorator';

// Autorização por papel (RBAC). Roda DEPOIS do guard de autenticação (ApiKeyAuthGuard/JwtAuthGuard)
// no mesmo @UseGuards — então req.user (JWT) ou req.apiKey já está populado.
//
// Papel mínimo exigido por endpoint:
//   1) @MinRole(...) explícito (no método ou na classe) tem prioridade — usado p/ exigir ADMIN
//      (infra: webhooks/proxies/api-keys, e criar/remover sessão);
//   2) sem @MinRole, o default vem do VERBO HTTP: leitura (GET/HEAD/OPTIONS) exige VIEWER,
//      escrita (POST/PUT/PATCH/DELETE) exige OPERATOR.
//
// Chave de API (P-121, D-055 — substitui a antiga "decisão de produto: toda API key = ADMIN"):
//   - `scopes` vazio (legada/"Completa") → ADMIN, como sempre (opera + administra recursos via API,
//     mas não acessa IAM/usuários, que ficam só no JWT do painel);
//   - `scopes` não vazio (restrita) → OPERATOR, e só em rota com @RequiresScope contido na chave e
//     papel mínimo ≤ OPERATOR; qualquer outra rota → 403 com o motivo (regra em decideApiKeyAccess).
// O JWT do painel não muda.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const explicit = this.reflector.getAllAndOverride<Role | undefined>(
      MIN_ROLE_KEY,
      [context.getHandler(), context.getClass()],
    );

    const req = context.switchToHttp().getRequest<
      FastifyRequest & {
        user?: JwtPayload;
        apiKey?: ApiKeyPrincipal;
      }
    >();

    const method = (req.method ?? 'GET').toUpperCase();
    const isRead =
      method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const required: Role = explicit ?? (isRead ? 'VIEWER' : 'OPERATOR');

    let role: Role | undefined;
    if (req.apiKey) {
      // Só o HANDLER: escopo na classe não libera nada (allowlist explícita por rota).
      const routeScope = this.reflector.get<ApiKeyScope | undefined>(
        REQUIRED_SCOPE_KEY,
        context.getHandler(),
      );
      const access = decideApiKeyAccess(
        req.apiKey.scopes,
        routeScope,
        required,
      );
      if (!access.allowed) throw new ForbiddenException(access.message);
      role = access.role;
    } else {
      role = req.user?.role as Role | undefined;
    }

    if (!role) {
      throw new UnauthorizedException('Não autenticado');
    }
    if (!roleMeets(role, required)) {
      throw new ForbiddenException(
        `Acesso negado: requer papel ${required} ou superior`,
      );
    }
    return true;
  }
}
