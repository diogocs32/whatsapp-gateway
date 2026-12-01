import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ApiKeyService } from '../application/api-key.service';
import { API_KEY_PRESETS } from '../domain/api-key-scope';
import { ApiKeysController } from './api-keys.controller';

// Controller real com service falso: só a validação e a resolução de preset/escopos (P-121) são
// observadas — o que chega ao service é o que vai para `wa_api_keys.scopes`.
function setup() {
  const create = vi.fn(
    async (name: string, scopes: readonly string[] = []) => ({
      id: 'k1',
      name,
      prefix: 'cz_abcdefgh',
      key: 'cz_segredo',
      scopes: [...scopes],
    }),
  );
  const service = { create } as unknown as ApiKeyService;
  return { controller: new ApiKeysController(service), create };
}

async function badRequest(body: unknown): Promise<string> {
  const { controller, create } = setup();
  const err = await controller.create(body).then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(BadRequestException);
  expect(create).not.toHaveBeenCalled();
  return (err as BadRequestException).message;
}

describe('P-121 — POST /api/api-keys (validação do create)', () => {
  it('só o nome (contrato de antes) cria a chave Completa: scopes []', async () => {
    const { controller, create } = setup();
    const res = await controller.create({ name: 'n8n-producao' });
    expect(create).toHaveBeenCalledExactlyOnceWith('n8n-producao', []);
    expect(res.scopes).toEqual([]);
  });

  it.each(['atendimento-ia', 'somente-leitura', 'completo'] as const)(
    'preset %s grava os escopos do preset',
    async (preset) => {
      const { controller, create } = setup();
      await controller.create({ name: 'k', preset });
      expect(create).toHaveBeenCalledExactlyOnceWith('k', [
        ...API_KEY_PRESETS[preset],
      ]);
    },
  );

  it('scopes explícito: sem repetição e na ordem do catálogo', async () => {
    const { controller, create } = setup();
    await controller.create({
      name: 'k',
      scopes: ['presenca', 'mensagens:ler', 'presenca'],
    });
    expect(create).toHaveBeenCalledExactlyOnceWith('k', [
      'mensagens:ler',
      'presenca',
    ]);
  });

  it('escopo desconhecido → 400 citando o valor e a lista válida', async () => {
    const msg = await badRequest({
      name: 'k',
      scopes: ['mensagens:ler', 'webhooks:gerenciar'],
    });
    expect(msg).toMatch(/^Escopo desconhecido: webhooks:gerenciar \(válidos: /);
    expect(msg).toContain('mensagens:enviar');
  });

  it('scopes vazio → 400 (vazio não pode virar acesso total por engano)', async () => {
    expect(await badRequest({ name: 'k', scopes: [] })).toBe(
      'scopes vazio: informe ao menos um escopo, ou omita para criar a chave Completa',
    );
  });

  it('preset e scopes juntos → 400', async () => {
    expect(
      await badRequest({
        name: 'k',
        preset: 'somente-leitura',
        scopes: ['sessoes:ler'],
      }),
    ).toBe('Informe preset OU scopes, não os dois');
  });

  it('preset desconhecido → 400 com os nomes válidos', async () => {
    expect(await badRequest({ name: 'k', preset: 'admin' })).toBe(
      'preset inválido: use atendimento-ia | somente-leitura | completo',
    );
  });

  it.each([
    ['string', 'mensagens:ler'],
    ['número', [1]],
    ['null', null],
  ])('scopes com tipo errado (%s) → 400', async (_name, scopes) => {
    await badRequest({ name: 'k', scopes });
  });

  it('nome continua obrigatório (1..60)', async () => {
    await badRequest({ preset: 'atendimento-ia' });
    await badRequest({ name: '', preset: 'atendimento-ia' });
    await badRequest({ name: 'x'.repeat(61) });
  });
});
