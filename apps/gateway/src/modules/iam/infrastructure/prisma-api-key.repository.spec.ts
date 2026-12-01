import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../infra/prisma/prisma.service';
import { decideApiKeyAccess } from '../domain/api-key-scope';
import { PrismaApiKeyRepository } from './prisma-api-key.repository';

// P-121 (revisão do PR #51): `wa_api_keys.scopes` aceita NULL no banco (migration
// 20260622021044 sem NOT NULL). O repositório normaliza NULL para [] = chave Completa (legado),
// nunca para "restrita sem nada" nem para erro. Prisma falso: só o formato da linha importa.
function row(scopes: string[] | null) {
  return {
    id: 'k1',
    name: 'legada-null',
    prefix: 'cz_abcdefgh',
    hash: 'h',
    scopes,
    lastUsedAt: null,
    revokedAt: null,
    createdAt: new Date('2026-12-01T06:00:00.000Z'),
  };
}

function repoWith(rows: ReturnType<typeof row>[]) {
  const prisma = {
    waApiKey: {
      findUnique: vi.fn(async () => rows[0] ?? null),
      findMany: vi.fn(async () => rows),
    },
  } as unknown as PrismaService;
  return new PrismaApiKeyRepository(prisma);
}

describe('P-121 — PrismaApiKeyRepository normaliza scopes NULL', () => {
  it('findByHash: NULL vira [] e a regra trata como chave Completa (ADMIN)', async () => {
    const record = await repoWith([row(null)]).findByHash('h');
    expect(record?.scopes).toEqual([]);
    expect(decideApiKeyAccess(record!.scopes, undefined, 'ADMIN')).toEqual({
      allowed: true,
      role: 'ADMIN',
    });
  });

  it('list: NULL vira [], escopos gravados passam intactos', async () => {
    const records = await repoWith([
      row(null),
      row(['sessoes:ler', 'mensagens:ler']),
    ]).list();
    expect(records.map((r) => r.scopes)).toEqual([
      [],
      ['sessoes:ler', 'mensagens:ler'],
    ]);
  });
});
