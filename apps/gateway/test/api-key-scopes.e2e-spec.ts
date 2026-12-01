import type {
  ApiKeyDto,
  CreatedApiKeyDto,
  CreateApiKeyRequest,
} from '@whatsapp-gateway/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { API_KEY_PRESETS } from '../src/modules/iam/domain/api-key-scope';
import { sha512 } from '../src/shared-kernel/crypto';
import { newId } from '../src/shared-kernel/ulid';
import { createTestApp, fakeSessionManager, inject, login } from './setup-app';

// P-121 (D-055) — chave de API com escopo pela HTTP REAL (app inteiro, Postgres/Redis de dev, só o
// SessionManager falso: nenhuma conta/QR/envio real). Sessão sintética STOPPED/autostart=false.
// Prova: criar "atendimento-ia" pela API → rota permitida 2xx e proibida 403; chave legada
// (só `name`, como o node n8n 0.4.1 usa) continua com acesso total; as 11 ferramentas de
// docs/ia/ferramentas.json cabem no preset "atendimento-ia".
interface Tool {
  name: string;
  http: {
    method: string;
    path: string;
    body_fixed: Record<string, unknown>;
    escopo: string;
  };
}

const tools = (
  JSON.parse(
    readFileSync(join(__dirname, '../../../docs/ia/ferramentas.json'), 'utf8'),
  ) as { ferramentas: Tool[] }
).ferramentas;

describe('P-121 — chaves de API com escopo (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let token: string;
  const sessionId = newId();
  const sessionName = `p121-${sessionId.toLowerCase()}`;
  const keyPrefix = `p121-e2e-${sessionId.toLowerCase()}`;
  const to = '5511999999999';
  const manager = {
    ...fakeSessionManager,
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    sendText: vi.fn(async () => ({
      keyId: 'P121-SENT',
      jid: `${to}@s.whatsapp.net`,
    })),
  };
  const keys: Record<string, CreatedApiKeyDto> = {};

  const panel = () => ({ authorization: `Bearer ${token}` });
  const createKey = (payload: Partial<CreateApiKeyRequest> | unknown) =>
    inject(app, {
      method: 'POST',
      url: '/api/api-keys',
      headers: { ...panel(), 'content-type': 'application/json' },
      payload,
    });
  const call = (k: string, method: string, url: string, payload?: unknown) =>
    inject(app, {
      method,
      url,
      headers: {
        'x-api-key': k,
        ...(payload !== undefined
          ? { 'content-type': 'application/json' }
          : {}),
      },
      ...(payload !== undefined ? { payload } : {}),
    });

  beforeAll(async () => {
    app = await createTestApp(manager);
    prisma = app.get(PrismaService);
    token = await login(app);
    await prisma.waSession.create({
      data: {
        id: sessionId,
        name: sessionName,
        status: 'STOPPED',
        autostart: false,
      },
    });
    for (const [label, body] of [
      ['ia', { name: `${keyPrefix}-ia`, preset: 'atendimento-ia' }],
      ['leitura', { name: `${keyPrefix}-leitura`, preset: 'somente-leitura' }],
      ['legado', { name: `${keyPrefix}-legado` }],
      ['inbox', { name: `${keyPrefix}-inbox`, scopes: ['inbox:ler'] }],
    ] as const) {
      const res = await createKey(body);
      expect(res.statusCode).toBe(201);
      keys[label] = res.json();
    }
  });

  afterAll(async () => {
    try {
      expect(manager.remove).not.toHaveBeenCalled();
      expect(
        await prisma.waSession.findUnique({ where: { id: sessionId } }),
      ).toMatchObject({ name: sessionName, autostart: false });
    } finally {
      try {
        await prisma.waApiKey.deleteMany({
          where: { name: { startsWith: keyPrefix } },
        });
        await prisma.waSession.deleteMany({ where: { id: sessionId } });
      } finally {
        await app.close();
      }
    }
  });

  describe('criação e listagem (painel)', () => {
    it('preset grava os escopos; só `name` grava [] (Completa); resposta e banco batem', async () => {
      expect(keys.ia.scopes).toEqual([...API_KEY_PRESETS['atendimento-ia']]);
      expect(keys.leitura.scopes).toEqual([
        ...API_KEY_PRESETS['somente-leitura'],
      ]);
      expect(keys.legado.scopes).toEqual([]);
      expect(keys.legado.key).toMatch(/^cz_/);
      const row = await prisma.waApiKey.findUniqueOrThrow({
        where: { id: keys.ia.id },
      });
      expect(row.scopes).toEqual([...API_KEY_PRESETS['atendimento-ia']]);
    });

    it('listagem devolve `scopes` de cada chave', async () => {
      const res = await inject(app, {
        method: 'GET',
        url: '/api/api-keys',
        headers: panel(),
      });
      expect(res.statusCode).toBe(200);
      const mine = (res.json() as ApiKeyDto[]).filter((k) =>
        k.name.startsWith(keyPrefix),
      );
      expect(Object.fromEntries(mine.map((k) => [k.name, k.scopes]))).toEqual({
        [`${keyPrefix}-ia`]: [...API_KEY_PRESETS['atendimento-ia']],
        [`${keyPrefix}-leitura`]: [...API_KEY_PRESETS['somente-leitura']],
        [`${keyPrefix}-legado`]: [],
        [`${keyPrefix}-inbox`]: ['inbox:ler'],
      });
    });

    it.each([
      [
        'escopo desconhecido',
        { scopes: ['webhooks:gerenciar'] },
        /^Escopo desconhecido: webhooks:gerenciar/,
      ],
      ['scopes vazio', { scopes: [] }, /^scopes vazio/],
      [
        'preset e scopes',
        { preset: 'completo', scopes: ['sessoes:ler'] },
        /^Informe preset OU scopes/,
      ],
      ['preset inválido', { preset: 'root' }, /^preset inválido/],
    ])('%s → 400 sem criar chave', async (_name, extra, message) => {
      const name = `${keyPrefix}-invalida`;
      const res = await createKey({ name, ...extra });
      expect(res.statusCode).toBe(400);
      expect(res.json().message).toMatch(message);
      expect(await prisma.waApiKey.count({ where: { name } })).toBe(0);
    });
  });

  describe('chave restrita "atendimento-ia"', () => {
    it('rota permitida: lista sessões (200) e envia texto (201)', async () => {
      const list = await call(keys.ia.key, 'GET', '/api/sessions');
      expect(list.statusCode).toBe(200);
      expect(
        (list.json() as { name: string }[]).some((s) => s.name === sessionName),
      ).toBe(true);

      const sent = await call(
        keys.ia.key,
        'POST',
        `/api/sessions/${sessionName}/messages/text`,
        { to, text: 'resposta da IA', cold: false },
      );
      expect(sent.statusCode).toBe(201);
      expect(sent.json()).toMatchObject({ id: 'P121-SENT', deduped: false });
      expect(manager.sendText).toHaveBeenCalledTimes(1);
    });

    // Corpos INVÁLIDOS de propósito: se a autorização quebrar, a rota responde 400 sem criar webhook
    // nem mudar o guard-rail global do banco de dev (o 403 tem de vir antes da validação).
    it.each([
      [
        'DELETE',
        `/api/sessions/{s}`,
        undefined,
        /^Rota de administração não disponível para chave restrita \(requer papel ADMIN\)/,
      ],
      [
        'POST',
        '/api/webhooks',
        { url: 'nao-e-url', events: [] },
        /^Rota de administração/,
      ],
      ['GET', '/api/webhooks', undefined, /^Rota de administração/],
      [
        'PATCH',
        '/api/guardrail/config',
        { nmin: -1 },
        /^Rota de administração/,
      ],
      [
        'POST',
        `/api/sessions/{s}/stop`,
        undefined,
        /^Rota não disponível para chave restrita/,
      ],
      [
        'GET',
        `/api/sessions/{s}/qr`,
        undefined,
        /^Rota não disponível para chave restrita/,
      ],
      [
        'POST',
        `/api/sessions/{s}/messages/location`,
        { to, latitude: 'x' },
        /^Rota não disponível para chave restrita/,
      ],
      [
        'GET',
        '/api/inbox/conversations',
        undefined,
        /^Chave sem permissão para esta ação: requer escopo inbox:ler$/,
      ],
    ])(
      'rota proibida: %s %s → 403 com motivo',
      async (method, url, payload, message) => {
        const res = await call(
          keys.ia.key,
          method,
          url.replace('{s}', sessionName),
          payload,
        );
        expect(res.statusCode).toBe(403);
        expect(res.json().message).toMatch(message);
      },
    );

    it('nenhum efeito das rotas proibidas: sessão não parou nem foi apagada', () => {
      expect(manager.stop).not.toHaveBeenCalled();
      expect(manager.remove).not.toHaveBeenCalled();
    });

    it('rotas do painel (JWT) seguem fora do alcance de qualquer API key: 401', async () => {
      for (const k of [keys.ia.key, keys.legado.key]) {
        const res = await call(k, 'GET', '/api/api-keys');
        expect(res.statusCode).toBe(401);
      }
    });

    it('as 11 ferramentas de docs/ia/ferramentas.json passam pela autorização', async () => {
      expect(tools).toHaveLength(11);
      for (const tool of tools) {
        const url = tool.http.path
          .replace('{sessao}', sessionName)
          .replace('{msgId}', 'P121-INEXISTENTE');
        // Corpo vazio: a autorização roda ANTES da validação, então o que importa é não ser 401/403
        // (400 de corpo, 404 de mensagem e 200 de leitura provam que a rota foi alcançada).
        const payload = tool.http.method === 'GET' ? undefined : {};
        const res = await call(keys.ia.key, tool.http.method, url, payload);
        expect({
          tool: tool.name,
          barrada: [401, 403].includes(res.statusCode),
        }).toEqual({ tool: tool.name, barrada: false });
        // O `escopo` declarado no JSON está no preset e é o que a rota exige de verdade: uma chave
        // só com `inbox:ler` recebe 403 citando exatamente esse escopo.
        expect(API_KEY_PRESETS['atendimento-ia']).toContain(tool.http.escopo);
        const denied = await call(
          keys.inbox.key,
          tool.http.method,
          url,
          payload,
        );
        expect({
          tool: tool.name,
          status: denied.statusCode,
          message: denied.json().message,
        }).toEqual({
          tool: tool.name,
          status: 403,
          message: `Chave sem permissão para esta ação: requer escopo ${tool.http.escopo}`,
        });
      }
    });
  });

  describe('chave restrita "somente-leitura"', () => {
    it('lê a caixa única (200), mas não envia (403 pelo escopo)', async () => {
      const inbox = await call(keys.leitura.key, 'GET', '/api/inbox/messages');
      expect(inbox.statusCode).toBe(200);
      const sent = await call(
        keys.leitura.key,
        'POST',
        `/api/sessions/${sessionName}/messages/text`,
        { to, text: 'não deveria sair', cold: false },
      );
      expect(sent.statusCode).toBe(403);
      expect(sent.json().message).toBe(
        'Chave sem permissão para esta ação: requer escopo mensagens:enviar',
      );
      expect(manager.sendText).toHaveBeenCalledTimes(1); // só o envio da chave "atendimento-ia"
    });
  });

  describe('chave legada (scopes vazio) — R0', () => {
    it('continua com acesso total: rotas ADMIN, sem escopo e com escopo', async () => {
      const k = keys.legado.key;
      expect((await call(k, 'GET', '/api/webhooks')).statusCode).toBe(200);
      expect((await call(k, 'GET', '/api/guardrail/config')).statusCode).toBe(
        200,
      );
      expect(
        (await call(k, 'GET', `/api/sessions/${sessionName}/qr`)).statusCode,
      ).toBe(200);
      // PATCH com o MESMO nome = 200 sem escrever (ADMIN, E30).
      const same = await call(k, 'PATCH', `/api/sessions/${sessionName}`, {
        name: sessionName,
      });
      expect(same.statusCode).toBe(200);
      const stop = await call(k, 'POST', `/api/sessions/${sessionName}/stop`);
      expect(stop.statusCode).toBe(201);
      expect(manager.stop).toHaveBeenCalledTimes(1);
      const inbox = await call(k, 'GET', '/api/inbox/conversations');
      expect(inbox.statusCode).toBe(200);
    });

    // Revisão do PR #51: a coluna aceita NULL (migration 20260622021044 sem NOT NULL). Linha
    // gravada direto no Postgres com NULL = chave Completa, como []; nunca 500 nem "restrita".
    it('scopes NULL no banco = chave Completa (ADMIN) e lista com []', async () => {
      const raw = `cz_p121null${sessionId.toLowerCase()}`;
      const id = newId();
      await prisma.$executeRaw`INSERT INTO wa_api_keys (id, name, prefix, hash, scopes, "createdAt")
        VALUES (${id}, ${`${keyPrefix}-null`}, ${raw.slice(0, 11)}, ${sha512(raw)}, NULL, now())`;
      const [{ isNull }] = await prisma.$queryRaw<{ isNull: boolean }[]>`
        SELECT scopes IS NULL AS "isNull" FROM wa_api_keys WHERE id = ${id}`;
      expect(isNull).toBe(true);
      expect((await call(raw, 'GET', '/api/webhooks')).statusCode).toBe(200);
      const list = await inject(app, {
        method: 'GET',
        url: '/api/api-keys',
        headers: panel(),
      });
      expect(
        (list.json() as ApiKeyDto[]).find((k) => k.id === id)?.scopes,
      ).toEqual([]);
    });
  });
});
