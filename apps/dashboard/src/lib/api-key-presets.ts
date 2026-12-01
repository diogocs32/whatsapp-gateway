// P-121 (D-055) — permissões da chave de API no painel: o seletor de preset da criação e o rótulo
// de cada chave na lista. O catálogo e a composição dos presets vêm do packages/contracts (espelho
// do domínio do gateway); aqui ficam só os textos e as regras de exibição.
import {
  API_KEY_PRESETS,
  type ApiKeyPreset,
  type ApiKeyScope,
  type CreateApiKeyRequest,
} from '@contracts';

export interface PresetOption {
  id: ApiKeyPreset;
  label: string;
  description: string;
  recommended?: boolean;
}

// Ordem = ordem na tela. O primeiro é o recomendado e vem marcado.
export const PRESET_OPTIONS: readonly PresetOption[] = [
  {
    id: 'atendimento-ia',
    label: 'Atendimento / IA',
    recommended: true,
    description:
      'Para agente de IA ou atendimento: lê sessões, saúde, conversas e contatos, verifica números e foto de perfil, marca como lida, muda a presença ("digitando…" e também online/offline da conta inteira) e envia texto e mídia. Não cria, para, desconecta nem apaga sessões e não mexe em webhooks, proxies, guard-rail, grupos ou campanhas.',
  },
  {
    id: 'somente-leitura',
    label: 'Somente leitura',
    description:
      'Para painéis e relatórios: lê sessões, saúde, conversas, contatos salvos e a caixa única. Não envia, não altera nada e não consulta o WhatsApp.',
  },
  {
    id: 'completo',
    label: 'Completo (acesso total, como hoje)',
    description:
      'Tudo o que a API permite, inclusive criar e apagar sessões, webhooks e proxies. Use só em integração de confiança, como o n8n que já está em produção.',
  },
];

export const DEFAULT_PRESET: ApiKeyPreset = 'atendimento-ia';

// "+ Nova chave" abre OU fecha o formulário e, nos dois casos, volta o preset ao recomendado: uma
// escolha anterior (ex.: "Completo") nunca fica marcada escondida para a próxima criação.
export function toggleCreateForm(creating: boolean): {
  creating: boolean;
  preset: ApiKeyPreset;
} {
  return { creating: !creating, preset: DEFAULT_PRESET };
}

export const SCOPE_LABELS: Record<ApiKeyScope, string> = {
  'sessoes:ler': 'ler sessões',
  'saude:ler': 'ler saúde e métricas',
  'mensagens:ler': 'ler mensagens',
  'mensagens:enviar': 'enviar texto e mídia',
  'mensagens:marcar-lida': 'marcar como lida',
  presenca: 'presença: "digitando…" e online/offline da conta inteira',
  'contatos:ler': 'ler contatos salvos',
  'contatos:verificar':
    'verificar números e foto de perfil (consulta o WhatsApp)',
  'inbox:ler': 'ler a caixa única',
};

export function createKeyRequest(
  name: string,
  preset: ApiKeyPreset,
): CreateApiKeyRequest {
  return { name: name.trim(), preset };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const sa = new Set(a);
  return sa.size === new Set(b).size && b.every((s) => sa.has(s));
}

export interface KeyPermissions {
  kind: ApiKeyPreset | 'personalizada';
  label: string;
  detail: string; // lista legível dos escopos (vai no title do selo)
}

// Rótulo da chave na lista. `scopes` ausente (gateway anterior à P-121) ou vazio = Completo —
// é o que essas chaves de fato são.
export function describeKeyPermissions(
  scopes: readonly string[] | undefined,
): KeyPermissions {
  const list = scopes ?? [];
  const detail =
    list.length === 0
      ? 'acesso total via API'
      : list
          .map((s) =>
            Object.hasOwn(SCOPE_LABELS, s)
              ? SCOPE_LABELS[s as ApiKeyScope]
              : `${s} (desconhecido)`,
          )
          .join(', ');
  for (const option of PRESET_OPTIONS) {
    if (sameSet(list, API_KEY_PRESETS[option.id])) {
      const label = option.id === 'completo' ? 'Completo' : option.label;
      return { kind: option.id, label, detail };
    }
  }
  return { kind: 'personalizada', label: 'Personalizada', detail };
}

// O gateway aplicou o preset pedido? Gateway ANTIGO (sem P-121) ignora `preset` e cria a chave
// Completa sem avisar — o painel confere a resposta para não esconder uma chave com acesso total.
export function presetApplied(
  preset: ApiKeyPreset,
  created: { scopes?: readonly string[] },
): boolean {
  if (!Array.isArray(created.scopes)) return preset === 'completo';
  return sameSet(created.scopes, API_KEY_PRESETS[preset]);
}
