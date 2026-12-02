import {
  Client,
  LocalAuth,
  MessageMedia,
  Location,
  Poll,
} from 'whatsapp-web.js';
import type {
  Message,
  GroupChat,
  GroupParticipant,
  Contact,
  Channel,
  Reaction,
} from 'whatsapp-web.js';
import * as QRCode from 'qrcode';
import { anonymizeProxy, closeAnonymizedProxy } from 'proxy-chain';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import type { BaileysEngineDeps } from '../baileys/baileys.engine';
import { LeaseLostError } from '../../application/session-lease.error';
import type { ContactRecord } from '../../../../infra/directory/contact-directory.service';
import {
  pageResolvePnToLid,
  withLidFallback as runLidFallback,
} from './wwebjs.lid-outbound';
import {
  describeWwebjsMessage,
  mapWwebjsReaction,
  wwebjsForwardBlock,
  wwebjsGroupSender,
  type WwebjsForwardLike,
  type WwebjsMessageLike,
} from './wwebjs-content';
import { ForwardEchoRegistry, type ForwardEcho } from './wwebjs.forward-echo';
import {
  collectMediaStream,
  MediaDeadlineError,
  mediaDeadline,
  SessionMediaQueue,
} from './wwebjs-media';
import { formatLocation, formatPoll } from '../message-content';
import {
  chromiumProcessTree,
  chromiumTreePss,
} from '../../../../shared-kernel/memory';
import type {
  ChannelInfo,
  ChatFlag,
  ChatSummary,
  ContactCheck,
  AckStatus,
  ForwardSource,
  GroupInfo,
  GroupParticipantAction,
  GroupParticipantInfo,
  GroupParticipantRole,
  GroupSettingKey,
  HistoryMessage,
  IEngine,
  MembershipAction,
  MembershipRequest,
  MessageSource,
  PreparedForward,
  PresenceState,
  SaveContactInput,
  SendLocationInput,
  SendMediaInput,
  SendOptions,
  SendPollInput,
  SendResult,
} from '../../application/engine.port';
import {
  ForwardSourceError,
  PendingMediaSendError,
} from '../../application/engine.port';
import type { SessionStatus } from '../../domain/session-status';
import { isWwebjsVersionMode } from '../../domain/wwebjs-version';
import { ProxyUnavailableError } from '../../../proxies/application/proxy-unavailable.error';
import { classifyProxyFailure } from '../../../proxies/application/proxy-failure';

// Caminho do Chrome do sistema (no WSL já existe /usr/bin/google-chrome-stable). Configurável por env.
// `||` (não `??`): env VAZIA se comporta como ausente — mesma semântica do envStr() do config.ts.
const CHROME_PATH =
  process.env.WWEBJS_CHROME_PATH || '/usr/bin/google-chrome-stable';
const AUTH_PATH = process.env.WWEBJS_DATA_PATH || 'auth/wwebjs';

// LocalAuth.logout() da biblioteca remove o diretório depois de operações assíncronas do browser.
// A geração antiga poderia apagar o perfil criado pelo novo dono. A troca de nome é síncrona
// enquanto o lock da linha está retido; a remoção posterior só toca o nome exclusivo descartado.
export class FencedLocalAuth extends LocalAuth {
  constructor(
    sessionId: string,
    private readonly lease: NonNullable<BaileysEngineDeps['lease']>,
    private readonly epoch: bigint,
    private readonly isCurrentClient: () => boolean,
    private readonly mayInitialize: () => boolean,
    private readonly onLogout: () => void,
  ) {
    super({ clientId: sessionId, dataPath: AUTH_PATH });
  }

  override beforeBrowserInitialized = async (): Promise<void> => {
    if (!this.isCurrentClient() || !this.mayInitialize()) return;
    await this.lease.fenced(this.clientId!, this.epoch, async () => {
      if (this.isCurrentClient() && this.mayInitialize())
        await LocalAuth.prototype.beforeBrowserInitialized.call(this);
    });
  };

  override logout = async (): Promise<void> => {
    if (!this.isCurrentClient()) return;
    this.onLogout();
    try {
      const detached = await this.lease.fenced(
        this.clientId!,
        this.epoch,
        async () =>
          this.isCurrentClient()
            ? WWebJSEngine.detachAuthDir(this.clientId!)
            : null,
      );
      await WWebJSEngine.purgeDetachedAuthDir(detached);
    } catch (error) {
      // A própria lib invoca logout em um listener async de framenavigated sem catch.
      // Após takeover, o callback velho apenas para: jamais toca o perfil novo.
      if (!(error instanceof LeaseLostError)) throw error;
    }
  };
}

// Versão do WhatsApp Web a FIXAR. Sem fixar, o wwebjs baixa a versão "ao vivo" do web.whatsapp.com a
// cada conexão e a renegocia (é o "fica atualizando muito tempo") — e uma build ruim do WhatsApp Web
// quebra getChats/getContacts (o wwebjs depende do Store interno). Fixar acelera e estabiliza.
// DEFAULT = última build validada com chip (14/08/2026). Ela sai do catálogo em 13/10/2026;
// a candidata 2.3000.1046934385-alpha deve passar por canário por sessão antes de promoção.
// O fallback `$1` e o `__x_id` da mídia vêm do upstream desde a 1.34.8 (PRs #201832 e #201923).
// WWEBJS_WEB_VERSION aceita: versão explícita | 'auto' (currentVersion do wa-version — MAIS NOVA,
// risco de LID-only nos contatos) | 'live' (não fixa). Config por sessão prevalece sobre a env.
const DEFAULT_WEB_VERSION = '2.3000.1045101284-alpha';
const WEB_VERSION_MODE = process.env.WWEBJS_WEB_VERSION || DEFAULT_WEB_VERSION;
const WEB_VERSION_REMOTE =
  'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/{version}.html';
// versions.json do wa-version: { currentVersion, versions: [{ version, expire, ... }] }.
const WA_VERSIONS_JSON =
  'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/versions.json';
// Cache de processo do modo 'auto' — 1 fetch por TTL atende todas as sessões/starts.
let autoWebVersion: { version: string; fetchedAt: number } | null = null;
const AUTO_WEB_VERSION_TTL_MS = 6 * 60 * 60 * 1000;
// Item 6 — cache LOCAL do HTML da versão (no volume persistente): o RemoteWebCache do wwebjs
// baixa o HTML do GitHub a CADA initialize (persist() é no-op); com o arquivo pré-baixado aqui,
// o LocalWebCache lê do disco e o start não depende de rede para a versão.
const WEB_CACHE_DIR = join(resolve(AUTH_PATH), '.webcache');
// P-017 — assinatura de renderer/página MORTA (crash), distinta de página travada (hang): o
// crash rejeita chamadas CDP na hora. Compartilhada por probe, withStoreReady e mídia recebida.
// Exportada para teste.
export function isPageCrashError(message: string | undefined): boolean {
  return /Target crashed|Target closed|Session closed/i.test(message ?? '');
}

// P-017 — teto para BAIXAR mídia recebida da página: o downloadMedia converte o binário em base64
// DENTRO do renderer do Chromium; mídia grande estoura a memória da página ("Target crashed",
// incidente 14/08 num grupo de promo) e pode derrubar o container inteiro (OOM do cgroup de 2GB).
// Acima do teto, a mensagem segue só com metadados (sem mediaKey) — mesmo fallback do erro.
const WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES =
  Number(process.env.WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES) || 24 * 1024 * 1024;
const WWEBJS_MEDIA_SEND_MAX_BYTES = 24 * 1024 * 1024;
const WWEBJS_MEDIA_CHUNK_BYTES = 2 * 1024 * 1024;
const WWEBJS_MEDIA_TIMEOUT_MS = 120_000;
const WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA = /^(true|1|yes|on)$/i.test(
  process.env.WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA ?? '',
);
// P-012 anti-flag — UA realista, ESTÁVEL POR SESSÃO (paridade com o browser-fingerprint do
// Baileys): determinístico pelo sessionId — estável entre reconexões (trocar UA a cada conexão é
// suspeito) e distinto entre sessões (frota inteira com UA idêntico denuncia automação). Varia SÓ a
// versão do Chrome (UA reduction: minor congelado em .0.0.0); a plataforma fica Linux DE VERDADE —
// UA de Windows num Chromium Linux diverge de navigator.platform e é MAIS detectável, não menos.
// O default do wwebjs seria Chrome/101 (2022), que dispara o aviso de "navegador desatualizado".
// WWEBJS_USER_AGENT (env) segue como override global explícito. Exportado para teste.
const CHROME_UA_MAJORS = [144, 145, 146] as const;
export function userAgentFor(sessionId: string): string {
  const override = process.env.WWEBJS_USER_AGENT;
  if (override) return override;
  // FNV-1a 32-bit — o mesmo hash determinístico do browser-fingerprint.ts do Baileys.
  let h = 0x811c9dc5;
  for (let i = 0; i < sessionId.length; i++) {
    h ^= sessionId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const major = CHROME_UA_MAJORS[(h >>> 0) % CHROME_UA_MAJORS.length]!;
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

// Máximo de reconexões automáticas seguidas antes de desistir e marcar DEGRADED (espelha o
// Baileys — baileys.engine.ts:398). O contador zera a cada 'ready' (conexão bem-sucedida).
const MAX_RECONNECT = 5;
const MAX_PAIRING_RENEWALS = 5;
const MAX_PAGE_HEALS = 3;

// mime/fileName → extensão do objeto no S3. Espelha o extOf do Baileys (baileys.engine.ts:226) —
// helper mecânico (não é conhecimento de negócio), duplicado de propósito para não acoplar as
// duas engines num import de valor (R21 V6).
function extOf(mimetype: string | null, fileName: string | null): string {
  if (fileName && fileName.includes('.')) {
    const e = fileName.split('.').pop();
    if (e && e.length <= 5) return e.toLowerCase();
  }
  if (mimetype) {
    const sub = mimetype.split('/')[1]?.split(';')[0];
    if (sub) return sub.toLowerCase();
  }
  return 'bin';
}

// Tipo do wwebjs (msg.type) → mediaType público (image|video|audio|document|sticker). ptt (nota de
// voz) conta como audio; qualquer mídia desconhecida cai em document (recuperável no GET /media).
// Exportado para teste unitário (é a tradução que decide o tipo emitido no webhook de mídia).
export function mapInboundMediaType(t: string | undefined): string {
  switch (t) {
    case 'image':
      return 'image';
    case 'video':
      return 'video';
    case 'audio':
    case 'ptt':
      return 'audio';
    case 'sticker':
      return 'sticker';
    default:
      return 'document';
  }
}

// P-012 — lê os flags REAIS do grupo (announce = só admin envia · restrict = só admin edita info).
// Vivem em `groupMetadata` no runtime do wwebjs (Utils.js:967), mas o d.ts não os tipa → cast.
// Ausente (metadata não carregada) → false, o mesmo fallback de antes (sem regressão). Puro/testável.
export function groupFlags(g: GroupChat): {
  announce: boolean;
  restrict: boolean;
} {
  const md = (
    g as unknown as {
      groupMetadata?: { announce?: unknown; restrict?: unknown };
    }
  ).groupMetadata;
  return { announce: !!md?.announce, restrict: !!md?.restrict };
}

// Monta a URL do proxy COM credenciais para o upstream do forwarder local (proxy-chain). Usa os
// setters do WHATWG URL, que aplicam o percent-encode do userinfo — senha com @ : / # não quebra
// a URL (o proxy-chain decodifica ao montar o Proxy-Authorization). Exportada para teste.
export function buildAuthProxyUrl(
  server: string,
  username: string,
  password: string,
): string {
  const url = new URL(server);
  url.username = username;
  url.password = password;
  return url.toString();
}

// Diretório do perfil do Chromium (LocalAuth) desta sessão no volume persistente
// (`{WWEBJS_DATA_PATH}/session-<sessionId>`, ver LocalAuth.js:35). É onde o wwebjs guarda as
// credenciais — ao contrário do Baileys, que usa o Postgres. Exportado para teste (contrato do path).
export function authDirOf(sessionId: string): string {
  return join(resolve(AUTH_PATH), `session-${sessionId}`);
}

// Catálogo de builds do wa-version (P-026), com cache de processo e single-flight: 1 fetch por
// TTL atende todas as sessões. null = indisponível (o chamador só loga).
async function loadBuildCatalog(): Promise<BuildCatalog | null> {
  if (
    buildCatalogCache &&
    Date.now() - buildCatalogCache.fetchedAt < BUILD_CATALOG_TTL_MS
  ) {
    return buildCatalogCache;
  }
  if (buildCatalogInFlight) return buildCatalogInFlight;
  buildCatalogInFlight = (async () => {
    try {
      const res = await fetch(WA_VERSIONS_JSON, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as {
        currentVersion?: string;
        versions?: BuildCatalogEntry[];
      };
      buildCatalogCache = {
        currentVersion: j.currentVersion ?? null,
        versions: Array.isArray(j.versions) ? j.versions : [],
        fetchedAt: Date.now(),
      };
      return buildCatalogCache;
    } catch {
      return buildCatalogCache; // stale (se houver) ou null
    } finally {
      buildCatalogInFlight = null;
    }
  })();
  return buildCatalogInFlight;
}

// Tetos das operações de Store (P-014): a página do WhatsApp Web pode PENDURAR após reconexões de
// QR (evaluate nunca resolve) e o chamador ficava preso os 240s do protocolTimeout do CDP. O probe
// curto detecta página morta antes da operação; o teto por operação devolve erro acionável em
// segundos. Dimensionados para NÃO abortar sincronização legítima (getChats real volta em <30s).
const STORE_PROBE_TIMEOUT_MS = 10_000;
const STORE_OP_TIMEOUT_MS = 45_000;
// P-068 (E24) — encaminhar: teto do Message.forward (evaluate que, sem teto, pendura até o
// protocolTimeout de 240 s), espera pelo eco com o id novo (a lib não o devolve) e vida da
// expectativa (eco tardio ainda sai como `api`, não como celular).
const FORWARD_OP_TIMEOUT_MS = 30_000;
const FORWARD_ECHO_WAIT_MS = 10_000;
const FORWARD_ECHO_TTL_MS = 60_000;
// Forward que RESOLVEU mas cujo eco não veio na espera: a expectativa vive só mais isto (eco tardio
// ainda sai `api`), para não engolir por muito tempo uma mensagem do celular no mesmo chat.
const FORWARD_ECHO_GRACE_MS = 20_000;
// Id serializado de mensagem do WhatsApp Web (`true_<chat>_<id>` ou `false_<grupo>_<id>_<autor>`);
// o getMessageById recusa outro formato com "Invalid serialized message id" (Client.js:1816-1818)
// — e o withStoreReady repetiria esse erro 8× (casa "Evaluation failed").
const WWEBJS_MSG_ID = /^(true|false)_[^_]+_[^_]+(_[^_]+)?$/;

// P-015 — teto do `client.logout()` no doLogout. O timeout NÃO cancela a promise da lib:
// LocalAuth.logout() pode remover o perfil DEPOIS de page.evaluate/browser.close. Se estourar,
// a engine recusa stop/start até a promise terminar; o manager mantém a lease nesse intervalo.
const LOGOUT_TIMEOUT_MS = 8_000;
// WA-08 / P-025 (auditoria 09/2026) — teto do `client.initialize()`. A lib faz `page.goto(...,
// timeout: 0)` ANTES do gate de autenticação (30s): com proxy/rede que nunca responde, o
// initialize pendurava PARA SEMPRE segurando o mutex de ciclo de vida (contato20: 6,6 dias em
// STARTING em 07/09; start/restart/new-qr viravam fila silenciosa). Estourou → destroy com teto,
// 1 retentativa com a mesma build, depois FAILED com motivo. Env WWEBJS_INIT_TIMEOUT_MS.
const INIT_TIMEOUT_MS = Number(process.env.WWEBJS_INIT_TIMEOUT_MS) || 240_000;
// Watchdog da fase de QR/pairing (P-025): o WhatsApp Web renova o QR a cada ~30-60s e o código de
// pareamento a cada ~3 min; sem renovação por QR_STALE_MS a página morreu (contato7: QR parado
// desde 02/09 sem ninguém perceber). Cura = destroy + start, no máximo MAX_QR_HEALS por ciclo.
const QR_WATCHDOG_INTERVAL_MS = 60_000;
const QR_STALE_MS = 5 * 60_000;
const MAX_QR_HEALS = 3;
// P-026 — idade da build fixa do WhatsApp Web: acima disto, WARN no start (novos pareamentos por
// QR passaram a falhar com build de ~15-25 dias em 08-09/2026, muito antes do "expire" do catálogo).
const BUILD_AGE_WARN_DAYS = 14;
const BUILD_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
interface BuildCatalogEntry {
  version: string;
  released?: string;
  expire?: string;
}
interface BuildCatalog {
  currentVersion: string | null;
  versions: BuildCatalogEntry[];
  fetchedAt: number;
}
let buildCatalogCache: BuildCatalog | null = null;
let buildCatalogInFlight: Promise<BuildCatalog | null> | null = null;
// P-015 — marcador de "fechado limpo" gravado no perfil (authDir) quando NÓS fechamos o Chromium
// com sucesso (destroy dentro do teto) e consumido no start seguinte. Perfil presente SEM o
// marcador = o último encerramento foi sujo (SIGKILL/crash/teto de shutdown estourado) — o cenário
// que invalida o LocalAuth e faz o WhatsApp exigir QR na volta. Arquivo estranho ao Chromium
// (ignorado por ele) e morre junto com o dir no purgeAuthDir. Exportado para teste.
export const CLEAN_SHUTDOWN_MARKER = '.gateway-clean-shutdown';

// Corre uma promise de Store contra um teto. O race NÃO cancela a chamada CDP subjacente (fica
// pendente no Chromium até o protocolTimeout) — o teto existe para devolver o erro acionável AGORA
// em vez de prender o chamador; a rejeição tardia da promise órfã é engolida (sem unhandled).
// Exportada para teste.
export async function raceStoreOp<T>(
  op: Promise<T>,
  ms: number,
  timeoutMsg: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const ceiling = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(new Error(`${timeoutMsg} (teto de ${Math.round(ms / 1000)}s)`)),
      ms,
    );
  });
  try {
    return await Promise.race([op, ceiling]);
  } catch (e) {
    op.catch(() => undefined); // perdeu o race: engole a rejeição tardia da chamada órfã
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Engine alternativa (F8) usando whatsapp-web.js (Puppeteer + Chrome do sistema). Mesmo contrato
// IEngine do BaileysEngine, escolhida por sessão via EngineFactory. Cobre conexão/QR, status,
// enviar/receber texto e mídia (S3), grupos (incl. extração de leads via Store oficial), contatos
// (checar número, foto, bloquear, agenda) e canais/newsletter (beta) — paridade com o Baileys.
export class WWebJSEngine implements IEngine {
  readonly engineName = 'wwebjs' as const;
  private client: Client | null = null;
  private logoutPending: Promise<void> | null = null;
  private logoutAttempted = false;
  private status: SessionStatus = 'STOPPED';
  private qrBase64: string | null = null;
  private stopped = false;
  // Cache LID(serializado) -> telefone (<num>@c.us) já resolvido via Store, para não consultar o
  // Puppeteer a cada mensagem. Persiste entre start/stop da mesma sessão (o mapeamento não muda).
  private readonly lidToPnCache = new Map<string, string>();
  // Espelho OUTBOUND (telefone -> LID) dos destinos que já provaram ser migrados: a 1ª falha
  // "No LID for user" resolve e memoriza; as operações seguintes ao mesmo número (presença,
  // markRead, próximas bolhas) vão direto ao @lid sem repetir a tentativa fadada ao erro.
  private readonly pnToLidOutbound = new Map<string, string>();
  // keyId das mensagens enviadas PELO painel (sendText/sendMedia) — para o handler message_create
  // não duplicá-las (já são emitidas no envio). Sobra capturar as enviadas pelo próprio celular.
  private readonly sentByPanel = new Set<string>();
  // P-068 (E24): ecos esperados de encaminhamentos em curso (Message.forward não devolve o id).
  private readonly forwardEchoes = new ForwardEchoRegistry();
  // Campos (não constantes) para os testes injetarem valores curtos.
  private forwardEchoWaitMs = FORWARD_ECHO_WAIT_MS;
  private forwardEchoTtlMs = FORWARD_ECHO_TTL_MS;
  private forwardEchoGraceMs = FORWARD_ECHO_GRACE_MS;
  private forwardOpTimeoutMs = FORWARD_OP_TIMEOUT_MS;
  // URL do forwarder LOCAL (proxy-chain) que anonimiza o proxy autenticado deste start.
  // Fechado no stop/logout/queda/falha de init para liberar a porta (ver closeAnonProxy).
  private anonProxyUrl: string | null = null;
  private connectedProxyId: string | undefined;
  // Mutex de ciclo de vida: serializa start/stop/logout da MESMA sessão. Sem isto, um restart
  // (stop→start) ou cliques/polling repetidos podem lançar 2 Chromium no mesmo userDataDir — entre o
  // `puppeteer.launch` (whatsapp-web.js Client.js:462) e o `this.pupBrowser = browser` (Client.js:477)
  // há uma janela em que `destroy()` (Client.js:1277, olha `this.pupBrowser`) NÃO enxerga o browser, que
  // fica órfão segurando o ProcessSingleton do perfil → "browser already running" (puppeteer
  // BrowserLauncher.js:175). Serializar fecha essa janela: nunca há dois ciclos concorrentes.
  private lifecycle: Promise<unknown> = Promise.resolve();
  // Reconexões automáticas seguidas (backoff). Zera no 'ready'. Ver handleDisconnect.
  private reconnectAttempts = 0;
  private pairingRenewals = 0;
  private pageHeals = 0;
  private readonly mediaQueue = new SessionMediaQueue();
  private autoDownloadGroupMedia = WWEBJS_AUTO_DOWNLOAD_GROUP_MEDIA;
  private addressBookSynced = false;
  private memoryProfileTimer: ReturnType<typeof setInterval> | undefined;
  // Último percent visto no loading_screen (sincronização offline pós-login). Diagnóstico do
  // P-014: entra na mensagem de erro quando uma operação de Store estoura o teto — distingue
  // "ainda sincronizando em X%" de "página travada sem nunca ter emitido progresso" (null).
  private lastLoadingPct: number | null = null;
  // Tetos de ciclo de vida (P-015) — campos (e não constantes inline) para os testes injetarem
  // valores curtos, como o withStoreReady faz com os tetos de Store.
  private logoutTimeoutMs = LOGOUT_TIMEOUT_MS;
  // 7s < grace period do Docker (10s default): com 12s, o SIGKILL cortava o destroy ANTES do teto
  // e o marcador de "fechado limpo" nunca era gravado (validado em prod 14/08 — WARN de
  // encerramento sujo em todo swap). 7s dá folga para destroy + marcador + resto do shutdown.
  private destroyTimeoutMs = 7_000;
  // Geração do client (WA-08/09): cada `new Client` incrementa; callbacks de um client antigo
  // (initialize que estourou o teto e "voltou" depois, destroy pendurado) checam `current()` e
  // são ignorados — nunca sobrescrevem status/QR da geração viva.
  private generation = 0;
  // Fase de QR/pairing — última renovação vista (QR ou código). Base do watchdog de QR parado.
  private lastQrAt: number | null = null;
  private qrWatchdogTimer: ReturnType<typeof setInterval> | undefined;
  private qrHeals = 0;
  // Campos (não constantes) para os testes injetarem tetos curtos — mesmo padrão do destroyTimeoutMs.
  private qrWatchdogIntervalMs = QR_WATCHDOG_INTERVAL_MS;
  private qrStaleMs = QR_STALE_MS;
  private initTimeoutMs = INIT_TIMEOUT_MS;
  // Último pairing code (WA-18): NÃO vai para o log; o painel/n8n leem em GET /:id/qr.
  private lastPairingCode: string | null = null;

  constructor(private readonly deps: BaileysEngineDeps) {}

  // Encadeia `fn` após a última operação de ciclo de vida (resolvendo ou rejeitando), garantindo
  // execução serializada por instância (1 sessão = 1 engine).
  private serialize<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.lifecycle.then(fn, fn);
    this.lifecycle = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  getStatus(): SessionStatus {
    return this.status;
  }
  getQrBase64(): string | null {
    return this.qrBase64;
  }
  getPairingCode(): string | null {
    return this.status === 'PAIRING_CODE' ? this.lastPairingCode : null;
  }

  private setStatus(
    status: SessionStatus,
    extra?: {
      meJid?: string | null;
      mePushName?: string | null;
      error?: string | null;
    },
  ): void {
    this.status = status;
    this.deps.onEvent('session.status', { status, ...extra });
    // P-019 — o watchdog de sync acompanha a sessão enquanto ela se diz utilizável e morre com ela.
    if (status === 'WORKING') {
      this.startSyncWatchdog();
      this.stopQrWatchdog();
      this.qrHeals = 0;
    } else if (status === 'STOPPED' || status === 'FAILED') {
      this.stopSyncWatchdog();
      this.stopQrWatchdog();
      this.stopMemoryProfile();
    } else if (status === 'SCAN_QR_CODE' || status === 'PAIRING_CODE') {
      this.startQrWatchdog();
    }
  }

  private startMemoryProfile(client: Client): void {
    if (this.memoryProfileTimer) return;
    const first = setTimeout(
      () => void this.recordMemoryProfile(client),
      15_000,
    );
    first.unref?.();
    this.memoryProfileTimer = setInterval(
      () => void this.recordMemoryProfile(client),
      5 * 60_000,
    );
    this.memoryProfileTimer.unref?.();
  }

  private stopMemoryProfile(): void {
    if (this.memoryProfileTimer) clearInterval(this.memoryProfileTimer);
    this.memoryProfileTimer = undefined;
  }

  private async recordMemoryProfile(client: Client): Promise<void> {
    if (this.client !== client || this.stopped) return;
    const browserPid = client.pupBrowser?.process()?.pid ?? null;
    const pss = browserPid ? chromiumTreePss(browserPid) : null;
    let jsHeapUsedBytes: number | null = null;
    let indexedDbBytes: number | null = null;
    const page = client.pupPage;
    if (!page) return;
    try {
      jsHeapUsedBytes = (await page.metrics()).JSHeapUsedSize ?? null;
      const cdp = await page.createCDPSession();
      try {
        const usage = await cdp.send('Storage.getUsageAndQuota', {
          origin: 'https://web.whatsapp.com',
        });
        indexedDbBytes =
          usage.usageBreakdown.find((item) => item.storageType === 'indexeddb')
            ?.usage ?? null;
      } finally {
        await cdp.detach().catch(() => undefined);
      }
    } catch (err) {
      this.deps.logger.warn(
        { err, sessionId: this.deps.sessionId },
        'wwebjs: leitura de JSHeap/IndexedDB indisponível',
      );
    }
    if (this.client !== client || this.stopped) return;
    this.deps.logger.info(
      {
        sessionId: this.deps.sessionId,
        browserPid,
        jsHeapUsedBytes,
        chromiumPssBytes: pss?.pssBytes ?? null,
        chromiumProcessCount: pss?.processCount ?? null,
        indexedDbBytes,
      },
      'wwebjs: perfil de memória da sessão',
    );
  }

  // P-025 — watchdog da fase de QR/pairing: página que parou de renovar o QR/código é página
  // morta; cura com destroy+start (teto MAX_QR_HEALS), depois FAILED com instrução — nunca um
  // loop infinito de reinícios.
  private startQrWatchdog(): void {
    if (this.qrWatchdogTimer) return;
    const t = setInterval(
      () => void this.qrWatchdogTick(),
      this.qrWatchdogIntervalMs,
    );
    t.unref?.();
    this.qrWatchdogTimer = t;
  }

  private stopQrWatchdog(): void {
    if (this.qrWatchdogTimer) clearInterval(this.qrWatchdogTimer);
    this.qrWatchdogTimer = undefined;
  }

  private async qrWatchdogTick(): Promise<void> {
    if (this.stopped || !this.client) return this.stopQrWatchdog();
    if (this.status !== 'SCAN_QR_CODE' && this.status !== 'PAIRING_CODE') {
      return this.stopQrWatchdog();
    }
    const last = this.lastQrAt;
    if (!last || Date.now() - last < this.qrStaleMs) return;
    this.qrHeals += 1;
    const staleMin = Math.round((Date.now() - last) / 60_000);
    if (this.qrHeals > MAX_QR_HEALS) {
      this.stopQrWatchdog();
      this.deps.logger.error(
        { sessionId: this.deps.sessionId, staleMin, heals: MAX_QR_HEALS },
        'wwebjs: QR/pairing parado e as recuperações automáticas não resolveram — FAILED',
      );
      void this.serialize(async () => {
        await this.destroyWithTimeout();
        this.client = null;
        await this.closeAnonProxy();
        this.qrBase64 = null;
        this.setStatus('FAILED', {
          error: `QR/pairing sem renovação há ${staleMin} min e ${MAX_QR_HEALS} recuperações automáticas falharam — verifique proxy/rede/build do WhatsApp Web (P-026) e reinicie a sessão (POST /restart ou /new-qr)`,
        });
      });
      return;
    }
    this.deps.logger.warn(
      { sessionId: this.deps.sessionId, staleMin, heal: this.qrHeals },
      'wwebjs: QR/pairing sem renovação — página morta; recuperando (destroy + start)',
    );
    void this.serialize(async () => {
      if (this.stopped) return;
      await this.destroyWithTimeout();
      this.client = null;
      await this.closeAnonProxy();
      this.lastQrAt = null;
      await this.doStart();
    }).catch((e) =>
      this.deps.logger.error(
        { err: e },
        'wwebjs: recuperação de QR parado falhou',
      ),
    );
  }

  // P-019 — fim do "WORKING falso": nas builds atuais do WA Web, a RE-sincronização de reconexão
  // (caminho incremental, delta acumulado) frequentemente empaca em 99% e a página fica com os
  // evaluates mortos — mas o WS segue conectado e o status mentia WORKING (14/08: pós-scan o
  // bootstrap SEMPRE completa; pós-reconexão o incremental empacou em ~10 de 10 tentativas ruins).
  // O watchdog sonda a página a cada 60s: 3 falhas seguidas → DEGRADED com instrução acionável
  // (painel e n8n enxergam a verdade) + heal em background; voltou a responder → WORKING de novo.
  private watchdogTimer: ReturnType<typeof setInterval> | undefined;
  private watchdogFails = 0;
  private watchdogDegraded = false;
  private static readonly WATCHDOG_INTERVAL_MS = 60_000;
  private static readonly WATCHDOG_FAILS_TO_DEGRADE = 3;

  private startSyncWatchdog(): void {
    if (this.watchdogTimer) return;
    this.watchdogFails = 0;
    const t = setInterval(
      () => void this.syncWatchdogTick(),
      WWebJSEngine.WATCHDOG_INTERVAL_MS,
    );
    t.unref?.(); // não segura o processo no shutdown
    this.watchdogTimer = t;
  }

  private stopSyncWatchdog(): void {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = undefined;
    this.watchdogFails = 0;
    this.watchdogDegraded = false;
  }

  private async syncWatchdogTick(): Promise<void> {
    if (this.stopped || !this.client || this.healing) return;
    try {
      const state = await raceStoreOp(
        this.client.getState().then(
          (s) => (s ? String(s) : null),
          (err: Error) => {
            if (isPageCrashError(err?.message)) throw err;
            return null; // outros erros não são veredito de página morta
          },
        ),
        STORE_PROBE_TIMEOUT_MS,
        'watchdog: página não responde',
      );
      // WA-15: página responder NÃO é prontidão. UNPAIRED/CONFLICT = a conta foi desvinculada ou
      // outro cliente assumiu — não voltar a WORKING; sinalizar DEGRADED com a causa real.
      if (
        state === 'UNPAIRED' ||
        state === 'UNPAIRED_IDLE' ||
        state === 'CONFLICT'
      ) {
        if (!this.watchdogDegraded || this.status === 'WORKING') {
          this.watchdogDegraded = true;
          this.setStatus('DEGRADED', {
            error: `página responde mas o estado do WhatsApp Web é ${state} — sessão desvinculada ou em conflito; gere um novo QR (POST /new-qr)`,
          });
        }
        return;
      }
      this.watchdogFails = 0;
      // Só restaura WORKING com transporte CONECTADO (estados transitórios OPENING/PAIRING/TIMEOUT
      // não são prova de capacidade).
      if (this.watchdogDegraded && state === 'CONNECTED') {
        this.watchdogDegraded = false;
        this.deps.logger.info(
          'wwebjs: watchdog — página voltou a responder (CONNECTED), sessão utilizável de novo',
        );
        this.setStatus('WORKING', { error: null });
      }
    } catch {
      this.watchdogFails += 1;
      void this.healWedgedPage();
      if (
        this.watchdogFails >= WWebJSEngine.WATCHDOG_FAILS_TO_DEGRADE &&
        !this.watchdogDegraded &&
        this.status === 'WORKING'
      ) {
        this.watchdogDegraded = true;
        this.setStatus('DEGRADED', {
          error: `página do WhatsApp Web sem resposta${this.syncHint()} — a re-sincronização da reconexão não completou (P-019). Recuperação automática tentada; se persistir, re-escaneie o QR (POST /new-qr) ou reinicie a sessão`,
        });
      }
    }
  }

  // Remove locks de perfil órfãos do Chromium (SingletonLock/Socket/Cookie) no userDataDir desta
  // sessão. O userDataDir (LocalAuth.js:35 → `${dataPath}/session-${clientId}`) fica em volume
  // PERSISTENTE (/data/wwebjs); o SingletonLock é um symlink `<hostname>-<pid>` e o hostname do
  // container MUDA a cada deploy/restart, então o Chromium vê o lock com hostname alheio, não valida o
  // dono e RECUSA ("Failed to create a ProcessSingleton" → puppeteer BrowserLauncher.js:175). Seguro:
  // o ciclo é serializado (mutex) e só chegamos aqui com client==null; 1 container por volume → o lock
  // remanescente é sempre de processo morto.
  private async clearStaleSingletonLocks(): Promise<void> {
    const dir = authDirOf(this.deps.sessionId);
    await Promise.all(
      ['SingletonLock', 'SingletonSocket', 'SingletonCookie'].map((f) =>
        rm(join(dir, f), { force: true }).catch((err) =>
          this.deps.logger.warn(
            { err, file: f },
            'wwebjs: não removi o lock remanescente do Chromium — o start pode falhar com ProcessSingleton',
          ),
        ),
      ),
    );
  }

  // Chamar DENTRO de lease.fenced: renameSync termina antes de soltar o lock da linha. Mesmo
  // se o rm posterior demorar, seu caminho único nunca será o perfil do próximo proprietário.
  static detachAuthDir(sessionId: string): string | null {
    const dir = authDirOf(sessionId);
    const detached = `${dir}.discard-${randomUUID()}`;
    try {
      renameSync(dir, detached);
      return detached;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  static async purgeDetachedAuthDir(detached: string | null): Promise<void> {
    if (detached) await rm(detached, { recursive: true, force: true });
  }

  start(): Promise<void> {
    return this.serialize(() => {
      if (!this.client) {
        this.reconnectAttempts = 0;
        this.pageHeals = 0;
        this.pairingRenewals = 0;
        this.addressBookSynced = false;
      }
      return this.doStart();
    });
  }

  // attempt limita os retries internos (fallback de proxy / de webVersion) — nunca recursão infinita.
  // forceLive=true refaz o start SEM fixar a webVersion (retry pós-falha com versão fixa).
  private async doStart(attempt = 0, forceLive = false): Promise<void> {
    if (this.logoutPending) throw new Error('Logout remoto ainda pendente');
    if (this.client) return;
    this.logoutAttempted = false;
    this.stopped = false;

    // P-015 — diagnóstico: perfil presente sem marca de "fechado limpo" = último encerramento sujo.
    // Só na 1ª tentativa: o retry interno (attempt>0) roda depois do consumo e logaria WARN falso.
    if (attempt === 0) await this.consumeCleanShutdownMarker();

    // Remove locks de perfil órfãos (Singleton*) ANTES de lançar o Chromium — sem isto, um SingletonLock
    // stale no volume persistente (hostname do container mudou) faz o Chromium recusar com
    // "browser already running" indefinidamente. Ver clearStaleSingletonLocks.
    await this.clearStaleSingletonLocks();

    // Proxy atribuído à sessão (se houver): aplicado ao Chromium via --proxy-server, com a auth nativa
    // do wwebjs (proxyAuthentication). Sem isto, a engine browser ignorava o proxy (só o Baileys usava).
    let proxy: Awaited<
      ReturnType<NonNullable<BaileysEngineDeps['resolveProxyConfig']>>
    >;
    try {
      proxy = (await this.deps.resolveProxyConfig?.()) ?? null;
    } catch (error) {
      if (!(error instanceof ProxyUnavailableError)) throw error;
      if (this.stopped) return;
      this.stopped = true;
      this.setStatus('FAILED', { error: error.message });
      return;
    }
    if (this.stopped) return;
    this.connectedProxyId = proxy?.proxyId;
    if (proxy) {
      this.deps.logger.info(
        { server: proxy.server, auth: !!proxy.username },
        'wwebjs: usando proxy',
      );
      // Item 11 — username sem password: a auth NÃO será enviada → 407 "inexplicável".
      if (proxy.username && !proxy.password) {
        this.deps.logger.warn(
          { server: proxy.server },
          'wwebjs: proxy tem username sem password — conectando SEM auth (provável 407). Corrija a credencial do proxy.',
        );
      }
    } else {
      // Sem proxy: o Chromium conectaria pelo IP do servidor (datacenter) — o WhatsApp vê esse IP
      // em Aparelhos Conectados. Paridade com o log de conexão sem proxy do Baileys (hardening 22/07).
      this.deps.logger.warn(
        { sessionId: this.deps.sessionId },
        'wwebjs: conectando SEM proxy — o WhatsApp verá o IP do servidor. Atribua um proxy residencial se anti-flag importar.',
      );
    }

    // NONE continua bloqueado quando o dono habilita a política global WA_REQUIRE_PROXY.
    // Sem proxy vivo e com o guard ligado, RECUSAMOS conectar em vez de vazar o IP do datacenter —
    // gatilho nº 1 de flag na conexão. Falha ANTES de resolver a webVersion (nada de rede à toa).
    // stopped=true corta a reconexão automática; um start manual, já com proxy atribuído à sessão,
    // reseta e tenta de novo. (No wwebjs o commit 1525e4e injetava requireProxy mas nunca o lia.)
    if (!proxy && this.deps.requireProxy) {
      this.stopped = true;
      this.deps.logger.error(
        { sessionId: this.deps.sessionId },
        'wwebjs: conexão BLOQUEADA — WA_REQUIRE_PROXY ligado e nenhum proxy vivo atribuído.',
      );
      this.setStatus('FAILED', {
        error:
          'Sem proxy vivo e WA_REQUIRE_PROXY ligado — conexão bloqueada para não vazar o IP do servidor. Atribua um proxy residencial à sessão e reinicie.',
      });
      return;
    }

    // Chromium inexistente (typo/ausência em WWEBJS_CHROME_PATH) só estouraria no launch, com um
    // ENOENT críptico do puppeteer. Falha ANTES (e antes de resolver a webVersion — nada de rede à
    // toa), com diagnóstico acionável, e corta a reconexão automática (stopped=true): reconectar
    // não conserta binário ausente. Depois do guard de proxy de propósito: segurança primeiro.
    try {
      await access(CHROME_PATH);
    } catch {
      this.stopped = true;
      this.deps.logger.error(
        { chromePath: CHROME_PATH },
        'wwebjs: Chromium não encontrado',
      );
      this.setStatus('FAILED', {
        error: `Chromium não encontrado em "${CHROME_PATH}" — instale-o na imagem ou corrija WWEBJS_CHROME_PATH.`,
      });
      return;
    }

    // Fixa a versão do WhatsApp Web (acelera/estabiliza o carregamento e evita quebra do Store).
    const mode =
      (await this.deps.resolveWwebjsWebVersion?.()) ?? WEB_VERSION_MODE;
    if (!isWwebjsVersionMode(mode)) {
      this.stopped = true;
      this.setStatus('FAILED', {
        error: 'Versão do WhatsApp Web inválida na configuração da sessão',
      });
      return;
    }
    const webVersion = await this.resolveWebVersion(mode, forceLive);
    // Item 6 — garante o HTML da versão no cache local: 1 download por versão, não por initialize.
    const hasLocalHtml = webVersion
      ? await this.ensureWebVersionHtml(webVersion)
      : false;

    // Proxy AUTENTICADO vai por forwarder LOCAL (proxy-chain), não por page.authenticate. Visto em
    // produção (13/08, Webshare static residential): o proxy responde o 407 do CONNECT com
    // "Connection: close", e a auth por desafio do Puppeteer (interceptação Fetch) não completa —
    // o Chromium falha com ERR_TUNNEL_CONNECTION_FAILED e o proxy (são) era marcado DEAD. O
    // forwarder inverte o jogo: o Chromium fala com 127.0.0.1 SEM auth e o proxy-chain injeta o
    // Proxy-Authorization no upstream JÁ no 1º CONNECT — o mesmo caminho proativo do
    // https-proxy-agent que faz o health-tester e o Baileys funcionarem nesses proxies. Cobre
    // página, service worker e WebSocket de uma vez. Doc: README do proxy-chain (anonymizeProxy).
    await this.closeAnonProxy(); // reconexão/retry pode ter deixado o forwarder do start anterior
    let proxyServer = proxy?.server ?? null;
    let nativeProxyAuth = false;
    if (proxy?.username && proxy.password) {
      try {
        this.anonProxyUrl = await anonymizeProxy(
          buildAuthProxyUrl(proxy.server, proxy.username, proxy.password),
        );
        proxyServer = this.anonProxyUrl;
        this.deps.logger.info(
          { upstream: proxy.server, local: this.anonProxyUrl },
          'wwebjs: proxy autenticado anonimizado em forwarder local (proxy-chain)',
        );
      } catch (e) {
        // Fallback: caminho antigo (page.authenticate) — tentar é melhor do que não conectar.
        nativeProxyAuth = true;
        this.deps.logger.warn(
          { err: (e as Error)?.message, server: proxy.server },
          'wwebjs: falha ao subir o forwarder local — caindo para page.authenticate (CONNECT pode falhar)',
        );
      }
    }

    if (!this.deps.lease || this.deps.authEpoch === undefined)
      throw new Error('wwebjs sem lease de auth');
    const nextGen = this.generation + 1;
    const current = (): boolean =>
      this.client === client && this.generation === nextGen;
    const client: Client = new Client({
      authStrategy: new FencedLocalAuth(
        this.deps.sessionId,
        this.deps.lease,
        this.deps.authEpoch,
        () => this.generation === nextGen,
        () => current() && !this.stopped && !this.logoutAttempted,
        () => {
          this.stopped = true;
        },
      ),
      ...(webVersion
        ? {
            webVersion,
            // Preferência: cache LOCAL (HTML pré-baixado no volume — zero rede por start);
            // fallback: cache remoto do wa-version (comportamento anterior).
            webVersionCache: hasLocalHtml
              ? { type: 'local' as const, path: WEB_CACHE_DIR }
              : { type: 'remote' as const, remotePath: WEB_VERSION_REMOTE },
          }
        : {}),
      userAgent: userAgentFor(this.deps.sessionId),
      // page.authenticate SÓ no fallback (forwarder local indisponível): o Chromium não aceita
      // user:pass na URL do --proxy-server, e a auth por desafio falha com proxies que fecham a
      // conexão no 407 do CONNECT (ver bloco do proxy-chain acima).
      ...(nativeProxyAuth && proxy?.username && proxy.password
        ? {
            proxyAuthentication: {
              username: proxy.username,
              password: proxy.password,
            },
          }
        : {}),
      puppeteer: {
        headless: true,
        executablePath: CHROME_PATH,
        // Sobe o teto de timeout das chamadas CDP (host carregado / sync lenta não derruba à toa).
        protocolTimeout: 240_000,
        defaultViewport: { width: 1024, height: 768 },
        args: [
          ...(proxyServer ? [`--proxy-server=${proxyServer}`] : []),
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          // Reduzem RAM/CPU do Chromium em servidor headless, sem afetar o WhatsApp Web.
          // Evita-se --single-process/--no-zygote de propósito (instabilizam o whatsapp-web.js).
          '--disable-gpu',
          '--disable-accelerated-2d-canvas',
          // Limite do heap JS por isolate; não limita ArrayBuffer/DOM nem o RSS do Chromium.
          '--js-flags=--max-old-space-size=512',
          '--disable-extensions',
          '--disable-component-update',
          '--disable-sync',
          '--disable-background-networking',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--disable-features=Translate,BackForwardCache,MediaRouter,OptimizationHints,AcceptCHFrame,CalculateNativeWinOcclusion,SpareRendererForSitePerProcess',
          '--mute-audio',
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-default-apps',
        ],
      },
      browserName: 'Chrome',
    });
    this.client = client;
    this.generation = nextGen;
    // Callbacks só valem para a geração viva (WA-08/09): um initialize que estourou o teto e
    // "acorda" depois, ou um destroy pendurado, não podem mexer em status/QR do client novo.
    this.lastLoadingPct = null; // página nova: progresso de sincronização recomeça do zero
    this.lastQrAt = null;
    this.lastPairingCode = null;
    this.setStatus('STARTING');
    if (webVersion && mode !== 'auto') {
      void this.checkPinnedBuildAge(webVersion); // P-026: idade da build fixa (não bloqueia)
    }

    // Progresso da sincronização offline — torna visível o "demora muito" (em vez de ficar cego no
    // STARTING). Útil para diagnosticar carregamento lento (ex.: via proxy).
    client.on('loading_screen', (percent: number, message: string) => {
      if (!current()) return;
      this.lastLoadingPct = Number(percent);
      this.deps.logger.info(
        { percent, message },
        'wwebjs: carregando WhatsApp Web',
      );
    });

    client.on('qr', (qr: string) => {
      if (!current()) return;
      this.lastQrAt = Date.now();
      void QRCode.toDataURL(qr, { margin: 1, width: 320 })
        .then((url) => {
          if (!current()) return;
          this.qrBase64 = url;
          this.setStatus('SCAN_QR_CODE');
        })
        .catch((e) =>
          this.deps.logger.error({ err: e }, 'wwebjs: falha ao gerar QR'),
        );
    });
    client.on('ready', () => {
      if (!current()) return;
      this.qrBase64 = null;
      this.lastPairingCode = null;
      this.reconnectAttempts = 0; // conexão OK: zera o backoff de reconexão
      this.setStatus('WORKING', {
        meJid: client.info?.wid?._serialized ?? null,
        mePushName: client.info?.pushname ?? null,
        error: null,
      });
      this.startMemoryProfile(client);
      void Promise.all([client.getWWebVersion(), client.pupBrowser?.version()])
        .then(([effectiveVersion, chromiumVersion]) => {
          if (!current()) return;
          const details = {
            sessionId: this.deps.sessionId,
            requestedVersion: webVersion ?? 'live',
            effectiveVersion,
            chromiumVersion: chromiumVersion ?? 'indisponível',
            chromiumPath: CHROME_PATH,
          };
          if (webVersion && effectiveVersion !== webVersion) {
            this.deps.logger.warn(
              details,
              'wwebjs: build efetiva diverge da versão pedida',
            );
          } else {
            this.deps.logger.info(
              details,
              'wwebjs: build efetiva e Chromium da sessão',
            );
          }
        })
        .catch((err) =>
          this.deps.logger.warn(
            { err, sessionId: this.deps.sessionId },
            'wwebjs: falha ao ler a build efetiva/Chromium',
          ),
        );
      // O ready reaparece após reload/heal. A agenda e o merge persistem no banco e só precisam
      // da primeira sincronização desta instância, não de outra varredura CDP a cada heal.
      if (!this.addressBookSynced) {
        this.addressBookSynced = true;
        setTimeout(() => void this.mergeExistingLids(), 4000);
        setTimeout(() => void this.syncAddressBook(), 3000);
      }
    });
    client.on('auth_failure', (m: string) => {
      if (!current()) return;
      this.setStatus('FAILED', { error: `auth_failure: ${m}` });
    });
    // Diagnóstico de estabilidade: CONFLICT/UNPAIRED/TIMEOUT chegam AQUI antes do 'disconnected' —
    // no log fica claro o PORQUÊ da queda (ex.: UNPAIRED = desvinculado pelo celular; CONFLICT =
    // outro WhatsApp Web abriu com a mesma conta). Sem isto, só se via o sintoma (a desconexão).
    client.on('change_state', (state) => {
      this.deps.logger.warn(
        { sessionId: this.deps.sessionId, state },
        'wwebjs: estado da conexão mudou',
      );
    });
    // Login por código: o WhatsApp renova o pairing code a cada ~3 min; a rota devolve só o
    // primeiro. O renovado aparece no log — sem isto, código expirado = beco sem saída silencioso.
    client.on('code', (code: string) => {
      if (!current()) return;
      if (this.lastPairingCode) this.pairingRenewals += 1;
      if (this.pairingRenewals > MAX_PAIRING_RENEWALS) {
        this.stopped = true;
        void this.serialize(async () => {
          if (!current()) return;
          await this.destroyWithTimeout();
          this.client = null;
          await this.closeAnonProxy();
          this.lastPairingCode = null;
          this.setStatus('FAILED', {
            error: `Código de pareamento renovado ${MAX_PAIRING_RENEWALS} vezes sem conclusão — reinicie a sessão manualmente`,
          });
        });
        return;
      }
      // WA-18: o código é segredo efêmero de autenticação — NÃO vai para o log. Fica em memória e
      // sai só para o chamador autenticado (GET /:id/qr → pairingCode).
      this.lastPairingCode = code;
      this.lastQrAt = Date.now();
      this.deps.logger.info(
        { sessionId: this.deps.sessionId },
        'wwebjs: pairing code renovado (disponível em GET /sessions/:id/qr)',
      );
    });
    client.on('disconnected', (reason: unknown) => {
      if (!current()) return;
      void this.handleDisconnect(reason);
    });
    // message_create capta recebidas E enviadas de QUALQUER device (inclusive do celular). As enviadas
    // pelo painel já são emitidas no sendText/sendMedia (com telefone + metadados) e deduplicadas aqui
    // via sentByPanel; resta capturar as enviadas pelo celular. O @lid é resolvido para telefone (merge).
    client.on(
      'message_create',
      (msg: Message) => void this.onMessageCreate(msg),
    );
    // G3 — ACK de entrega/leitura. O wwebjs entrega o ack como número (MessageAck).
    client.on('message_ack', (msg: Message, ack: number) =>
      this.onMessageAck(msg, ack),
    );
    // W6 — reação RECEBIDA (o lead reagiu a uma mensagem). Emite o evento message.reaction.
    client.on('message_reaction', (r: Reaction) => void this.onReaction(r));

    // Aguarda o initialize (já serializado pelo mutex de ciclo de vida) para garantir cleanup
    // determinístico: quando o `goto` falha (proxy), `this.pupBrowser` já foi setado (Client.js:477)
    // e o `destroy()` fecha o Chromium — não fica órfão. A falha NÃO propaga como HTTP 500: vira
    // status FAILED com mensagem acionável; o painel acompanha via status/QR.
    try {
      // Teto (WA-08): a rejeição tardia da promise órfã é engolida pelo raceStoreOp; o client
      // antigo é destruído em handleInitFailure e seus callbacks ficam mudos (`current()`).
      await raceStoreOp(
        client.initialize(),
        this.initTimeoutMs,
        'wwebjs: initialize não completou',
      );
    } catch (e) {
      await this.handleInitFailure(e, attempt, webVersion);
    }
  }

  // P-026 — consulta o catálogo do wa-version (cache de processo, 6h, single-flight) e loga a
  // idade da build fixa. WARN acima de BUILD_AGE_WARN_DAYS ou a menos de 14 dias do expire — é
  // gatilho de VERIFICAÇÃO (parear uma sessão de teste), não prova de defeito. Nunca bloqueia.
  private async checkPinnedBuildAge(version: string): Promise<void> {
    try {
      const catalog = await loadBuildCatalog();
      if (!catalog) return;
      const entry = catalog.versions.find((v) => v.version === version);
      if (!entry) {
        this.deps.logger.warn(
          { version, currentVersion: catalog.currentVersion },
          'wwebjs: build fixa do WhatsApp Web não consta no catálogo wa-version — revalide WWEBJS_WEB_VERSION (P-026)',
        );
        return;
      }
      const now = Date.now();
      const ageDays = entry.released
        ? Math.floor((now - Date.parse(entry.released)) / 86_400_000)
        : null;
      const daysToExpire = entry.expire
        ? Math.floor((Date.parse(entry.expire) - now) / 86_400_000)
        : null;
      const info = {
        version,
        ageDays,
        daysToExpire,
        currentVersion: catalog.currentVersion,
      };
      if (
        (ageDays !== null && ageDays > BUILD_AGE_WARN_DAYS) ||
        (daysToExpire !== null && daysToExpire < 14)
      ) {
        this.deps.logger.warn(
          info,
          `wwebjs: build fixa do WhatsApp Web com ${ageDays ?? '?'} dias — novos pareamentos por QR podem não completar (P-026/B-003): pareie uma sessão de teste e, se falhar, atualize WWEBJS_WEB_VERSION para uma build validada`,
        );
      } else {
        this.deps.logger.info(info, 'wwebjs: build fixa do WhatsApp Web');
      }
    } catch (e) {
      this.deps.logger.warn(
        { err: (e as Error).message },
        'wwebjs: não consegui verificar a idade da build fixa (catálogo indisponível)',
      );
    }
  }

  // Item 6 — garante o HTML da versão no cache LOCAL (volume persistente): baixa do wa-version
  // só quando o arquivo ainda não existe. true = dá para usar o LocalWebCache (lê do disco).
  private async ensureWebVersionHtml(version: string): Promise<boolean> {
    const file = join(WEB_CACHE_DIR, `${version}.html`);
    try {
      await access(file);
      return true;
    } catch {
      /* ainda não baixado */
    }
    try {
      const res = await fetch(
        WEB_VERSION_REMOTE.replace('{version}', version),
        { signal: AbortSignal.timeout(30_000) },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      await mkdir(WEB_CACHE_DIR, { recursive: true });
      await writeFile(file, html);
      this.deps.logger.info(
        { version },
        'wwebjs: HTML da webVersion baixado para o cache local',
      );
      return true;
    } catch (e) {
      this.deps.logger.warn(
        { version, err: (e as Error).message },
        'wwebjs: falha ao pré-baixar o HTML da webVersion — usando cache remoto',
      );
      return false;
    }
  }

  // Resolve a versão do WhatsApp Web a fixar NESTE start. null = não fixa ('live'/forceLive).
  // No modo 'auto', consulta a currentVersion do wa-version com cache de processo; se o fetch
  // falhar, cai no DEFAULT_WEB_VERSION.
  private async resolveWebVersion(
    mode: string,
    forceLive: boolean,
  ): Promise<string | null> {
    if (forceLive || mode === 'live') return null;
    if (mode !== 'auto') return mode;
    if (
      autoWebVersion &&
      Date.now() - autoWebVersion.fetchedAt < AUTO_WEB_VERSION_TTL_MS
    ) {
      return autoWebVersion.version;
    }
    try {
      const res = await fetch(WA_VERSIONS_JSON, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { currentVersion?: string };
      if (!j.currentVersion) {
        throw new Error('versions.json sem currentVersion');
      }
      if (
        !isWwebjsVersionMode(j.currentVersion) ||
        j.currentVersion === 'auto' ||
        j.currentVersion === 'live'
      ) {
        throw new Error('versions.json com versão inválida');
      }
      autoWebVersion = { version: j.currentVersion, fetchedAt: Date.now() };
      this.deps.logger.info(
        { version: j.currentVersion },
        'wwebjs: webVersion corrente resolvida (auto)',
      );
      return j.currentVersion;
    } catch (e) {
      this.deps.logger.warn(
        { err: (e as Error).message, fallback: DEFAULT_WEB_VERSION },
        'wwebjs: não consegui resolver a webVersion corrente — usando o default fixo',
      );
      return DEFAULT_WEB_VERSION;
    }
  }

  // Trata falha do client.initialize() (Puppeteer/WhatsApp Web). Em vez de propagar (500), registra,
  // limpa o client e marca a sessão como FAILED com um diagnóstico — com destaque para erros de proxy
  // (credencial rejeitada no CONNECT do Chromium) e para o lock de perfil órfão. Antes de desistir,
  // tenta os fallbacks (proxy seguinte / webVersion live) limitados por `attempt`.
  private async handleInitFailure(
    e: unknown,
    attempt: number,
    pinnedVersion: string | null,
  ): Promise<void> {
    const msg = (e as Error)?.message ?? String(e);
    const isInitTimeout = /initialize não completou/.test(msg);
    const proxyFailure = classifyProxyFailure(msg);
    const isProxyAuth = proxyFailure === 'PROXY_AUTH';
    const isProxyTunnel = proxyFailure === 'PROXY_TUNNEL';
    const proxyId = this.connectedProxyId;
    const isBrowserLock = /already running for|ProcessSingleton/i.test(msg);
    this.deps.logger.error(
      {
        err: e,
        proxyAuth: isProxyAuth,
        proxyTunnel: isProxyTunnel,
        browserLock: isBrowserLock,
        initTimeout: isInitTimeout,
      },
      'wwebjs: falha ao inicializar',
    );
    // Limpa SEMPRE (mesmo se houve stop concorrente) para não deixar o Chromium órfão. Com TETO
    // (WA-09): um destroy pendurado não pode segurar o mutex — o clearStaleSingletonLocks do
    // próximo start remove o lock de um eventual órfão.
    await this.destroyWithTimeout();
    this.client = null;
    await this.closeAnonProxy(); // um retry (doStart abaixo) sobe forwarder novo; sem retry, libera a porta
    if (this.stopped) return; // stop()/logout() pediu parada — não sobrescreve o STOPPED
    // WA-08: initialize pendurado — 1 retentativa com a MESMA build (proxy/rede lentos); na 2ª,
    // FAILED com motivo. Não cai para a build live: pendurar não é sintoma de build expirada.
    if (isInitTimeout) {
      if (attempt === 0) {
        this.deps.logger.warn(
          { timeoutMs: this.initTimeoutMs },
          'wwebjs: initialize estourou o teto — retentando uma vez',
        );
        return this.doStart(attempt + 1, false);
      }
      this.setStatus('FAILED', {
        error: `Inicialização do WhatsApp Web não completou em ${Math.round(this.initTimeoutMs / 1000)}s (2 tentativas) — verifique proxy/rede/Chromium e reinicie a sessão (POST /restart). Ajuste WWEBJS_INIT_TIMEOUT_MS se a rede for lenta.`,
      });
      return;
    }
    // Item 8 — fallback de proxy: o proxy atual falhou em uso real. Marca-o DEAD e, nos modos
    // rotativos, tenta de novo UMA vez — o resolve() do retry pula os DEAD e entrega o próximo
    // candidato (ou FAILED explícito se não houver candidato elegível). No SINGLE
    // o proxy foi pinado de propósito: não se rotaciona nem se conecta direto por conta própria —
    // a sessão fica FAILED com o motivo acionável.
    if (
      (isProxyAuth || isProxyTunnel) &&
      proxyId &&
      attempt === 0 &&
      this.deps.reportProxyFailure
    ) {
      try {
        const r = await this.deps.reportProxyFailure(
          isProxyAuth ? 'PROXY_AUTH' : 'PROXY_TUNNEL',
          proxyId,
        );
        if (
          r.marked &&
          (r.mode === 'RANGE' || r.mode === 'GLOBAL_ROUND_ROBIN')
        ) {
          this.deps.logger.warn(
            { mode: r.mode },
            'wwebjs: proxy marcado DEAD — tentando o próximo candidato',
          );
          return this.doStart(attempt + 1, false);
        }
      } catch (err) {
        this.deps.logger.error(
          { err },
          'wwebjs: falha ao reportar proxy morto',
        );
      }
    }
    // Item 10 — fallback da webVersion fixa: falha de init que NÃO é proxy nem lock de perfil, com
    // versão fixada, é compatível com versão EXPIRADA pela Meta. Tenta UMA vez sem fixar ('live').
    if (
      !isProxyAuth &&
      !isProxyTunnel &&
      !isBrowserLock &&
      pinnedVersion &&
      attempt < 2
    ) {
      // Cascata de 14/08: o gate de ~30s do initialize ("Waiting failed") falha ESPORADICAMENTE
      // em boot lento (proxy + host carregado) mesmo com build pinada VÁLIDA — e o fallback
      // imediato para a live derrubava a sessão na build mais nova (sync trava em 99%, B-002).
      // Agora: 1ª falha → retenta a MESMA build pinada; 2ª falha → aí sim tenta a live.
      const retryLive = attempt >= 1;
      this.deps.logger.warn(
        { pinnedVersion, attempt },
        retryLive
          ? 'wwebjs: init falhou DE NOVO com a webVersion fixa — possível versão expirada; tentando com a versão live. Atualize WWEBJS_WEB_VERSION (use "auto" ou a currentVersion de github.com/wppconnect-team/wa-version).'
          : 'wwebjs: init falhou com a webVersion fixa — retentando com a MESMA build (gate de init falha esporadicamente em boot lento; live só em último caso)',
      );
      return this.doStart(attempt + 1, retryLive);
    }
    const error = isProxyAuth
      ? `Proxy rejeitou a autenticação (ERR_INVALID_AUTH_CREDENTIALS): credencial do proxy desta sessão está incorreta. Sincronize o pool (Webshare) ou troque/remova o proxy.`
      : isProxyTunnel
        ? `Não foi possível conectar pelo proxy (${msg.split(' at ')[0]}): proxy indisponível ou exigindo auth. Troque/remova o proxy desta sessão.`
        : isBrowserLock
          ? `Instância anterior do navegador ainda ativa para esta sessão (perfil bloqueado). Pare a sessão e tente novamente; se persistir, reinicie o serviço.`
          : `Falha ao iniciar a sessão: ${msg}`;
    this.setStatus('FAILED', { error });
  }

  // Trata a queda da conexão (evento 'disconnected'). Dois problemas que este handler resolve:
  // (1) a lib chama `this.destroy()` internamente ao detectar o estado não-aceito (Client.js:851),
  //     mas mantém a instância viva; sem zerar `this.client`, o doStart:140 (`if (this.client) return`)
  //     faz TODO start/restart virar no-op silencioso e a sessão nunca volta.
  // (2) não havia reconexão automática — a sessão ficava DEGRADED até intervenção manual.
  // Espelha o Baileys (baileys.engine.ts:641-666): backoff exponencial + jitter, teto MAX_RECONNECT,
  // reconexão serializada re-checando `stopped` DENTRO da fila (um stop()/logout() que entrou entre o
  // agendamento e a execução cancela a reconexão em vez de ressuscitar o Chromium).
  private async handleDisconnect(reason: unknown): Promise<void> {
    const dead = this.client;
    const code = String(reason);
    // Com TETO (WA-09): a própria lib já pode ter destruído, ou o Chromium pode estar travado —
    // nos dois casos não podemos ficar presos aqui (o handler roda fora do mutex).
    if (dead && this.client === dead) {
      await this.destroyWithTimeout();
    } else {
      await raceStoreOp(
        Promise.resolve(dead?.destroy()).catch((err) =>
          this.deps.logger.debug(
            { err },
            'wwebjs: destroy do client antigo rejeitou (já estava morto)',
          ),
        ),
        this.destroyTimeoutMs,
        'destroy do client antigo',
      ).catch((err) =>
        this.deps.logger.warn(
          { err },
          'wwebjs: destroy do client antigo estourou o teto — Chromium pode ficar órfão até o próximo start',
        ),
      );
    }
    // Só zera se ninguém trocou o client no meio-tempo (não nula uma instância nova de reconexão).
    if (this.client === dead) {
      this.client = null;
      this.qrBase64 = null;
      this.lastPairingCode = null;
      // Forwarder do start que caiu não serve mais (a reconexão sobe um novo no doStart).
      await this.closeAnonProxy();
    }

    if (this.stopped && this.logoutAttempted) {
      this.setStatus('STOPPED', { error: null });
      return;
    }

    // O próprio WhatsApp encerrou a autorização ou impôs bloqueio. Reconectar aqui recriava QR
    // indefinidamente e podia disputar a conta em CONFLICT. Só um start manual pode voltar.
    if (['LOGOUT', 'UNPAIRED', 'UNPAIRED_IDLE', 'CONFLICT'].includes(code)) {
      this.stopped = true;
      this.setStatus('STOPPED', {
        error: `${code}: reconexão automática suspensa; confira o aparelho e inicie manualmente`,
      });
      return;
    }
    if (this.stopped) {
      this.setStatus('STOPPED', { error: null });
      return;
    }
    if (code === 'TOS_BLOCK' || code === 'SMB_TOS_BLOCK') {
      this.stopped = true;
      this.setStatus('FAILED', {
        error: `${code}: bloqueio informado pelo WhatsApp; não tentar novo QR automaticamente`,
      });
      return;
    }

    this.reconnectAttempts += 1;
    if (this.reconnectAttempts > MAX_RECONNECT) {
      this.setStatus('DEGRADED', {
        error: `desconectado (${String(reason)}); falha ao reconectar após ${MAX_RECONNECT} tentativas — reinicie a sessão (POST /restart)`,
      });
      return;
    }
    const delay =
      Math.min(30_000, 1_000 * 2 ** this.reconnectAttempts) +
      Math.floor(Math.random() * 1_000);
    this.setStatus('DEGRADED', {
      error: `desconectado (${String(reason)}) — reconectando (tentativa ${this.reconnectAttempts}/${MAX_RECONNECT})`,
    });
    this.deps.logger.warn(
      { reason: String(reason), attempt: this.reconnectAttempts, delay },
      'wwebjs: reconectando sessão',
    );
    setTimeout(() => {
      if (this.stopped) return;
      void this.serialize(() =>
        this.stopped ? Promise.resolve() : this.doStart(),
      ).catch((e) =>
        this.deps.logger.error({ err: e }, 'wwebjs: erro ao reconectar'),
      );
    }, delay);
  }

  // Fecha o forwarder local (proxy-chain) deste start, se houver — libera a porta e derruba
  // conexões pendentes (closeConnections=true: o Chromium já morreu/vai morrer, não há o que drenar).
  // Idempotente e à prova de dupla chamada (zera a referência ANTES do await).
  private async closeAnonProxy(): Promise<void> {
    const url = this.anonProxyUrl;
    if (!url) return;
    this.anonProxyUrl = null;
    await closeAnonymizedProxy(url, true).catch((err) =>
      this.deps.logger.warn(
        { err },
        'wwebjs: falha ao fechar o forwarder do proxy — a porta local pode ficar presa',
      ),
    );
  }

  // Fecha o Chromium com TETO de tempo: um destroy() que pendura (Chromium travado) não pode
  // bloquear a fila `lifecycle` (mutex) desta sessão para sempre — sem o teto, todo start/stop/logout
  // futuro penduraria atrás dele. Se expirar ou rejeitar, encerra apenas a árvore de PIDs daquele
  // Client, sem deixar um Chromium órfão nem alcançar os browsers das outras sessões.
  // Retorna se fechou LIMPO (destroy completou dentro do teto — P-015): false = estouro/rejeição;
  // o browser pode morrer no meio de escritas do perfil.
  private async destroyWithTimeout(): Promise<boolean> {
    const client = this.client;
    if (!client) return true; // nada aberto = nada a sujar
    this.stopMemoryProfile();
    const browserProcess = client.pupBrowser?.process?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((r) => {
      timer = setTimeout(() => r(false), this.destroyTimeoutMs);
    });
    try {
      const clean = await Promise.race([
        client.destroy().then(
          () => true,
          () => false,
        ),
        timeout,
      ]);
      if (!clean) {
        // Só a árvore do browser pertencente a ESTE Client. Filhos primeiro; PID inválido ou do
        // próprio gateway é recusado por chromiumProcessTree. Sem matar outros Chromiums da VPS.
        const browserPid = browserProcess?.pid;
        if (
          browserPid &&
          browserProcess.exitCode === null &&
          browserProcess.signalCode === null
        ) {
          const pids = chromiumProcessTree(browserPid).reverse();
          for (const pid of pids) {
            try {
              process.kill(pid, 'SIGKILL');
            } catch {
              // Já encerrou entre a enumeração e o sinal.
            }
          }
          this.deps.logger.warn(
            { browserPid, processes: pids.length },
            'wwebjs: Chromium órfão encerrado por PID após destroy falhar/expirar',
          );
        }
      }
      return clean;
    } finally {
      if (timer) clearTimeout(timer); // não deixa o timer vivo após um destroy rápido
    }
  }

  // P-015 — grava o marcador de "fechado limpo" no perfil. Só chega aqui após um destroy que
  // completou dentro do teto E com um client que existia (hadClient nos chamadores) — marcar sem
  // ter havido browser mascararia um fechamento sujo anterior. writeFile falha se o dir não existe
  // (sessão que nunca logou) → noop.
  private async markCleanShutdown(): Promise<void> {
    await writeFile(
      join(authDirOf(this.deps.sessionId), CLEAN_SHUTDOWN_MARKER),
      new Date().toISOString(),
    ).catch((err) =>
      this.deps.logger.debug(
        { err },
        'wwebjs: marcador de fechamento limpo não gravado (perfil inexistente?)',
      ),
    );
  }

  // P-015 — consumido no início do doStart: perfil presente SEM o marcador = o último encerramento
  // foi sujo. O WARN é o diagnóstico em prod: se o QR for exigido logo em seguida, a hipótese da
  // P-015 (shutdown sujo invalida o LocalAuth) está confirmada para ESTA ocorrência; se o start
  // vier de perfil limpo e o QR for exigido mesmo assim, a causa é outra (ex.: perfil da build
  // errada) e o log refuta a hipótese.
  private async consumeCleanShutdownMarker(): Promise<void> {
    const dir = authDirOf(this.deps.sessionId);
    const hasProfile = await access(dir).then(
      () => true,
      () => false,
    );
    if (!hasProfile) return; // perfil virgem — nada a diagnosticar
    const marker = join(dir, CLEAN_SHUTDOWN_MARKER);
    const wasClean = await access(marker).then(
      () => true,
      () => false,
    );
    if (wasClean) {
      // Remove ANTES do launch: se ESTA execução morrer suja, o próximo start não acha o marcador.
      await rm(marker, { force: true }).catch((err) =>
        this.deps.logger.warn(
          { err },
          'wwebjs: não removi o marcador de fechamento limpo — um crash agora passaria por fechamento limpo',
        ),
      );
      this.deps.logger.info(
        'wwebjs: perfil fechado limpo na última execução (marcador presente)',
      );
      return;
    }
    this.deps.logger.warn(
      'wwebjs: perfil existente SEM marca de fechamento limpo — o último encerramento foi sujo (crash/SIGKILL/teto de shutdown estourado). Se o WhatsApp exigir QR agora, a causa é esta (P-015).',
    );
  }

  stop(): Promise<void> {
    // `stopped` marcado FORA da fila (paridade com o Baileys, baileys.engine.ts): cancela na hora
    // reconexões agendadas mesmo com o doStop enfileirado atrás de uma operação lenta no mutex.
    this.stopped = true;
    return this.serialize(() => this.doStop());
  }

  private async doStop(): Promise<void> {
    this.stopped = true;
    if (this.logoutPending)
      throw new Error(
        'Logout remoto ainda pendente; fechamento não confirmado',
      );
    const hadClient = this.client !== null;
    const clean = await this.destroyWithTimeout();
    await this.closeAnonProxy();
    if (!clean) {
      this.setStatus('DEGRADED', {
        error: 'Fechamento do Chromium não confirmado',
      });
      throw new Error(
        'Fechamento do Chromium não confirmado; sessão permanece em draining',
      );
    }
    this.client = null;
    if (hadClient && clean) await this.markCleanShutdown(); // P-015: diagnóstico no próximo start
    this.qrBase64 = null; // não servir um QR morto de sessão parada via getQrBase64()
    this.lastPairingCode = null;
    // error: null — parada pedida pelo usuário encerra a história da execução anterior; sem isto o
    // painel exibia "desconectado (LOGOUT) — reconectando (tentativa 1/5)" numa sessão STOPPED.
    this.setStatus('STOPPED', { error: null });
  }

  // P-015 — encerramento do PROCESSO (SIGTERM do redeploy). NÃO passa pelo mutex de ciclo de vida:
  // se uma operação pendurada segura a fila (ex.: logout numa página travada), o stop() serializado
  // nunca começaria dentro do grace period e o container morreria com o Chromium no meio de
  // escritas → perfil sujo → WhatsApp exige QR na volta (a P-015 em si). destroy() direto com teto
  // fecha o browser (flush do perfil) mesmo com a fila presa. NÃO emite/persiste status: o
  // findAutostart só reidrata WORKING/STARTING/SCAN_QR/PAIRING/DEGRADED — persistir STOPPED aqui
  // impediria a sessão de voltar no container novo.
  async shutdown(): Promise<void> {
    this.stopped = true;
    if (this.logoutPending)
      throw new Error(
        'Logout remoto ainda pendente; fechamento não confirmado',
      );
    this.stopSyncWatchdog();
    this.stopMemoryProfile();
    const startedAt = Date.now();
    const hadClient = this.client !== null;
    const clean = await this.destroyWithTimeout();
    await this.closeAnonProxy();
    if (!clean) {
      this.deps.logger.warn(
        { elapsedMs: Date.now() - startedAt },
        'wwebjs: shutdown estourou o teto do destroy — fechamento não confirmado; o Chromium pode invalidar o LocalAuth (P-015)',
      );
      throw new Error('Fechamento do Chromium não confirmado no shutdown');
    }
    this.client = null;
    if (!hadClient) return; // nada estava aberto — sem browser, sem marcador, sem log
    if (clean) await this.markCleanShutdown();
    const elapsedMs = Date.now() - startedAt;
    this.deps.logger.info(
      { elapsedMs },
      'wwebjs: shutdown fechou o Chromium limpo',
    );
  }

  logout(): Promise<void> {
    this.stopped = true; // fora da fila — mesma razão do stop()
    return this.serialize(() => this.doLogout());
  }

  private async doLogout(): Promise<void> {
    this.stopped = true;
    if (this.logoutPending)
      throw new Error(
        'Logout remoto ainda pendente; fechamento não confirmado',
      );
    if (this.client && !this.logoutAttempted) {
      this.logoutAttempted = true;
      let settled = false;
      const remote = Promise.resolve()
        .then(() => this.client!.logout())
        .then(
          () => {
            settled = true;
          },
          (e: unknown) => {
            settled = true;
            throw e;
          },
        );
      this.logoutPending = remote;
      void remote
        .finally(() => {
          if (this.logoutPending === remote) this.logoutPending = null;
        })
        .catch(() => undefined);
      try {
        // logout() do wwebjs faz o round-trip com o WhatsApp E remove o userDataDir (LocalAuth).
        await raceStoreOp(
          remote,
          this.logoutTimeoutMs,
          'logout do WhatsApp não respondeu',
        );
      } catch (e) {
        if (!settled) {
          this.setStatus('DEGRADED', { error: 'Logout remoto ainda pendente' });
          throw new Error(
            'Logout remoto ainda pendente; fechamento não confirmado',
            { cause: e },
          );
        }
        // Falha já encerrada: não resta operação tardia que possa remover o perfil novo.
        this.deps.logger.warn(
          { err: e },
          'wwebjs: logout() falhou — seguindo para destroy+purga',
        );
      }
    }
    if (!(await this.destroyWithTimeout())) {
      this.setStatus('DEGRADED', {
        error: 'Fechamento do Chromium não confirmado',
      });
      throw new Error('Fechamento do Chromium não confirmado no logout');
    }
    this.client = null;
    await this.closeAnonProxy();
    this.qrBase64 = null;
    this.lastPairingCode = null;
    // O manager separa e limpa o perfil sob a lease; FencedLocalAuth faz o mesmo no callback
    // interno da biblioteca, inclusive no evento framenavigated/LOGOUT.
    this.setStatus('STOPPED', { error: null });
  }

  async requestPairingCode(phoneNumber: string): Promise<string> {
    if (this.logoutPending) throw new Error('Logout remoto ainda pendente');
    const code = await this.req().requestPairingCode(
      phoneNumber.replace(/\D/g, ''),
    );
    // Paridade com o Baileys (baileys.engine.ts:1416): o painel/n8n distingue "esperando o código
    // ser digitado" de "esperando QR". O evento 'code' (acima) guarda as renovações (~3 min) —
    // o código atual sai em GET /:id/qr (pairingCode), nunca no log (WA-18).
    this.lastPairingCode = code;
    this.lastQrAt = Date.now();
    this.setStatus('PAIRING_CODE');
    return code;
  }

  async sendText(
    to: string,
    text: string,
    opts?: SendOptions,
  ): Promise<{ keyId: string; jid: string }> {
    const c = this.req();
    await this.assertPageResponsive(); // P-016: página travada → erro em ~10s, não silêncio
    const jid = this.toChatId(to);
    const mentions = this.toMentionIds(opts?.mentions);
    // Evento/retorno/banco seguem no telefone (canônico); só o TRANSPORTE reroteia a @lid.
    const sent = await this.withLidFallback(jid, (dest) =>
      c.sendMessage(dest, text, mentions ? { mentions } : {}),
    );
    const keyId = sent.id?._serialized ?? '';
    if (keyId) this.rememberPanel(keyId);
    this.deps.onEvent('message', {
      keyId,
      chatJid: jid,
      senderJid: c.info?.wid?._serialized ?? null,
      fromMe: true,
      type: 'text',
      text,
      isCold: opts?.cold ?? false,
      idempotencyKey: opts?.idempotencyKey ?? null,
      source: 'api',
      timestamp: Math.floor(Date.now() / 1000),
    });
    return { keyId, jid };
  }

  async sendMedia(
    to: string,
    input: SendMediaInput,
  ): Promise<{ keyId: string; jid: string }> {
    if (input.buffer.length > WWEBJS_MEDIA_SEND_MAX_BYTES) {
      throw new Error('Mídia acima do teto de 24 MB para envio WWEBJS');
    }
    // O deadline libera a requisição; a fila continua ocupada até a operação real terminar.
    // Assim um CDP tardio não concorre com a próxima mídia desta sessão.
    const work = this.mediaQueue.run(() => this.sendMediaQueued(to, input));
    try {
      return await mediaDeadline(work, WWEBJS_MEDIA_TIMEOUT_MS);
    } catch (err) {
      if (err instanceof MediaDeadlineError)
        throw new PendingMediaSendError(work);
      throw err;
    }
  }

  private async sendMediaQueued(
    to: string,
    input: SendMediaInput,
  ): Promise<{ keyId: string; jid: string }> {
    const c = this.req();
    await this.assertPageResponsive(); // P-016: página travada → erro em ~10s, não silêncio
    const jid = this.toChatId(to);
    const media = new MessageMedia(
      input.mimetype,
      input.buffer.toString('base64'),
      input.fileName ?? undefined,
    );
    // Fidelidade de tipo: sem sendMediaAsDocument/Sticker o wwebjs infere pelo mime — um sticker ia
    // como imagem comum e um arquivo pedido como 'document' podia perder o fileName.
    const mentions = this.toMentionIds(input.mentions);
    const sent = await this.withLidFallback(jid, (dest) =>
      c.sendMessage(dest, media, {
        caption: input.caption ?? undefined,
        sendAudioAsVoice: input.ptt,
        sendMediaAsDocument: input.type === 'document',
        sendMediaAsSticker: input.type === 'sticker',
        ...(mentions ? { mentions } : {}),
      }),
    );
    // Guard: o wwebjs devolve null/undefined para conteúdo/destino não suportado (canal, status) —
    // sem isto o `sent.id` estourava com TypeError em vez de um erro claro.
    if (!sent) {
      throw new Error(
        'wwebjs: envio de mídia não retornou mensagem (conteúdo ou destino não suportado)',
      );
    }
    const keyId = sent.id?._serialized ?? '';
    if (keyId) this.rememberPanel(keyId);

    // Sobe a própria mídia enviada ao S3 (mesma pipeline da recebida) para aparecer no Inbox e para
    // o webhook receber a mediaUrl — paridade com o Baileys (baileys.engine.ts:896-912). Antes o
    // mediaKey saía sempre null e o binário do que o painel mandou nunca ficava disponível.
    let mediaKey: string | null = null;
    try {
      const ext = extOf(input.mimetype, input.fileName ?? null);
      const safeId = (keyId || String(Date.now())).replace(
        /[^a-zA-Z0-9_-]/g,
        '',
      );
      mediaKey = `media/${this.deps.sessionId}/${safeId}.${ext}`;
      await this.deps.storeMedia?.(mediaKey, input.buffer, input.mimetype);
    } catch (e) {
      this.deps.logger.error(
        { err: e, reason: (e as Error)?.message },
        'wwebjs: falha ao armazenar mídia enviada — seguirá SEM mediaKey',
      );
      mediaKey = null;
    }

    this.deps.onEvent('message', {
      keyId,
      chatJid: jid,
      senderJid: c.info?.wid?._serialized ?? null,
      fromMe: true,
      type: input.type,
      text: input.caption ?? null,
      isCold: input.cold ?? false,
      idempotencyKey: input.idempotencyKey ?? null,
      source: 'api',
      mediaType: input.type,
      mimetype: input.mimetype,
      fileName: input.fileName ?? null,
      fileSize: input.buffer.length,
      mediaKey,
      timestamp: Math.floor(Date.now() / 1000),
    });
    return { keyId, jid };
  }

  async sendLocation(
    to: string,
    input: SendLocationInput,
  ): Promise<{ keyId: string; jid: string }> {
    const c = this.req();
    await this.assertPageResponsive(); // P-016: página travada → erro em ~10s, não silêncio
    const jid = this.toChatId(to);
    const loc = new Location(input.latitude, input.longitude, {
      name: input.name ?? undefined,
      address: input.address ?? undefined,
    });
    const sent = await this.withLidFallback(jid, (dest) =>
      c.sendMessage(dest, loc),
    );
    if (!sent)
      throw new Error('wwebjs: envio de localização não retornou mensagem');
    const keyId = sent.id?._serialized ?? '';
    if (keyId) this.rememberPanel(keyId);
    // P-077 (E24): o eco leva o mesmo texto da localização RECEBIDA (rótulo + link do mapa).
    this.emitOutbound(
      keyId,
      jid,
      'location',
      formatLocation({
        latitude: input.latitude,
        longitude: input.longitude,
        name: input.name,
        address: input.address,
      }),
      input,
    );
    return { keyId, jid };
  }

  async sendPoll(
    to: string,
    input: SendPollInput,
  ): Promise<{ keyId: string; jid: string }> {
    const c = this.req();
    await this.assertPageResponsive(); // P-016: página travada → erro em ~10s, não silêncio
    const jid = this.toChatId(to);
    const poll = new Poll(input.name, input.options, {
      allowMultipleAnswers: input.multi ?? false,
      messageSecret: undefined,
    });
    const sent = await this.withLidFallback(jid, (dest) =>
      c.sendMessage(dest, poll),
    );
    if (!sent)
      throw new Error('wwebjs: envio de enquete não retornou mensagem');
    const keyId = sent.id?._serialized ?? '';
    if (keyId) this.rememberPanel(keyId);
    // P-077 (E24): o eco leva a pergunta + "• opção" por linha, como a enquete RECEBIDA.
    this.emitOutbound(
      keyId,
      jid,
      'poll',
      formatPoll(input.name, input.options),
      input,
    );
    return { keyId, jid };
  }

  // Eco de um envio nosso (fromMe=api) para o EventBus — persistência + webhook + reply-rate (G1).
  private emitOutbound(
    keyId: string,
    jid: string,
    type: string,
    text: string | null,
    opts: SendOptions,
  ): void {
    this.deps.onEvent('message', {
      keyId,
      chatJid: jid,
      senderJid: this.client?.info?.wid?._serialized ?? null,
      fromMe: true,
      type,
      text,
      isCold: opts.cold ?? false,
      idempotencyKey: opts.idempotencyKey ?? null,
      source: 'api',
      timestamp: Math.floor(Date.now() / 1000),
    });
  }

  // W8 — perfil da conta conectada.
  async setProfileStatus(status: string): Promise<void> {
    await this.req().setStatus(status);
  }
  async setProfileName(name: string): Promise<void> {
    await this.req().setDisplayName(name);
  }
  async setProfilePhoto(image: Buffer, mimetype: string): Promise<void> {
    const media = new MessageMedia(mimetype, image.toString('base64'));
    await this.req().setProfilePicture(media);
  }

  async sendPresence(to: string, state: PresenceState): Promise<void> {
    const c = this.req();
    // available/unavailable são presença GLOBAL (online/offline da conta) — paridade com o Baileys
    // (sendPresenceUpdate sem jid). Antes degradavam para clearState do chat, respondendo ok sem
    // fazer o que o contrato promete (G8: presença global existe no catálogo público).
    if (state === 'available') return void (await c.sendPresenceAvailable());
    if (state === 'unavailable')
      return void (await c.sendPresenceUnavailable());
    const chat = await this.withLidFallback(this.toChatId(to), (dest) =>
      c.getChatById(dest),
    );
    if (state === 'composing') await chat.sendStateTyping();
    else if (state === 'recording') await chat.sendStateRecording();
    // paused: não há "parou de digitar" explícito no wwebjs → limpa o estado do chat.
    else await chat.clearState();
  }

  // G8 — wwebjs marca o CHAT como visto (não há read por msgId); msgId é ignorado.
  async markRead(chatJid: string, _msgId: string): Promise<void> {
    const chat = await this.withLidFallback(this.toChatId(chatJid), (dest) =>
      this.req().getChatById(dest),
    );
    await chat.sendSeen();
  }

  // W5 — reage a uma mensagem (emoji vazio remove). O wwebjs resolve só pelo msgId serializado;
  // chatJid/fromMe são ignorados (necessários só para o Baileys montar a key).
  async sendReaction(
    _chatJid: string,
    msgId: string,
    _fromMe: boolean,
    emoji: string,
  ): Promise<void> {
    await this.withStoreReady(() => this.req().sendReaction(msgId, emoji));
  }

  // P-068 (E24) — encaminhar pelo caminho NATIVO do WhatsApp Web (Message.forward →
  // WAWebChatForwardMessage.forwardMessages, o mesmo do botão "Encaminhar": selo e contador
  // calculados pela Meta, mídia reaproveitada). A original tem de estar no aparelho desta sessão
  // (memória ou IndexedDB — getMessageById, Client.js:1811-1830); a lib não confere nada.
  async prepareForward(src: ForwardSource): Promise<PreparedForward> {
    const c = this.req();
    await this.assertPageResponsive(); // P-016: página travada → erro em ~10s, não silêncio
    if (!WWEBJS_MSG_ID.test(src.keyId)) {
      throw new ForwardSourceError(
        'FORWARD_SOURCE_UNAVAILABLE',
        'Esta mensagem não está no WhatsApp Web desta sessão (foi gravada por outra engine) — encaminhe pelo celular.',
      );
    }
    // Só a LEITURA vai no withStoreReady (retry de Store ainda sincronizando); o forward, nunca —
    // um "Cannot read…" depois de a mensagem já ter saído seria reenviado até 8×.
    const msg = await this.withStoreReady(() => c.getMessageById(src.keyId));
    if (!msg) {
      throw new ForwardSourceError(
        'FORWARD_SOURCE_UNAVAILABLE',
        'A original não está mais no WhatsApp Web desta sessão (histórico não sincronizado ou sessão pareada de novo) — encaminhe pelo celular.',
      );
    }
    const block = wwebjsForwardBlock(msg as unknown as WwebjsForwardLike);
    if (block) {
      throw new ForwardSourceError(
        'FORWARD_UNSUPPORTED',
        `Esta mensagem não pode ser encaminhada pelo gateway (${block}).`,
      );
    }
    const d = describeWwebjsMessage(msg as unknown as WwebjsMessageLike);
    const type = d.kind === 'content' ? d.type : 'other';
    // O eco precisa trazer o mesmo texto/legenda da original quando ela tem (ver
    // wwebjs.forward-echo.ts; o forward nativo usa includeCaption:true — Utils.js:126).
    const text = d.kind === 'content' ? d.text : null;
    return {
      forwardingScore:
        typeof msg.forwardingScore === 'number' ? msg.forwardingScore : null,
      send: (to, opts) => this.forwardTo(msg, type, text, src, to, opts),
    };
  }

  private async forwardTo(
    msg: Message,
    type: string,
    text: string | null,
    src: ForwardSource,
    to: string,
    opts: SendOptions,
  ): Promise<SendResult> {
    this.req();
    await this.assertPageResponsive();
    const jid = this.toChatId(to);
    const exp = this.forwardEchoes.expect(
      {
        chatIds: new Set([jid]),
        pnJid: jid,
        type,
        text,
        meta: {
          isCold: opts.cold ?? false,
          idempotencyKey: opts.idempotencyKey ?? null,
        },
        media: src.mediaType
          ? {
              mediaType: src.mediaType,
              mimetype: src.mimetype,
              fileName: src.fileName,
              fileSize: src.fileSize,
              mediaKey: src.mediaKey,
            }
          : null,
      },
      this.forwardEchoTtlMs,
    );
    // O op devolve o destino (nunca o `undefined` do forward): o withLidFallback trata
    // null/undefined como "nada foi enviado" e REFARIA o envio pelo PN (encaminhar 2× —
    // wwebjs.lid-outbound.ts invariantes 3-4). O @lid do reroteio entra na expectativa ANTES do op
    // (o eco pode chegar antes de o forward resolver, com `to` = @lid).
    const forwarded = this.withLidFallback(jid, async (dest) => {
      exp.echo.chatIds.add(dest);
      await msg.forward(dest);
      return dest;
    });
    let timer: NodeJS.Timeout | undefined;
    let outcome: 'ok' | 'timeout';
    try {
      outcome = await Promise.race([
        forwarded.then(() => 'ok' as const),
        new Promise<'timeout'>((r) => {
          timer = setTimeout(() => r('timeout'), this.forwardOpTimeoutMs);
        }),
      ]);
    } catch (e) {
      exp.cancel(); // o WhatsApp Web recusou antes de encaminhar: nada saiu
      throw e;
    } finally {
      clearTimeout(timer);
    }
    if (outcome === 'timeout') {
      // Sem teto o evaluate pendura até o protocolTimeout (240 s). O forward pode ainda sair: a
      // expectativa fica viva (o eco tardio sai `api`, com a chave do destino — um retry acha a
      // linha pelo idempotencyKey e não reenvia).
      forwarded.catch(() => undefined);
      throw new Error(
        `Encaminhar no WhatsApp Web não respondeu em ${Math.round(this.forwardOpTimeoutMs / 1000)} s — confira no celular antes de tentar de novo.`,
      );
    }
    const keyId = await exp.wait(this.forwardEchoWaitMs);
    if (!keyId) {
      exp.echo.expiresAt = Math.min(
        exp.echo.expiresAt,
        Date.now() + this.forwardEchoGraceMs,
      );
      this.deps.logger.warn(
        { to: jid, source: src.keyId },
        'wwebjs: encaminhado sem eco em tempo — resposta sem id (a expectativa vive mais um pouco)',
      );
      // Sem eco não se sabe o selo que saiu — nada de `isForwarded:false` enganoso.
      return { keyId: '', jid, confirmed: false };
    }
    return {
      keyId,
      jid,
      confirmed: true,
      isForwarded: exp.echo.isForwarded,
      forwardingScore: exp.echo.forwardingScore,
    };
  }

  private matchForwardEcho(
    msg: Message,
    d: Extract<ReturnType<typeof describeWwebjsMessage>, { kind: 'content' }>,
    keyId: string,
  ): ForwardEcho | null {
    const to = typeof msg.to === 'string' ? msg.to : '';
    if (!to || !this.forwardEchoes.size) return null;
    // O getChat do WhatsApp Web pode cair no chat @lid do destino: o eco vem com `to` @lid. O cache
    // LOCAL (sem rede) liga esse @lid ao telefone que a expectativa conhece.
    const tos = [to];
    const pn = to.endsWith('@lid') ? this.lidToPnCache.get(to) : undefined;
    if (pn) tos.push(pn);
    return this.forwardEchoes.match(tos, d.type, d.text, keyId, {
      isForwarded: d.isForwarded,
      forwardingScore: d.forwardingScore,
    });
  }

  // Eco de um encaminhar nosso: `source:'api'` com o cold e a chave POR DESTINO do pedido; a mídia
  // aponta para o objeto S3 da original (mesmos bytes — sem baixar de novo pelo renderer).
  private emitForwardEcho(
    msg: Message,
    d: Extract<ReturnType<typeof describeWwebjsMessage>, { kind: 'content' }>,
    keyId: string,
    echo: ForwardEcho,
  ): void {
    this.rememberPanel(keyId);
    const base = {
      keyId,
      chatJid: echo.pnJid,
      senderJid: this.client?.info?.wid?._serialized ?? null,
      fromMe: true,
      source: 'api' as MessageSource,
      isCold: echo.meta.isCold,
      idempotencyKey: echo.meta.idempotencyKey,
      timestamp:
        typeof msg.timestamp === 'number'
          ? msg.timestamp
          : Math.floor(Date.now() / 1000),
      isForwarded: d.isForwarded,
      forwardingScore: d.forwardingScore,
    };
    if (d.media && !echo.media?.mediaKey && msg.hasMedia) {
      // A original ficou sem binário (download falhou na chegada / acima do teto): baixa o da CÓPIA
      // pelo caminho normal — a mídia pode estar disponível agora.
      void this.handleIncomingMedia(msg, base, d.media.mediaType, d.text);
      return;
    }
    if (d.media) {
      this.deps.onEvent('message', {
        ...base,
        type: d.type,
        text: d.text,
        mediaType: d.media.mediaType,
        mimetype: echo.media?.mimetype ?? null,
        fileName: echo.media?.fileName ?? null,
        fileSize: echo.media?.fileSize ?? null,
        mediaKey: echo.media?.mediaKey ?? null,
      });
      return;
    }
    this.deps.onEvent('message', { ...base, type: d.type, text: d.text });
  }

  // W5 — normaliza menções para o formato do wwebjs (contact ids `<num>@c.us`). undefined = sem menção.
  private toMentionIds(mentions?: string[]): string[] | undefined {
    if (!mentions?.length) return undefined;
    return mentions.map((m) => this.toChatId(m));
  }

  // Handler do message_create: capta recebidas E enviadas de qualquer device. As enviadas pelo painel
  // já foram emitidas no sendText/sendMedia (sentByPanel) — aqui são ignoradas após uma janela curta
  // (o keyId só é conhecido quando o sendMessage resolve). Resta capturar as enviadas pelo CELULAR.
  // O "chat" é o outro lado (msg.to nas enviadas, msg.from nas recebidas), com merge @lid→telefone.
  private async onMessageCreate(msg: Message): Promise<void> {
    try {
      const keyId = msg.id?._serialized ?? '';
      // P-066 (E22): tipo/texto fiéis (função pura). Sistema, ligação, apagada e reação não são
      // mensagem no chat — saem ANTES da espera abaixo (um tipo de sistema `fromMe` não pode virar
      // "digitado no celular" e pausar a IA à toa).
      const d = describeWwebjsMessage(msg as unknown as WwebjsMessageLike);
      if (d.kind === 'ignore') return;
      if (msg.fromMe) {
        // Caminho rápido: sendMessage já resolveu → keyId já está em sentByPanel, sem esperar.
        if (this.sentByPanel.has(keyId)) return; // enviada pelo painel: já emitida
        // P-068 (E24): eco de um ENCAMINHAR nosso (Message.forward não devolve o id) — casa ANTES
        // da janela abaixo; senão viraria `phone` (handoff falso) sem o isCold/idempotencyKey.
        const echo = this.matchForwardEcho(msg, d, keyId);
        if (echo) return this.emitForwardEcho(msg, d, keyId, echo);
        // Janela p/ sendMessage lento (message_create pode chegar ANTES do sendMessage resolver).
        // Só quem cai aqui espera: digitadas no celular (raras) e ecos de envio ainda em trânsito.
        await new Promise((r) => setTimeout(r, 3000));
        if (this.sentByPanel.has(keyId)) return;
        const late = this.matchForwardEcho(msg, d, keyId);
        if (late) return this.emitForwardEcho(msg, d, keyId, late);
      }
      const raw = (msg.fromMe ? msg.to : msg.from) ?? '';
      if (!raw || raw === 'status@broadcast') return;
      const chatJid = await this.resolveNumberJid(raw);
      const base = {
        keyId,
        chatJid,
        // P-074 (E23): recebida em grupo → o autor (@lid só pelo cache, sem consulta — wwebjs-content).
        senderJid: msg.fromMe
          ? (this.client?.info?.wid?._serialized ?? null)
          : (wwebjsGroupSender(raw, msg.author, this.lidToPnCache) ?? chatJid),
        fromMe: !!msg.fromMe,
        // G2: as enviadas pelo painel já saíram filtradas (sentByPanel, acima). Um fromMe aqui
        // foi digitado no celular = phone; recebida do contato = sem origem nossa (null).
        source: (msg.fromMe ? 'phone' : null) as MessageSource | null,
        timestamp:
          typeof msg.timestamp === 'number'
            ? msg.timestamp
            : Math.floor(Date.now() / 1000),
        isForwarded: d.isForwarded,
        forwardingScore: d.forwardingScore,
      };
      // Mídia recebida: baixa o binário, sobe ao S3 e emite com a chave (antes virava type:'other'
      // sem download → GET /:msgId/media respondia 404 para toda mídia WWEBJS). O tipo vem do
      // `type` da mensagem; sem `directPath` (hasMedia false) não há o que baixar — só metadados.
      if (d.media) {
        if (msg.hasMedia) {
          await this.handleIncomingMedia(msg, base, d.media.mediaType, d.text);
        } else {
          this.deps.onEvent('message', {
            ...base,
            type: d.type,
            text: d.text,
            mediaType: d.media.mediaType,
            mimetype: null,
            fileName: null,
            fileSize: null,
          });
        }
        return;
      }
      // Tipo sem cartão de mídia (produto, modelo de empresa, desconhecido…) mas COM arquivo
      // (`directPath`): baixa como documento — o binário fica em GET /:msgId/media, como antes da
      // E22 —, mantendo o `type` fiel do describe.
      if (msg.hasMedia) {
        await this.handleIncomingMedia(
          msg,
          base,
          mapInboundMediaType(msg.type),
          d.text,
          d.type,
        );
        return;
      }
      this.deps.onEvent('message', { ...base, type: d.type, text: d.text });
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: onMessageCreate falhou');
    }
  }

  // Baixa a mídia recebida (msg.downloadMedia), sobe ao S3 e emite com mediaKey + metadados reais.
  // Espelha o handleIncomingMedia do Baileys (baileys.engine.ts:791-856): em falha de download/upload,
  // emite os metadados SEM binário para a conversa não "sumir".
  private async handleIncomingMedia(
    msg: Message,
    base: {
      keyId: string;
      chatJid: string;
      senderJid: string | null;
      fromMe: boolean;
      source: MessageSource | null;
      timestamp: number;
      isForwarded?: boolean;
      forwardingScore?: number | null;
      // E24: eco de encaminhar sem binário na original (cold/chave do destino vão junto).
      isCold?: boolean;
      idempotencyKey?: string | null;
    },
    // E22: tipo e legenda vêm do describeWwebjsMessage; o padrão (pelo msg.type/body) é o de antes.
    // `type` = o `type` do evento (igual ao mediaType, salvo tipo sem cartão de mídia com arquivo).
    mediaType: string = mapInboundMediaType(msg.type),
    caption: string | null = msg.body || null,
    type: string = mediaType,
  ): Promise<void> {
    // Grupo: opt-in explícito. Preserva a mensagem e seus metadados no webhook/feed, sem mediaKey.
    if (!this.autoDownloadGroupMedia && base.chatJid.endsWith('@g.us')) {
      const meta = (
        msg as unknown as {
          _data?: { size?: number; mimetype?: string; filename?: string };
        }
      )._data;
      this.deps.onEvent('message', {
        ...base,
        type,
        text: caption,
        mediaType,
        mimetype: meta?.mimetype ?? null,
        fileName: meta?.filename ?? null,
        fileSize: meta?.size ?? null,
      });
      return;
    }
    // P-017 — checa o tamanho DECLARADO antes de baixar (o download roda no renderer; ver
    // WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES). Sem size declarado, segue o fluxo normal.
    const declaredSize =
      (msg as unknown as { _data?: { size?: number } })._data?.size ?? null;
    if (
      declaredSize != null &&
      declaredSize > WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES
    ) {
      this.deps.logger.warn(
        {
          declaredSize,
          cap: WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES,
          chatJid: base.chatJid,
          mediaType,
        },
        'wwebjs: mídia acima do teto de download — seguirá SEM mediaKey (P-017)',
      );
      this.deps.onEvent('message', {
        ...base,
        type,
        text: caption,
        mediaType,
        mimetype: null,
        fileName: null,
        fileSize: declaredSize,
      });
      return;
    }
    const abort = new AbortController();
    try {
      const work = this.mediaQueue.run(async () => {
        // A 1.34.8 (contém o commit 1780711) oferece downloadMediaStream; fallback só para
        // instalação divergente.
        const canStream = typeof msg.downloadMediaStream === 'function';
        const streamed = canStream
          ? await msg.downloadMediaStream({
              chunkSize: WWEBJS_MEDIA_CHUNK_BYTES,
            })
          : undefined;
        if (canStream && !streamed)
          throw new Error('downloadMediaStream sem dados');
        let buffer: Buffer;
        let mimetype: string;
        let fileName: string | null;
        let fileSize: number | null;
        if (streamed) {
          buffer = await collectMediaStream(
            streamed.stream,
            WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES,
          );
          mimetype = streamed.mimetype || 'application/octet-stream';
          fileName = streamed.filename ?? null;
          fileSize = streamed.filesize ?? buffer.length;
        } else {
          const media = (await msg.downloadMedia()) as MessageMedia | undefined;
          if (!media?.data) throw new Error('downloadMedia sem dados');
          buffer = Buffer.from(media.data, 'base64');
          if (buffer.length > WWEBJS_MEDIA_DOWNLOAD_MAX_BYTES) {
            throw new Error('Mídia excedeu teto de download');
          }
          mimetype = media.mimetype || 'application/octet-stream';
          fileName = media.filename ?? null;
          fileSize = media.filesize ?? buffer.length;
        }
        // Deadline do HTTP pode ter expirado enquanto a chamada CDP ainda baixava.
        // Não criar objeto S3 sem um evento que entregue a respectiva mediaKey.
        if (abort.signal.aborted)
          throw new Error('Mídia expirada após download');
        const ext = extOf(mimetype, fileName);
        const safeId = (base.keyId || String(base.timestamp)).replace(
          /[^a-zA-Z0-9_-]/g,
          '',
        );
        const key = `media/${this.deps.sessionId}/${safeId}.${ext}`;
        await this.deps.storeMedia?.(key, buffer, mimetype);
        return { mimetype, fileName, fileSize, key };
      }, abort.signal);
      const media = await mediaDeadline(work, WWEBJS_MEDIA_TIMEOUT_MS);
      this.deps.onEvent('message', {
        ...base,
        type,
        text: caption,
        mediaType,
        mimetype: media.mimetype,
        fileName: media.fileName,
        fileSize: media.fileSize,
        mediaKey: media.key,
      });
    } catch (e) {
      if (e instanceof MediaDeadlineError) abort.abort();
      const reason = (e as Error)?.message ?? '';
      this.deps.logger.error(
        { err: e, reason },
        'wwebjs: falha ao baixar/armazenar mídia recebida — seguirá SEM mediaKey',
      );
      // P-017 — o download pode MATAR o renderer ("Target crashed", 14/08): sem heal imediato a
      // página fica morta até o próximo probe. O heal tem single-flight + cooldown, é seguro.
      if (isPageCrashError(reason)) {
        void this.healWedgedPage();
      }
      this.deps.onEvent('message', {
        ...base,
        type,
        text: caption,
        mediaType,
        mimetype: null,
        fileName: null,
        fileSize: null,
      });
    }
  }

  // G3 — traduz o ack numérico do wwebjs (MessageAck) para o ACK público.
  // ACK_SERVER=1, ACK_DEVICE=2, ACK_READ=3, ACK_PLAYED=4 (ACK_ERROR=-1/ACK_PENDING=0 → ignora).
  private mapAck(ack: number): AckStatus | null {
    switch (ack) {
      case 1:
        return 'sent';
      case 2:
        return 'delivered';
      case 3:
      case 4:
        return 'read';
      default:
        return null;
    }
  }

  private onMessageAck(msg: Message, ack: number): void {
    try {
      const status = this.mapAck(ack);
      if (!status) return;
      const keyId = msg.id?._serialized ?? '';
      if (!keyId) return;
      const chatJid = (msg.fromMe ? msg.to : msg.from) ?? '';
      if (!chatJid || chatJid === 'status@broadcast') return;
      this.deps.onEvent('message.ack', {
        keyId,
        chatJid, // wwebjs usa <num>@c.us; o casamento no banco é por keyId, não por chatJid
        fromMe: !!msg.fromMe,
        status,
        timestamp: Math.floor(Date.now() / 1000),
      });
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: onMessageAck falhou');
    }
  }

  // W6 — reação recebida. `msgId` (MessageId) é a mensagem-alvo; `reaction` é o emoji ('' = removida);
  // `id.fromMe` diz se a reação é NOSSA. O chat vem do `msgId.remote` (com merge @lid→telefone).
  // E22: mapeamento puro e defensivo (mapWwebjsReaction) — com a chave-alvo em `$1` (builds
  // ≥ 2.3000.104x) ou `remote` como Wid, o handler antigo descartava a reação em silêncio ou lançava.
  private async onReaction(r: Reaction): Promise<void> {
    try {
      const payload = mapWwebjsReaction(
        r as unknown as Parameters<typeof mapWwebjsReaction>[0],
      );
      if (!payload) return;
      payload.chatJid = await this.resolveNumberJid(payload.chatJid);
      this.deps.onEvent('message.reaction', payload);
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: onReaction falhou');
    }
  }

  // Marca uma mensagem como enviada pelo painel (com teto para não vazar memória).
  private rememberPanel(keyId: string): void {
    if (this.sentByPanel.size >= 1000) {
      const oldest = this.sentByPanel.values().next().value;
      if (oldest) this.sentByPanel.delete(oldest);
    }
    this.sentByPanel.add(keyId);
  }

  // Merge automático @lid → telefone (como o WAHA): resolve via Store interno do WhatsApp Web e, ao
  // descobrir o número, funde a conversa (retroativo) e registra o par no diretório. Mantém o @lid
  // puro se o Store não souber o número (contato anônimo). Ver docs/FSD.md (Motores de WhatsApp).
  private async resolveNumberJid(rawId: string): Promise<string> {
    if (!rawId.endsWith('@lid')) return rawId;
    const cached = this.lidToPnCache.get(rawId);
    if (cached) return cached;
    const pn = await this.resolveLidToPhone(rawId);
    const num = pn?.replace(/\D/g, '');
    if (!num) return rawId;
    const phoneJid = `${num}@c.us`;
    this.cacheLidPn(rawId, phoneJid);
    await this.mergeLidMessages(rawId, phoneJid);
    this.deps.contacts?.record({
      waId: rawId,
      lid: rawId,
      jid: `${num}@s.whatsapp.net`,
      phone: num,
      source: 'wwebjs-lid',
    });
    return phoneJid;
  }

  // Teto do cache LID→telefone (FIFO): sem isto crescia sem limite pela vida do processo.
  private cacheLidPn(lid: string, phoneJid: string): void {
    if (this.lidToPnCache.size >= 5000) {
      const oldest = this.lidToPnCache.keys().next().value;
      if (oldest !== undefined) this.lidToPnCache.delete(oldest);
    }
    this.lidToPnCache.set(lid, phoneJid);
  }

  // Consulta o Store interno do WhatsApp Web (window.Store.LidUtils.getPhoneNumber) via Puppeteer —
  // o MESMO mecanismo de WAHA/WPPConnect. Fonte confiável de LID↔telefone no motor browser (o
  // getContact().number do whatsapp-web.js devolve o próprio LID).
  private async resolveLidToPhone(lid: string): Promise<string | null> {
    const page = (
      this.client as unknown as {
        pupPage?: {
          evaluate: (
            fn: (l: string) => unknown,
            arg: string,
          ) => Promise<unknown>;
        } | null;
      } | null
    )?.pupPage;
    if (!page) return null;
    try {
      // window.WWebJS.enforceLidAndPnRetrieval força o WhatsApp Web a buscar o par LID↔telefone;
      // depois WWebJS.getContact devolve o contato com id já no formato <telefone>@c.us. (O
      // window.Store NÃO é exposto no whatsapp-web.js 1.34 — esta é a via suportada para o merge.)
      const idStr = (await page.evaluate(async (lidId: string) => {
        const J = (globalThis as { WWebJS?: Record<string, any> }).WWebJS;
        if (!J || typeof J.getContact !== 'function') return null;
        try {
          if (typeof J.enforceLidAndPnRetrieval === 'function') {
            try {
              await J.enforceLidAndPnRetrieval([lidId]);
            } catch {
              /* segue mesmo sem enforce */
            }
          }
          const c = await J.getContact(lidId);
          const id = c?.id?._serialized ?? c?.id;
          return typeof id === 'string' ? id : null;
        } catch {
          return null;
        }
      }, lid)) as string | null;
      if (!idStr || !idStr.endsWith('@c.us')) return null;
      const num = idStr.replace(/[^0-9]/g, '');
      const lidNum = lid.replace(/[^0-9]/g, '');
      return num && num !== lidNum ? num : null;
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: resolveLidToPhone falhou');
      return null;
    }
  }

  // Conserto "No LID for user" no ENVIO (31/08/26): alvo migrado a @lid rejeita o jid clássico
  // quando o chip remetente também migrou (throw do próprio WhatsApp Web em
  // findOrCreateLatestChat; upstream sem fix — issue #3834). Fallback REATIVO: a operação roda
  // com o PN como sempre e, SÓ nesse erro, resolve o LID no Store LOCAL (zero rede — política
  // do dono: nenhuma consulta de existência no envio) e retenta uma vez via @lid. Sem LID
  // local o erro original sobe — alvo frio migrado é insolúvel sem rede; o Contact→Save que a
  // campanha já faz antes do 1º envio é o que tende a popular o Store. A máquina de decisão é
  // pura e mora em wwebjs.lid-outbound.ts (invariantes pinados por spec).
  private async withLidFallback<T>(
    pnJid: string,
    op: (jid: string) => Promise<T>,
  ): Promise<T> {
    return runLidFallback(pnJid, op, {
      getMapped: (pn) => this.pnToLidOutbound.get(pn),
      forget: (pn) => void this.pnToLidOutbound.delete(pn),
      resolve: (pn) => this.resolvePhoneToLid(pn),
      remember: (pn, lid) => this.rememberOutboundLid(pn, lid),
      onRetryError: (pn, lid, original) =>
        this.deps.logger.warn(
          {
            pnJid: pn,
            lid,
            original:
              original instanceof Error ? original.message : String(original),
          },
          'wwebjs: retry via LID falhou — subiu o erro do retry',
        ),
    });
  }

  // Resolve <num>@c.us → <lid>@lid SÓ no Store local da página (pageResolvePnToLid é
  // autocontida e nunca vai à rede). Página fora do ar ou Store sem o par → null.
  private async resolvePhoneToLid(phoneJid: string): Promise<string | null> {
    const page = (
      this.client as unknown as {
        pupPage?: {
          evaluate: (
            fn: (p: string) => string | null,
            arg: string,
          ) => Promise<unknown>;
        } | null;
      } | null
    )?.pupPage;
    if (!page) return null;
    try {
      const lid = (await page.evaluate(pageResolvePnToLid, phoneJid)) as
        string | null;
      return typeof lid === 'string' && lid.endsWith('@lid') ? lid : null;
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: resolvePhoneToLid falhou');
      return null;
    }
  }

  // Memoriza o reroteio provado (mesmo teto FIFO do cache inbound) e registra o par no
  // diretório + cache LID→PN — paridade com resolveNumberJid, para a resposta do contato já
  // chegar fundida na conversa do telefone.
  private rememberOutboundLid(pnJid: string, lid: string): void {
    this.deps.logger.info(
      { pnJid, lid },
      'wwebjs: destino migrado a LID — envio reroteado PN→LID (local, sem rede)',
    );
    if (this.pnToLidOutbound.size >= 5000) {
      const oldest = this.pnToLidOutbound.keys().next().value;
      if (oldest !== undefined) this.pnToLidOutbound.delete(oldest);
    }
    this.pnToLidOutbound.set(pnJid, lid);
    this.cacheLidPn(lid, pnJid);
    const num = pnJid.replace(/\D/g, '');
    this.deps.contacts?.record({
      waId: lid,
      lid,
      jid: `${num}@s.whatsapp.net`,
      phone: num,
      source: 'wwebjs-lid-out',
    });
  }

  // Merge retroativo: reescreve para o telefone as mensagens já gravadas com este @lid (funde a
  // conversa que estava dividida). Idempotente.
  private async mergeLidMessages(lid: string, phoneJid: string): Promise<void> {
    try {
      const r = await this.deps.prisma.waMessage.updateMany({
        where: { sessionId: this.deps.sessionId, chatJid: lid },
        data: { chatJid: phoneJid },
      });
      // E22: as reações da conversa acompanham (paridade com o Baileys).
      const rx = await this.deps.prisma.messageReaction.updateMany({
        where: { sessionId: this.deps.sessionId, chatJid: lid },
        data: { chatJid: phoneJid },
      });
      if (r.count > 0 || rx.count > 0) {
        this.deps.logger.info(
          { lid, phoneJid, count: r.count, reactions: rx.count },
          'wwebjs: merge LID->telefone (retroativo)',
        );
      }
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: mergeLidMessages falhou');
    }
  }

  // No 'ready': tenta resolver/fundir todos os @lid já gravados nesta sessão (conversas antigas
  // divididas). As novas são fundidas na entrada via resolveNumberJid.
  private async mergeExistingLids(): Promise<void> {
    if (this.stopped || !this.client) return; // sessão parou entre o 'ready' e o agendamento
    try {
      const rows = await this.deps.prisma.waMessage.findMany({
        where: {
          sessionId: this.deps.sessionId,
          chatJid: { endsWith: '@lid' },
        },
        distinct: ['chatJid'],
        select: { chatJid: true },
      });
      for (const r of rows) {
        await this.resolveNumberJid(r.chatJid);
      }
      if (rows.length) {
        this.deps.logger.info(
          { lids: rows.length },
          'wwebjs: merge de LIDs existentes processado',
        );
      }
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: mergeExistingLids falhou');
    }
  }

  // Sincroniza a AGENDA do WhatsApp Web para o diretório: getContacts() traz o nome SALVO (name) e o
  // público (pushname) de cada contato — é o que faltava para o diretório mostrar nomes (antes só vinham
  // telefones de mensagens recebidas, sem nome). Roda no 'ready' (fire-and-forget).
  private async syncAddressBook(): Promise<void> {
    if (this.stopped || !this.client) return; // sessão parou entre o 'ready' e o agendamento
    try {
      const contacts = await this.withStoreReady(() =>
        this.req().getContacts(),
      );
      const recs: ContactRecord[] = [];
      for (const c of contacts as Contact[]) {
        if (c.isGroup || c.isMe) continue;
        const id = c.id?._serialized;
        if (!id) continue;
        const isPhone = c.id.server === 'c.us' || id.endsWith('@c.us');
        const phone = isPhone ? c.id.user.replace(/\D/g, '') : null;
        const name = (c.name || '').trim() || null;
        const pushName = (c.pushname || '').trim() || null;
        // Só guarda quem tem algo útil (nome, pushname ou telefone). Ignora ruído.
        if (!name && !pushName && !phone) continue;
        recs.push({
          waId: id,
          jid: phone ? `${phone}@s.whatsapp.net` : null,
          lid: id.endsWith('@lid') ? id : null,
          phone,
          name,
          pushName,
          source: 'wwebjs-contacts',
        });
      }
      if (recs.length) {
        this.deps.contacts?.recordMany(recs);
        this.deps.logger.info(
          { count: recs.length },
          'wwebjs: agenda sincronizada para o diretório',
        );
      }
    } catch (e) {
      this.deps.logger.error({ err: e }, 'wwebjs: syncAddressBook falhou');
    }
  }

  private toChatId(to: string): string {
    if (to.includes('@')) return to;
    return `${to.replace(/\D/g, '')}@c.us`;
  }

  private req(): Client {
    if (!this.client) throw new Error('Sessão não conectada');
    return this.client;
  }

  // Executa uma operação que depende do Store interno do WhatsApp Web, tolerando o RACE do wwebjs
  // 1.34.7: logo após o `ready` o Store (window.WWebJS) pode ainda não estar injetado, e getChats/
  // getChatById estouram "Cannot read properties of undefined (reading 'getChats')". Em vez de falhar,
  // aguarda e tenta de novo (o Store fica pronto em segundos). Ver issue wwebjs #3505.
  //
  // P-014 (página do Store travada após reconexões de QR): quando a página PENDURA — o evaluate
  // nunca resolve nem rejeita — o retry acima não atua e o chamador ficava preso os 240s do
  // protocolTimeout (CDP). Dois tetos curtos resolvem a UX sem mascarar sincronização legítima:
  // 1) PROBE: um `getState()` (evaluate trivial, Client.js:1975) com teto próprio detecta página
  //    morta em segundos, ANTES de disparar a operação pesada;
  // 2) TETO por tentativa: a operação corre num raceStoreOp — estourou, erro ACIONÁVEL na hora
  //    (sem retry: a chamada CDP subjacente segue órfã no Chromium; repetir só empilharia outra).
  private async withStoreReady<T>(
    fn: () => Promise<T>,
    attempts = 8,
    delayMs = 1500,
    opTimeoutMs = STORE_OP_TIMEOUT_MS,
    probeTimeoutMs = STORE_PROBE_TIMEOUT_MS,
  ): Promise<T> {
    await this.assertPageResponsive(probeTimeoutMs);
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        return await raceStoreOp(
          fn(),
          opTimeoutMs,
          `Operação no WhatsApp Web não respondeu${this.syncHint()} — a página pode ainda estar sincronizando. Tente novamente em instantes; se persistir, reinicie a sessão`,
        );
      } catch (e) {
        const msg = (e as Error)?.message ?? '';
        // Renderer morto no meio da operação: mesma recuperação do probe (reload em background),
        // erro segue para o chamador na hora — sem heal aqui a página ficava morta até a próxima
        // mídia recebida acionar o heal do handleIncomingMedia.
        if (isPageCrashError(msg)) {
          void this.healWedgedPage();
          throw e;
        }
        const storeNotReady =
          /undefined|getChats|getContact|Evaluation failed|Cannot read/i.test(
            msg,
          );
        if (!storeNotReady) throw e;
        lastErr = e;
        this.deps.logger.warn(
          { attempt: i + 1, attempts },
          'wwebjs: Store ainda sincronizando, aguardando…',
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    throw new Error(
      `WhatsApp Web ainda sincronizando (Store indisponível após ${attempts} tentativas) — tente em alguns segundos. Causa: ${(lastErr as Error)?.message ?? 'desconhecida'}`,
    );
  }

  // P-016 — probe de responsividade da página, compartilhado entre withStoreReady e o caminho de
  // ENVIO. Sem ele no envio, uma página travada fazia o sendMessage pendurar no CDP e o painel
  // abortar em SILÊNCIO ("não envia e não dá erro", 14/08). Estado em si não importa (o .catch
  // cobre client ainda sem pupPage); só a RESPONSIVIDADE interessa. Página presa não volta sozinha
  // (evidência P-014) → dispara o auto-heal em background e devolve erro acionável na hora.
  private async assertPageResponsive(
    probeTimeoutMs = STORE_PROBE_TIMEOUT_MS,
  ): Promise<void> {
    if (!this.client) return;
    try {
      await raceStoreOp(
        // Página TRAVADA pendura (o teto pega); página CRASHADA rejeita RÁPIDO — sem este filtro
        // o catch(() => null) mascarava o crash, o probe "passava" e o heal só disparava na
        // próxima mídia recebida (visto 14/08 ~15:15). Crash = página morta = mesmo tratamento.
        this.client.getState().then(
          () => null,
          (err: Error) => {
            if (isPageCrashError(err?.message)) throw err;
            return null; // demais erros: comportamento antigo (segue para a operação real)
          },
        ),
        probeTimeoutMs,
        `Página do WhatsApp Web não responde${this.syncHint()} — provável sincronização travada após reconexão (P-014). Recuperação automática disparada; tente novamente em ~1 min`,
      );
    } catch (e) {
      void this.healWedgedPage();
      throw e;
    }
  }

  // Contexto de sincronização para as mensagens de erro do P-014: "em 37%" = sincronizando de
  // verdade (aguarde); nada = a página nunca emitiu loading_screen nesta subida (travou antes).
  private syncHint(): string {
    return this.lastLoadingPct != null
      ? ` (sincronização vista em ${this.lastLoadingPct}%)`
      : '';
  }

  // Auto-heal do P-014: a página com event loop preso NÃO volta sozinha — um reload (F5 via CDP,
  // que age pelo processo do browser mesmo com o renderer ocupado) refaz a página, e a re-injeção
  // pós-navegação (fix do commit 1780711, incluído na 1.34.8 — main-frame filter no
  // framenavigated) recoloca o Store.
  // SEM QR: o pareamento persiste no perfil. Single-flight + cooldown para não flapar; disparado
  // pelo probe do withStoreReady quando a página não responde.
  private lastHealAt = 0;
  private healing = false;
  private static readonly HEAL_COOLDOWN_MS = 120_000;

  private async healWedgedPage(): Promise<void> {
    const page = this.client?.pupPage;
    if (!page || this.healing || this.stopped) return;
    const now = Date.now();
    if (now - this.lastHealAt < WWebJSEngine.HEAL_COOLDOWN_MS) return;
    if (this.pageHeals >= MAX_PAGE_HEALS) {
      this.stopped = true;
      void this.serialize(async () => {
        await this.destroyWithTimeout();
        this.client = null;
        await this.closeAnonProxy();
        this.setStatus('FAILED', {
          error: `Página do WhatsApp Web não respondeu após ${MAX_PAGE_HEALS} recargas automáticas — reinicie a sessão manualmente`,
        });
      });
      return;
    }
    this.healing = true;
    this.lastHealAt = now;
    this.pageHeals += 1;
    this.deps.logger.warn(
      {
        sessionId: this.deps.sessionId,
        heal: this.pageHeals,
        max: MAX_PAGE_HEALS,
      },
      'wwebjs: página sem resposta — auto-heal via reload da página (sem QR)',
    );
    try {
      await page.reload({ waitUntil: 'load', timeout: 60_000 });
      this.lastLoadingPct = null; // sincronização recomeça — o hint volta a valer do zero
      this.deps.logger.info(
        { sessionId: this.deps.sessionId },
        'wwebjs: reload do auto-heal concluído — Store re-injetando',
      );
    } catch (e) {
      this.deps.logger.error(
        { err: (e as Error)?.message, sessionId: this.deps.sessionId },
        'wwebjs: auto-heal falhou — se persistir, reinicie a sessão',
      );
    } finally {
      this.healing = false;
    }
  }

  // ---- W7: inbox/histórico (backfill do banco a partir do store do WhatsApp Web) ----
  // Lista os chats do store (inclui conversas anteriores à conexão do gateway). Devolve o id CRU do
  // store (@c.us/@g.us/@lid) para o fetchChatHistory reusar — a resolução @lid→telefone acontece por
  // mensagem lá (com cache), evitando um evaluate por chat aqui. getChats já vem por recência.
  async listChats(limit: number): Promise<ChatSummary[]> {
    const chats = await this.withStoreReady(() => this.req().getChats());
    return chats
      .filter((c) => {
        const raw = c.id?._serialized ?? '';
        return !!raw && raw !== 'status@broadcast';
      })
      .slice(0, Math.max(0, limit))
      .map((c) => ({
        chatJid: c.id._serialized,
        name: (c.name || '').trim() || null,
        isGroup: !!c.isGroup,
        unreadCount: typeof c.unreadCount === 'number' ? c.unreadCount : 0,
        timestamp: typeof c.timestamp === 'number' ? c.timestamp : 0,
        lastText: c.lastMessage?.body || null,
      }));
  }

  // Puxa o histórico (últimas `limit`) de um chat e normaliza. fetchMessages carrega do store,
  // buscando páginas anteriores até `limit`. Sem download de mídia (só metadados) — backfill leve.
  async fetchChatHistory(
    chatJid: string,
    limit: number,
  ): Promise<HistoryMessage[]> {
    const chat = await this.withStoreReady(() =>
      this.req().getChatById(this.toChatId(chatJid)),
    );
    const msgs = await chat.fetchMessages({ limit: Math.max(1, limit) });
    const out: HistoryMessage[] = [];
    for (const msg of msgs) {
      const h = await this.toHistoryMessage(msg);
      if (h) out.push(h);
    }
    return out;
  }

  // Normaliza uma Message do store para HistoryMessage. O chatJid é o outro lado (msg.to nas
  // enviadas, msg.from nas recebidas), com merge @lid→telefone (cacheado → ~1 resolução por chat).
  private async toHistoryMessage(msg: Message): Promise<HistoryMessage | null> {
    const keyId = msg.id?._serialized ?? '';
    if (!keyId) return null;
    const raw = (msg.fromMe ? msg.to : msg.from) ?? '';
    if (!raw || raw === 'status@broadcast') return null;
    // E22: mesma descrição do ao vivo — sistema/ligação/apagada ficam fora do backfill.
    const d = describeWwebjsMessage(msg as unknown as WwebjsMessageLike);
    if (d.kind === 'ignore') return null;
    const chatJid = await this.resolveNumberJid(raw);
    return {
      keyId,
      chatJid,
      // P-074 (E23): mesmo remetente do ao vivo — antes ia o author CRU (@lid e aparelho inclusos).
      senderJid: msg.fromMe
        ? (this.client?.info?.wid?._serialized ?? null)
        : (wwebjsGroupSender(raw, msg.author, this.lidToPnCache) ?? chatJid),
      fromMe: !!msg.fromMe,
      type: d.type,
      text: d.text,
      timestamp:
        typeof msg.timestamp === 'number'
          ? msg.timestamp
          : Math.floor(Date.now() / 1000),
      mediaType:
        d.media?.mediaType ??
        (msg.hasMedia ? mapInboundMediaType(msg.type) : null),
      mimetype: null,
      fileName: null,
      fileSize: null,
      isForwarded: d.isForwarded,
      forwardingScore: d.forwardingScore,
    };
  }

  // W7 — gestão de chat. mute sem data = silenciar por tempo indeterminado (lib); unread=false
  // marca como lido via sendSeen (o markChatUnread só marca NÃO-lido). withStoreReady cobre o RACE
  // logo após o ready. Idempotente (arquivar já arquivado é no-op no WhatsApp Web).
  async setChatFlag(
    chatJid: string,
    flag: ChatFlag,
    enabled: boolean,
  ): Promise<void> {
    const id = this.toChatId(chatJid);
    const c = this.req();
    await this.withStoreReady(async () => {
      switch (flag) {
        case 'archive':
          await (enabled ? c.archiveChat(id) : c.unarchiveChat(id));
          return;
        case 'pin':
          await (enabled ? c.pinChat(id) : c.unpinChat(id));
          return;
        case 'mute':
          await (enabled ? c.muteChat(id) : c.unmuteChat(id));
          return;
        case 'unread':
          await (enabled ? c.markChatUnread(id) : c.sendSeen(id));
          return;
      }
    });
  }

  // ---- Grupos: extração de leads (nome + número via Store oficial do WhatsApp Web) ----
  // Lista os grupos da conta (só metadados; os participantes são resolvidos sob demanda no
  // groupInfo, porque resolver nome/número de cada membro custa uma consulta ao Store).
  async listGroups(): Promise<GroupInfo[]> {
    const chats = await this.withStoreReady(() => this.req().getChats());
    return chats
      .filter((c) => c.isGroup)
      .map((c) => {
        const g = c as unknown as GroupChat;
        return {
          id: g.id._serialized,
          subject: g.name ?? '',
          owner: g.owner?._serialized ?? null,
          desc: g.description || null,
          size: g.participants?.length ?? 0,
          ...groupFlags(g),
          participants: [],
        };
      });
  }

  // Resolve o GroupChat (com o Store pronto) e valida que o id é mesmo de um grupo.
  private async getGroupChat(jid: string): Promise<GroupChat> {
    const chat = await this.withStoreReady(() =>
      this.req().getChatById(this.toGroupId(jid)),
    );
    if (!chat.isGroup) throw new Error('O id informado não é um grupo');
    return chat as unknown as GroupChat;
  }

  // Detalha um grupo com os participantes já resolvidos (telefone + nome salvo na agenda).
  async groupInfo(jid: string): Promise<GroupInfo> {
    const g = await this.getGroupChat(jid);
    const participants = await this.resolveParticipantsBatch(
      g.participants ?? [],
    );
    return {
      id: g.id._serialized,
      subject: g.name ?? '',
      owner: g.owner?._serialized ?? null,
      desc: g.description || null,
      size: g.participants?.length ?? participants.length,
      ...groupFlags(g),
      participants,
    };
  }

  // Tamanho do chunk da resolução LID→telefone em lote (1 round-trip CDP por chunk).
  private static readonly LID_BATCH = 50;

  // Resolve número + nome de TODOS os participantes — a extração de leads é a razão de existir
  // desta engine. P-014 (14/08): o `getContacts()` em lote que enriquecia nomes aqui é EXATAMENTE
  // a chamada que TRAVA o event loop da página nesta build (funciona só imediatamente após login
  // fresco — evidência: agenda 1696 ok às 00:43 UTC; qualquer chamada tardia pendura para sempre,
  // inclusive em perfil virgem). E o fallback getContactById um-a-um eram N round-trips CDP numa
  // página já doente. AMBOS REMOVIDOS: o telefone (o dado que importa) nunca veio deles — vem do
  // `p.id` (c.us), do cache LID→PN e do lote oficial `getContactLidAndPhone` (1 evaluate por 50,
  // inofensivo). Os NOMES agora vêm do diretório persistente (`deps.contacts.resolveNames`, banco
  // — populado pelo syncAddressBook pós-login, quando o getContacts é seguro). Zero CDP extra.
  private async resolveParticipantsBatch(
    list: GroupParticipant[],
  ): Promise<GroupParticipantInfo[]> {
    if (!list.length) return [];
    type Row = {
      id: string;
      role: GroupParticipantRole;
      lid: string | null;
      phone: string | null;
    };
    const rows: Row[] = [];
    for (const p of list) {
      const id = p.id._serialized;
      const role: GroupParticipantRole = p.isSuperAdmin
        ? 'superadmin'
        : p.isAdmin
          ? 'admin'
          : 'member';
      const lid = p.id.server === 'lid' || id.endsWith('@lid') ? id : null;
      let phone = p.id.server === 'c.us' ? p.id.user : null;
      if (!phone && lid) {
        const cached = this.lidToPnCache.get(lid);
        if (cached) phone = cached.replace(/\D/g, '');
      }
      rows.push({ id, role, lid, phone });
    }
    await this.resolvePendingLids(rows.filter((r) => !r.phone && r.lid));
    // Nomes do BANCO (agenda sincronizada pelo syncAddressBook) — sem tocar o Store.
    const nameKeys = rows.flatMap((r) =>
      [r.id, r.lid, r.phone].filter((k): k is string => !!k),
    );
    const names =
      (await this.deps.contacts?.resolveNames(nameKeys).catch((err) => {
        this.deps.logger.warn(
          { err },
          'wwebjs: resolveNames falhou — participantes saem sem nome',
        );
        return null;
      })) ?? new Map<string, never>();
    return rows.map((r) => {
      const known =
        names.get(r.id) ??
        (r.lid ? names.get(r.lid) : undefined) ??
        (r.phone ? names.get(r.phone) : undefined);
      const savedName = known?.name ?? null;
      const pushName = known?.pushName ?? null;
      if (r.phone || savedName || pushName) {
        this.deps.contacts?.record({
          waId: r.id,
          jid: r.phone ? `${r.phone}@s.whatsapp.net` : null,
          lid: r.lid,
          phone: r.phone,
          name: savedName,
          pushName,
          source: 'wwebjs-group',
        });
      }
      return {
        id: r.id,
        role: r.role,
        phone: r.phone,
        name: savedName ?? pushName,
      };
    });
  }

  // Resolve @lid pendentes em chunks pela via OFICIAL em lote (getContactLidAndPhone força o par
  // LID↔PN no Store para o array inteiro num único evaluate; a ordem do retorno espelha a entrada).
  // Se o lote falhar, cai no resolveLidToPhone artesanal um a um (o mecanismo pré-existente).
  // Muta `rows` no lugar e alimenta o cache LID→telefone.
  private async resolvePendingLids(
    rows: { lid: string | null; phone: string | null }[],
  ): Promise<void> {
    for (let i = 0; i < rows.length; i += WWebJSEngine.LID_BATCH) {
      const chunk = rows.slice(i, i + WWebJSEngine.LID_BATCH);
      const lids = chunk.map((r) => r.lid ?? '');
      // Runtime pode devolver lid/pn undefined (d.ts otimista) — daí o tipo frouxo + guards.
      let resolved: ({ lid?: string; pn?: string } | undefined)[] | null = null;
      try {
        resolved = await this.req().getContactLidAndPhone(lids);
      } catch (e) {
        this.deps.logger.warn(
          { err: (e as Error)?.message, count: lids.length },
          'wwebjs: lote LID→telefone falhou — resolvendo um a um',
        );
      }
      for (let j = 0; j < chunk.length; j++) {
        const row = chunk[j]!;
        const lid = row.lid ?? '';
        let num: string | null = null;
        const pn = resolved?.[j]?.pn;
        if (pn?.endsWith('@c.us')) num = pn.replace(/\D/g, '');
        if (!num && !resolved) num = await this.resolveLidToPhone(lid);
        const lidNum = lid.replace(/\D/g, '');
        if (num && num !== lidNum) {
          row.phone = num;
          this.cacheLidPn(lid, `${num}@c.us`);
        }
      }
    }
  }

  private toGroupId(jid: string): string {
    return jid.includes('@') ? jid : `${jid}@g.us`;
  }
  // Cria um grupo e devolve o GroupInfo já detalhado (participantes resolvidos).
  async createGroup(
    subject: string,
    participants: string[],
  ): Promise<GroupInfo> {
    const ids = participants.map((p) => this.toChatId(p));
    const res = await this.withStoreReady(() =>
      this.req().createGroup(subject, ids),
    );
    // A lib devolve string quando falha (ex.: nenhum participante válido).
    if (typeof res === 'string') {
      throw new Error(`Falha ao criar grupo: ${res}`);
    }
    return this.groupInfo(res.gid._serialized);
  }

  async updateParticipants(
    jid: string,
    action: GroupParticipantAction,
    participants: string[],
  ): Promise<void> {
    const g = await this.getGroupChat(jid);
    const ids = participants.map((p) => this.toChatId(p));
    if (action === 'add') await g.addParticipants(ids);
    else if (action === 'remove') await g.removeParticipants(ids);
    else if (action === 'promote') await g.promoteParticipants(ids);
    else await g.demoteParticipants(ids);
  }

  async leaveGroup(jid: string): Promise<void> {
    await (await this.getGroupChat(jid)).leave();
  }

  async setGroupSubject(jid: string, subject: string): Promise<void> {
    await (await this.getGroupChat(jid)).setSubject(subject);
  }

  async setGroupDescription(jid: string, description: string): Promise<void> {
    await (await this.getGroupChat(jid)).setDescription(description);
  }

  async groupInviteCode(jid: string): Promise<string> {
    return (await this.getGroupChat(jid)).getInviteCode();
  }

  async groupRevokeInvite(jid: string): Promise<string> {
    const g = await this.getGroupChat(jid);
    // revokeInvite() da lib devolve void — buscamos o código NOVO para casar o contrato (string).
    await g.revokeInvite();
    return g.getInviteCode();
  }

  // W8 — fila de entrada do grupo (membership requests). `t` é o unix seconds do pedido.
  async groupMembershipRequests(jid: string): Promise<MembershipRequest[]> {
    const g = await this.getGroupChat(jid);
    const reqs = await g.getGroupMembershipRequests();
    return reqs.map((r) => {
      const id =
        (r.id as { _serialized?: string })?._serialized ?? String(r.id ?? '');
      const num = id.endsWith('@c.us') ? id.replace(/\D/g, '') : null;
      return {
        id,
        phone: num || null,
        requestedAt: typeof r.t === 'number' ? r.t : null,
      };
    });
  }

  // W8 — aprova/rejeita pedidos (todos, se participants vazio). `sleep` = anti-flood da lib entre
  // um requester e o próximo (default [250,500] ms) — obrigatório para não disparar flag na moderação
  // em massa. `requesterIds: null` = a lib age sobre TODA a fila.
  async groupMembershipAction(
    jid: string,
    action: MembershipAction,
    participants?: string[],
  ): Promise<void> {
    const g = await this.getGroupChat(jid);
    const requesterIds = participants?.length
      ? participants.map((p) => this.toChatId(p))
      : null;
    const opts = { requesterIds, sleep: [250, 500] as [number, number] };
    if (action === 'approve') await g.approveGroupMembershipRequests(opts);
    else await g.rejectGroupMembershipRequests(opts);
  }

  // W8 — announce (só admin envia) / restrict (só admin edita a info) do grupo.
  async setGroupSetting(
    jid: string,
    setting: GroupSettingKey,
    enabled: boolean,
  ): Promise<void> {
    const g = await this.getGroupChat(jid);
    if (setting === 'announce') await g.setMessagesAdminsOnly(enabled);
    else await g.setInfoAdminsOnly(enabled);
  }

  // W8 — foto do grupo.
  async setGroupPhoto(
    jid: string,
    image: Buffer,
    mimetype: string,
  ): Promise<void> {
    const g = await this.getGroupChat(jid);
    await g.setPicture(new MessageMedia(mimetype, image.toString('base64')));
  }

  // Verifica se cada número tem WhatsApp e devolve o JID canônico (getNumberId corrige o 9º dígito BR).
  // Sequencial de propósito: getNumberId consulta o Store (Puppeteer) — paralelizar trava o Chromium.
  async checkNumbers(numbers: string[]): Promise<ContactCheck[]> {
    const c = this.req();
    const out: ContactCheck[] = [];
    for (const n of numbers) {
      const digits = n.replace(/[^0-9]/g, '');
      const id = await this.withStoreReady(() => c.getNumberId(digits));
      out.push({ number: n, exists: !!id, jid: id?._serialized ?? null });
    }
    return out;
  }

  async profilePicture(jid: string): Promise<string | null> {
    try {
      const url = await this.withStoreReady(() =>
        this.req().getProfilePicUrl(this.toChatId(jid)),
      );
      return url || null;
    } catch {
      return null; // sem foto ou perfil privado
    }
  }

  async setBlock(jid: string, action: 'block' | 'unblock'): Promise<void> {
    const contact = await this.withStoreReady(() =>
      this.req().getContactById(this.toChatId(jid)),
    );
    if (action === 'block') await contact.block();
    else await contact.unblock();
  }
  // wwebjs suporta a agenda nativamente (WAWebSaveContactAction). phoneNumber = só dígitos (país+DDD).
  async saveContact(jid: string, input: SaveContactInput): Promise<void> {
    const phone = jid.replace(/[^0-9]/g, '');
    await this.withStoreReady(() =>
      this.req().saveOrEditAddressbookContact(
        phone,
        input.firstName,
        input.lastName ?? '',
        input.syncToPhone ?? false,
      ),
    );
  }
  async removeContact(jid: string): Promise<void> {
    const phone = jid.replace(/[^0-9]/g, '');
    await this.withStoreReady(() => this.req().deleteAddressbookContact(phone));
  }
  // ---- Canais (newsletter) — beta ----
  async createChannel(
    name: string,
    description?: string,
  ): Promise<ChannelInfo> {
    const res = await this.withStoreReady(() =>
      this.req().createChannel(name, description ? { description } : {}),
    );
    if (typeof res === 'string') {
      throw new Error(`Falha ao criar canal: ${res}`);
    }
    return {
      id: res.nid._serialized,
      name: res.title,
      description: description ?? null,
      subscribers: null, // recém-criado
    };
  }

  async channelInfo(jid: string): Promise<ChannelInfo> {
    const chat = await this.withStoreReady(() => this.req().getChatById(jid));
    const ch = chat as unknown as Channel;
    if (!ch.isChannel) throw new Error('O id informado não é um canal');
    return {
      id: ch.id._serialized,
      name: ch.name || '',
      description: ch.description || null,
      // A lib só expõe getSubscribers() (dos SEUS contatos), não a contagem total — deixamos null.
      subscribers: null,
    };
  }

  async followChannel(jid: string): Promise<void> {
    await this.withStoreReady(() => this.req().subscribeToChannel(jid));
  }

  async unfollowChannel(jid: string): Promise<void> {
    await this.withStoreReady(() => this.req().unsubscribeFromChannel(jid));
  }
}
