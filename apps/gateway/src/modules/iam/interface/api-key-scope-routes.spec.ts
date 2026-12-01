import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_KEY_SCOPES } from '../domain/api-key-scope';
import { ApiKeyAuthGuard } from './api-key-auth.guard';
import { MIN_ROLE_KEY, REQUIRED_SCOPE_KEY } from './roles.decorator';

// P-121 (D-055) — TABELA ROTA → ESCOPO executável. Importa TODO `*.controller.ts` de src/modules e
// lê a metadata real dos decorators. Rota que ganhar ou perder escopo quebra este teste até a
// tabela abaixo (e a de docs/INTEGRACAO.md §1.1) serem atualizadas no mesmo PR.
const EXPECTED: Record<string, string> = {
  'GET /api/sessions': 'sessoes:ler',
  'GET /api/sessions/:id': 'sessoes:ler',
  'GET /api/sessions/:id/config': 'sessoes:ler',
  'GET /api/sessions/:id/health': 'saude:ler',
  'GET /api/guardrail/config': 'saude:ler',
  'GET /api/observability/summary': 'saude:ler',
  'GET /api/observability/timeline/:sessionId': 'saude:ler',
  'GET /api/observability/reply-rate/:sessionId': 'saude:ler',
  'GET /api/observability/new-recipients/:sessionId': 'saude:ler',
  'GET /api/sessions/:id/messages': 'mensagens:ler',
  'GET /api/sessions/:id/messages/conversations': 'mensagens:ler',
  'GET /api/sessions/:id/messages/search': 'mensagens:ler',
  'GET /api/sessions/:id/messages/:msgId/media': 'mensagens:ler',
  'POST /api/sessions/:id/messages/text': 'mensagens:enviar',
  'POST /api/sessions/:id/messages/media': 'mensagens:enviar',
  'POST /api/sessions/:id/messages/media-url': 'mensagens:enviar',
  'POST /api/sessions/:id/messages/:msgId/read': 'mensagens:marcar-lida',
  'POST /api/sessions/:id/presence': 'presenca',
  'GET /api/sessions/:id/contacts/directory': 'contatos:ler',
  'GET /api/sessions/:id/contacts/:jid/profile-picture': 'contatos:verificar',
  'POST /api/sessions/:id/contacts/check': 'contatos:verificar',
  'GET /api/sessions/:id/contacts/check-quota': 'contatos:verificar',
  'GET /api/inbox/conversations': 'inbox:ler',
  'GET /api/inbox/messages': 'inbox:ler',
};

interface RouteInfo {
  route: string;
  scope: string | undefined;
  minRole: string | undefined;
  apiKeyReachable: boolean;
}

// `@Get()` grava o caminho '/' — a rota final não tem barra no fim (como o Fastify a registra).
function join2(a: string, b: string): string {
  const joined = `/${[a, b].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined;
}

function controllerFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return controllerFiles(p);
    return e.name.endsWith('.controller.ts') ? [p] : [];
  });
}

async function collectRoutes(): Promise<{
  files: number;
  routes: RouteInfo[];
}> {
  const modulesDir = join(__dirname, '..', '..');
  const files = controllerFiles(modulesDir);
  const routes: RouteInfo[] = [];
  for (const file of files) {
    const mod = (await import(file)) as Record<string, unknown>;
    for (const exported of Object.values(mod)) {
      if (typeof exported !== 'function') continue;
      const base = Reflect.getMetadata(PATH_METADATA, exported) as
        string | undefined;
      if (base === undefined) continue; // não é controller
      const classGuards =
        (Reflect.getMetadata(GUARDS_METADATA, exported) as unknown[]) ?? [];
      const proto = (exported as { prototype: object }).prototype;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = (proto as Record<string, unknown>)[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const verb = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as
          string | undefined;
        if (verb === undefined || path === undefined) continue; // não é rota
        const guards = [
          ...classGuards,
          ...((Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[]) ??
            []),
        ];
        routes.push({
          route: `${RequestMethod[verb]} ${join2('/api', join2(base, path))}`,
          scope: Reflect.getMetadata(REQUIRED_SCOPE_KEY, handler) as
            string | undefined,
          minRole:
            (Reflect.getMetadata(MIN_ROLE_KEY, handler) as
              string | undefined) ??
            (Reflect.getMetadata(MIN_ROLE_KEY, exported) as string | undefined),
          apiKeyReachable: guards.includes(ApiKeyAuthGuard),
        });
      }
    }
  }
  return { files: files.length, routes };
}

describe('P-121 — tabela rota → escopo (metadata real de todos os controllers)', () => {
  it('as rotas com escopo são exatamente as da tabela', async () => {
    const { files, routes } = await collectRoutes();
    // Falha vazia = falha (R6): a varredura tem de enxergar os controllers e as rotas.
    expect(files).toBeGreaterThanOrEqual(20);
    expect(routes.length).toBeGreaterThanOrEqual(100);
    const scoped = Object.fromEntries(
      routes.filter((r) => r.scope).map((r) => [r.route, r.scope]),
    );
    expect(scoped).toEqual(EXPECTED);
  });

  it('toda rota com escopo aceita X-Api-Key, não exige ADMIN/OWNER e usa escopo do catálogo', async () => {
    const { routes } = await collectRoutes();
    for (const r of routes.filter((x) => x.scope)) {
      expect({ route: r.route, reachable: r.apiKeyReachable }).toEqual({
        route: r.route,
        reachable: true,
      });
      expect({ route: r.route, minRole: r.minRole }).toEqual({
        route: r.route,
        minRole: undefined,
      });
      expect(API_KEY_SCOPES as readonly string[]).toContain(r.scope);
    }
  });

  it('todo escopo do catálogo libera ao menos uma rota (nenhum escopo morto)', () => {
    expect(new Set(Object.values(EXPECTED))).toEqual(new Set(API_KEY_SCOPES));
  });

  it('rotas sensíveis seguem sem escopo (negadas para chave restrita)', async () => {
    const { routes } = await collectRoutes();
    const byRoute = new Map(routes.map((r) => [r.route, r]));
    for (const route of [
      'POST /api/sessions',
      'DELETE /api/sessions/:id',
      'PATCH /api/sessions/:id',
      'POST /api/sessions/:id/stop',
      'POST /api/sessions/:id/logout',
      'POST /api/sessions/:id/new-qr',
      'GET /api/sessions/:id/qr',
      'POST /api/sessions/:id/quarantine',
      'PATCH /api/sessions/:id/config',
      'PATCH /api/guardrail/config',
      'GET /api/guardrail/:sessionId',
      'POST /api/webhooks',
      'GET /api/webhooks',
      'PUT /api/sessions/:id/proxy',
      'POST /api/sessions/:id/messages/location',
      'POST /api/sessions/:id/messages/:msgId/forward',
      'POST /api/inbox/sessions/:id/triage',
      'POST /api/campaigns',
      'POST /api/sessions/:id/groups',
    ]) {
      const r = byRoute.get(route);
      expect(r, `rota ${route} não encontrada`).toBeDefined();
      expect({ route, scope: r?.scope }).toEqual({ route, scope: undefined });
    }
  });
});
