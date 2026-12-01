import type {
  API_KEY_PRESETS as CONTRACT_API_KEY_PRESETS,
  API_KEY_SCOPES as CONTRACT_API_KEY_SCOPES,
  ApiKeyPreset as ContractApiKeyPreset,
} from '@whatsapp-gateway/contracts';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_KEY_DENIED,
  API_KEY_PRESET_NAMES,
  API_KEY_PRESETS,
  API_KEY_SCOPES,
  canonicalScopes,
  decideApiKeyAccess,
  isApiKeyScope,
  scopesForCreate,
  type ApiKeyPreset,
} from './api-key-scope';
import { ROLES, type Role } from './role';

describe('P-121 — catálogo de escopos de chave de API', () => {
  // O tsc do gateway inclui este spec (o Vitest/SWC sozinho não confere tipos): se o espelho em
  // packages/contracts divergir de UM valor ou da ordem, `npx tsc --noEmit` quebra.
  it('packages/contracts espelha exatamente o catálogo e os presets do domínio', () => {
    expectTypeOf<typeof API_KEY_SCOPES>().toEqualTypeOf<
      typeof CONTRACT_API_KEY_SCOPES
    >();
    expectTypeOf<typeof API_KEY_PRESETS>().toEqualTypeOf<
      typeof CONTRACT_API_KEY_PRESETS
    >();
    expectTypeOf<ApiKeyPreset>().toEqualTypeOf<ContractApiKeyPreset>();
    expectTypeOf<
      (typeof API_KEY_PRESET_NAMES)[number]
    >().toEqualTypeOf<ApiKeyPreset>();
  });

  it('catálogo sem repetição; presets só com escopos do catálogo, na ordem dele', () => {
    expect(new Set(API_KEY_SCOPES).size).toBe(API_KEY_SCOPES.length);
    expect([...API_KEY_PRESET_NAMES].sort()).toEqual(
      Object.keys(API_KEY_PRESETS).sort(),
    );
    for (const name of API_KEY_PRESET_NAMES) {
      const scopes = API_KEY_PRESETS[name];
      expect(canonicalScopes(scopes)).toEqual([...scopes]);
    }
  });

  it('completo = vazio (legado); somente-leitura não envia, não marca lida, não verifica número', () => {
    expect(API_KEY_PRESETS.completo).toEqual([]);
    const leitura: readonly string[] = API_KEY_PRESETS['somente-leitura'];
    for (const s of [
      'mensagens:enviar',
      'mensagens:marcar-lida',
      'presenca',
      'contatos:verificar',
    ]) {
      expect(leitura).not.toContain(s);
    }
    expect(leitura.every((s) => s.endsWith(':ler'))).toBe(true);
  });

  it('isApiKeyScope e canonicalScopes (dedup + ordem do catálogo)', () => {
    expect(isApiKeyScope('mensagens:enviar')).toBe(true);
    expect(isApiKeyScope('MENSAGENS:ENVIAR')).toBe(false);
    expect(isApiKeyScope('webhooks:gerenciar')).toBe(false);
    expect(
      canonicalScopes(['presenca', 'sessoes:ler', 'presenca', 'mensagens:ler']),
    ).toEqual(['sessoes:ler', 'mensagens:ler', 'presenca']);
  });

  it('scopesForCreate: nada = [] (Completa), preset = cópia do preset, lista = canônica', () => {
    expect(scopesForCreate({})).toEqual([]);
    expect(scopesForCreate({ preset: 'completo' })).toEqual([]);
    const ia = scopesForCreate({ preset: 'atendimento-ia' });
    expect(ia).toEqual([...API_KEY_PRESETS['atendimento-ia']]);
    ia.push('inbox:ler'); // cópia: mexer no retorno não altera o preset
    expect(API_KEY_PRESETS['atendimento-ia']).not.toContain('inbox:ler');
    expect(
      scopesForCreate({ scopes: ['inbox:ler', 'saude:ler', 'inbox:ler'] }),
    ).toEqual(['saude:ler', 'inbox:ler']);
  });
});

describe('P-121 — decideApiKeyAccess (regra do RolesGuard para X-Api-Key)', () => {
  it('chave legada (scopes vazio) = ADMIN em qualquer rota, com ou sem escopo', () => {
    for (const required of ROLES) {
      expect(decideApiKeyAccess([], undefined, required)).toEqual({
        allowed: true,
        role: 'ADMIN',
      });
      expect(decideApiKeyAccess([], 'mensagens:enviar', required)).toEqual({
        allowed: true,
        role: 'ADMIN',
      });
    }
  });

  it('restrita passa como OPERATOR na rota cujo escopo ela tem', () => {
    for (const required of ['VIEWER', 'OPERATOR'] as Role[]) {
      expect(
        decideApiKeyAccess(
          ['mensagens:ler', 'mensagens:enviar'],
          'mensagens:enviar',
          required,
        ),
      ).toEqual({ allowed: true, role: 'OPERATOR' });
    }
  });

  it('restrita: rota sem escopo declarado = negada (deny by default)', () => {
    expect(
      decideApiKeyAccess([...API_KEY_SCOPES], undefined, 'OPERATOR'),
    ).toEqual({ allowed: false, message: API_KEY_DENIED.noScope });
    expect(decideApiKeyAccess(['sessoes:ler'], undefined, 'VIEWER')).toEqual({
      allowed: false,
      message: API_KEY_DENIED.noScope,
    });
  });

  it('restrita: escopo faltando = negada, dizendo qual escopo a rota exige', () => {
    const r = decideApiKeyAccess(
      ['mensagens:ler'],
      'mensagens:enviar',
      'OPERATOR',
    );
    expect(r).toEqual({
      allowed: false,
      message:
        'Chave sem permissão para esta ação: requer escopo mensagens:enviar',
    });
  });

  it('restrita: rota ADMIN/OWNER negada mesmo que declare um escopo que a chave tem', () => {
    for (const required of ['ADMIN', 'OWNER'] as Role[]) {
      for (const routeScope of [undefined, 'sessoes:ler'] as const) {
        expect(
          decideApiKeyAccess([...API_KEY_SCOPES], routeScope, required),
        ).toEqual({
          allowed: false,
          message: API_KEY_DENIED.admin(required),
        });
      }
    }
  });

  it('escopo gravado fora do catálogo não libera nada (falha fechada)', () => {
    expect(
      decideApiKeyAccess(['webhooks:gerenciar'], undefined, 'OPERATOR'),
    ).toEqual({ allowed: false, message: API_KEY_DENIED.noScope });
    expect(
      decideApiKeyAccess(['webhooks:gerenciar'], 'sessoes:ler', 'VIEWER'),
    ).toEqual({
      allowed: false,
      message: API_KEY_DENIED.missing('sessoes:ler'),
    });
  });
});
