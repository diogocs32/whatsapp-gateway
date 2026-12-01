import { API_KEY_PRESETS, API_KEY_SCOPES } from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESET,
  PRESET_OPTIONS,
  SCOPE_LABELS,
  createKeyRequest,
  describeKeyPermissions,
  presetApplied,
  toggleCreateForm,
} from './api-key-presets';

describe('api-key-presets (P-121) — seletor de preset da criação', () => {
  it('três opções na ordem da tela; "Atendimento / IA" recomendado e pré-selecionado', () => {
    expect(PRESET_OPTIONS.map((o) => o.id)).toEqual([
      'atendimento-ia',
      'somente-leitura',
      'completo',
    ]);
    expect(PRESET_OPTIONS.map((o) => o.label)).toEqual([
      'Atendimento / IA',
      'Somente leitura',
      'Completo (acesso total, como hoje)',
    ]);
    expect(DEFAULT_PRESET).toBe('atendimento-ia');
    expect(
      PRESET_OPTIONS.filter((o) => o.recommended).map((o) => o.id),
    ).toEqual([DEFAULT_PRESET]);
    // Toda opção existe no contrato e tem descrição curta do que permite.
    for (const o of PRESET_OPTIONS) {
      expect(Object.keys(API_KEY_PRESETS)).toContain(o.id);
      expect(o.description.length).toBeGreaterThan(20);
    }
    expect(PRESET_OPTIONS).toHaveLength(Object.keys(API_KEY_PRESETS).length);
  });

  it('a criação envia o preset escolhido e o nome sem espaços nas pontas', () => {
    expect(createKeyRequest('  agente-ia  ', 'atendimento-ia')).toEqual({
      name: 'agente-ia',
      preset: 'atendimento-ia',
    });
    expect(createKeyRequest('n8n', 'completo')).toEqual({
      name: 'n8n',
      preset: 'completo',
    });
  });

  it('"+ Nova chave" abre e fecha o formulário e sempre volta ao preset recomendado', () => {
    expect(toggleCreateForm(false)).toEqual({
      creating: true,
      preset: 'atendimento-ia',
    });
    expect(toggleCreateForm(true)).toEqual({
      creating: false,
      preset: 'atendimento-ia',
    });
  });

  it('todo escopo do catálogo tem rótulo em pt-BR', () => {
    expect(Object.keys(SCOPE_LABELS).sort()).toEqual(
      [...API_KEY_SCOPES].sort(),
    );
  });
});

describe('api-key-presets (P-121) — rótulo de cada chave na lista', () => {
  it('chave antiga (sem escopo, ou gateway sem o campo) aparece como Completo', () => {
    for (const scopes of [[], undefined]) {
      expect(describeKeyPermissions(scopes)).toEqual({
        kind: 'completo',
        label: 'Completo',
        detail: 'acesso total via API',
      });
    }
  });

  it('reconhece os presets pelo conjunto (ordem não importa)', () => {
    expect(
      describeKeyPermissions([...API_KEY_PRESETS['atendimento-ia']].reverse()),
    ).toMatchObject({ kind: 'atendimento-ia', label: 'Atendimento / IA' });
    expect(
      describeKeyPermissions(API_KEY_PRESETS['somente-leitura']),
    ).toMatchObject({
      kind: 'somente-leitura',
      label: 'Somente leitura',
      detail:
        'ler sessões, ler saúde e métricas, ler mensagens, ler contatos salvos, ler a caixa única',
    });
  });

  it('outra combinação = Personalizada, listando os escopos (desconhecido marcado)', () => {
    expect(describeKeyPermissions(['inbox:ler', 'x:y', 'toString'])).toEqual({
      kind: 'personalizada',
      label: 'Personalizada',
      detail: 'ler a caixa única, x:y (desconhecido), toString (desconhecido)',
    });
  });
});

describe('api-key-presets (P-121) — conferência da resposta da criação', () => {
  it('aplicado quando os escopos devolvidos batem com o preset', () => {
    expect(
      presetApplied('atendimento-ia', {
        scopes: [...API_KEY_PRESETS['atendimento-ia']],
      }),
    ).toBe(true);
    expect(presetApplied('completo', { scopes: [] })).toBe(true);
  });

  it('gateway antigo (sem `scopes` na resposta) só "aplica" o Completo', () => {
    expect(presetApplied('atendimento-ia', {})).toBe(false);
    expect(presetApplied('somente-leitura', {})).toBe(false);
    expect(presetApplied('completo', {})).toBe(true);
  });

  it('escopos diferentes do pedido = não aplicado', () => {
    expect(presetApplied('somente-leitura', { scopes: [] })).toBe(false);
    expect(
      presetApplied('atendimento-ia', {
        scopes: [...API_KEY_PRESETS['somente-leitura']],
      }),
    ).toBe(false);
  });
});
