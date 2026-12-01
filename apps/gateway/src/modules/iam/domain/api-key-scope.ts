// P-121 (D-055) — escopos de chave de API: catálogo, presets e a regra de acesso (puro → unit).
//
// FONTE DE VERDADE do catálogo e dos presets. O `packages/contracts` espelha os MESMOS valores para
// o painel (o gateway é CommonJS e não importa valor de lá — só tipos); `api-key-scope.spec.ts`
// prova no tsc que os dois lados são idênticos. Mudou aqui → muda lá no mesmo commit.
//
// Regra (aplicada pelo RolesGuard em toda rota que aceita X-Api-Key):
//  - `scopes` VAZIO = chave LEGADA/"Completa": vale ADMIN, exatamente como antes da P-121 (R0 —
//    chaves já emitidas e o node n8n 0.4.1 continuam funcionando sem mudança);
//  - `scopes` NÃO vazio = chave RESTRITA: equivale a OPERATOR e só passa em rota que declara
//    `@RequiresScope(x)` com `x` contido na chave E cujo papel mínimo não passa de OPERATOR. Rota
//    sem escopo declarado é NEGADA (deny by default): rota nova nasce fechada para chave restrita.
//
// Incluir uma rota num escopo depois é aditivo; tirar quebra quem já usa — por isso o catálogo
// começa pelo mínimo que o agente de IA (docs/ia/ferramentas.json) e a leitura precisam.
import { roleMeets, type Role } from './role';

export const API_KEY_SCOPES = [
  'sessoes:ler',
  'saude:ler',
  'mensagens:ler',
  'mensagens:enviar',
  'mensagens:marcar-lida',
  'presenca',
  'contatos:ler',
  'contatos:verificar',
  'inbox:ler',
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// Presets oferecidos no painel. `completo` = sem escopo = legado (acesso total via API, como hoje).
// `atendimento-ia` cobre as 11 ferramentas de docs/ia/ferramentas.json (provado no e2e
// `api-key-scopes.e2e-spec.ts`); `somente-leitura` não envia, não altera e não consulta o WhatsApp
// (a foto de perfil, consulta ao vivo, fica em `contatos:verificar`).
export const API_KEY_PRESETS = {
  'atendimento-ia': [
    'sessoes:ler',
    'saude:ler',
    'mensagens:ler',
    'mensagens:enviar',
    'mensagens:marcar-lida',
    'presenca',
    'contatos:ler',
    'contatos:verificar',
  ],
  'somente-leitura': [
    'sessoes:ler',
    'saude:ler',
    'mensagens:ler',
    'contatos:ler',
    'inbox:ler',
  ],
  completo: [],
} as const satisfies Record<string, readonly ApiKeyScope[]>;
export type ApiKeyPreset = keyof typeof API_KEY_PRESETS;
export const API_KEY_PRESET_NAMES = [
  'atendimento-ia',
  'somente-leitura',
  'completo',
] as const satisfies readonly ApiKeyPreset[];

// Papel efetivo de uma chave restrita nas rotas que ela alcança.
export const RESTRICTED_API_KEY_ROLE: Role = 'OPERATOR';

export function isApiKeyScope(value: string): value is ApiKeyScope {
  return (API_KEY_SCOPES as readonly string[]).includes(value);
}

// Sem repetição e na ordem do catálogo (o que é gravado e devolvido na listagem).
export function canonicalScopes(scopes: Iterable<ApiKeyScope>): ApiKeyScope[] {
  const wanted = new Set(scopes);
  return API_KEY_SCOPES.filter((s) => wanted.has(s));
}

// Escopos de uma criação: preset OU lista explícita (o controller recusa os dois juntos). Nada
// informado = [] = Completa (comportamento de antes da P-121).
export function scopesForCreate(input: {
  preset?: ApiKeyPreset;
  scopes?: readonly ApiKeyScope[];
}): ApiKeyScope[] {
  if (input.preset) return [...API_KEY_PRESETS[input.preset]];
  return canonicalScopes(input.scopes ?? []);
}

export type ApiKeyAccess =
  { allowed: true; role: Role } | { allowed: false; message: string };

export const API_KEY_DENIED = {
  admin: (required: Role) =>
    `Rota de administração não disponível para chave restrita (requer papel ${required}); use o painel ou uma chave Completa`,
  noScope:
    'Rota não disponível para chave restrita: nenhum escopo libera esta ação; use o painel ou uma chave Completa',
  missing: (scope: ApiKeyScope) =>
    `Chave sem permissão para esta ação: requer escopo ${scope}`,
} as const;

// Decide o acesso de uma chave de API a uma rota. `routeScope` = o `@RequiresScope` do HANDLER
// (undefined se a rota não declara); `required` = papel mínimo da rota (explícito ou pelo verbo).
// Chave legada devolve ADMIN e o RolesGuard faz a comparação de papel de sempre.
export function decideApiKeyAccess(
  keyScopes: readonly string[],
  routeScope: ApiKeyScope | undefined,
  required: Role,
): ApiKeyAccess {
  if (keyScopes.length === 0) return { allowed: true, role: 'ADMIN' };
  if (!roleMeets(RESTRICTED_API_KEY_ROLE, required)) {
    return { allowed: false, message: API_KEY_DENIED.admin(required) };
  }
  if (!routeScope) return { allowed: false, message: API_KEY_DENIED.noScope };
  if (!keyScopes.includes(routeScope)) {
    return { allowed: false, message: API_KEY_DENIED.missing(routeScope) };
  }
  return { allowed: true, role: RESTRICTED_API_KEY_ROLE };
}
