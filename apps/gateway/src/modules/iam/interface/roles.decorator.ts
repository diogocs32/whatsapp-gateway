import { SetMetadata } from '@nestjs/common';
import type { ApiKeyScope } from '../domain/api-key-scope';
import type { Role } from '../domain/role';

export const MIN_ROLE_KEY = 'minRole';
export const REQUIRED_SCOPE_KEY = 'requiredApiKeyScope';

// Define o papel MÍNIMO exigido para um handler/controller (RBAC hierárquico — ver roleMeets).
// Usado junto do RolesGuard. Pode ir na classe (default do controller) e ser sobreposto por método.
export const MinRole = (role: Role) => SetMetadata(MIN_ROLE_KEY, role);

// P-121 (D-055) — libera a rota para chave de API RESTRITA que tenha este escopo (catálogo em
// iam/domain/api-key-scope.ts). Só no MÉTODO (tipado como MethodDecorator; o RolesGuard lê só o
// handler): a tabela rota → escopo fica explícita rota a rota e rota nova nasce NEGADA para chave
// restrita. Não muda nada para o JWT do painel nem para a chave legada (scopes vazio = ADMIN).
// Rota de papel ADMIN/OWNER continua negada para chave restrita mesmo com o decorator.
export const RequiresScope = (scope: ApiKeyScope): MethodDecorator =>
  SetMetadata(REQUIRED_SCOPE_KEY, scope);
