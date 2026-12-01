import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { ContactsController } from '../../contacts/interface/contacts.controller';
import { MessagesController } from '../../messaging/interface/messages.controller';
import { InboxController } from '../../messaging/interface/inbox.controller';
import { SessionsController } from '../../sessions/interface/sessions.controller';
import { WebhooksController } from '../../webhooks/interface/webhooks.controller';
import { API_KEY_DENIED, API_KEY_PRESETS } from '../domain/api-key-scope';
import { ApiKeysController } from './api-keys.controller';
import { MinRole, RequiresScope } from './roles.decorator';
import { RolesGuard } from './roles.guard';

// RolesGuard REAL + Reflector REAL lendo a metadata dos controllers REAIS (decorators de verdade):
// nada de Nest app, banco ou engine. `req` imita o que o ApiKeyAuthGuard/JwtAuthGuard põem.
type Req = {
  method: string;
  apiKey?: { id: string; name: string; scopes: readonly string[] };
  user?: { sub: string; username: string; role: string };
};

function ctx(cls: object, handler: unknown, req: Req): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

const guard = new RolesGuard(new Reflector());
const key = (scopes: readonly string[]) => ({ id: 'k1', name: 'k', scopes });
const legacy = key([]);
const ia = key(API_KEY_PRESETS['atendimento-ia']);
const leitura = key(API_KEY_PRESETS['somente-leitura']);

function run(cls: object, handler: unknown, req: Req): unknown {
  try {
    return guard.canActivate(ctx(cls, handler, req));
  } catch (e) {
    return e;
  }
}

function expectForbidden(result: unknown, message: string): void {
  expect(result).toBeInstanceOf(ForbiddenException);
  expect((result as ForbiddenException).message).toBe(message);
}

const S = SessionsController.prototype;
const M = MessagesController.prototype;

describe('P-121 — RolesGuard com chave de API', () => {
  it('chave legada (scopes vazio) continua ADMIN: passa em leitura, escrita e rota ADMIN', () => {
    expect(
      run(SessionsController, S.list, { method: 'GET', apiKey: legacy }),
    ).toBe(true);
    expect(
      run(SessionsController, S.stop, { method: 'POST', apiKey: legacy }),
    ).toBe(true);
    expect(
      run(SessionsController, S.remove, { method: 'DELETE', apiKey: legacy }),
    ).toBe(true);
    expect(
      run(WebhooksController, WebhooksController.prototype.create, {
        method: 'POST',
        apiKey: legacy,
      }),
    ).toBe(true);
    expect(
      run(MessagesController, M.sendLocation, {
        method: 'POST',
        apiKey: legacy,
      }),
    ).toBe(true);
  });

  it('restrita passa na rota com escopo que ela tem (leitura e escrita)', () => {
    expect(run(SessionsController, S.list, { method: 'GET', apiKey: ia })).toBe(
      true,
    );
    expect(
      run(SessionsController, S.health, { method: 'GET', apiKey: ia }),
    ).toBe(true);
    expect(
      run(SessionsController, S.presence, { method: 'POST', apiKey: ia }),
    ).toBe(true);
    expect(
      run(MessagesController, M.sendText, { method: 'POST', apiKey: ia }),
    ).toBe(true);
    expect(
      run(MessagesController, M.markRead, { method: 'POST', apiKey: ia }),
    ).toBe(true);
    expect(
      run(InboxController, InboxController.prototype.messages, {
        method: 'GET',
        apiKey: leitura,
      }),
    ).toBe(true);
  });

  it('restrita: rota sem escopo declarado → 403 (deny by default)', () => {
    expectForbidden(
      run(SessionsController, S.stop, { method: 'POST', apiKey: ia }),
      API_KEY_DENIED.noScope,
    );
    expectForbidden(
      run(SessionsController, S.qr, { method: 'GET', apiKey: ia }),
      API_KEY_DENIED.noScope,
    );
    expectForbidden(
      run(MessagesController, M.sendLocation, { method: 'POST', apiKey: ia }),
      API_KEY_DENIED.noScope,
    );
    expectForbidden(
      run(InboxController, InboxController.prototype.triage, {
        method: 'POST',
        apiKey: leitura,
      }),
      API_KEY_DENIED.noScope,
    );
  });

  it('restrita: rota ADMIN → 403 (DELETE sessão, criar sessão, POST webhooks, api-keys)', () => {
    const all = key([
      'sessoes:ler',
      'saude:ler',
      'mensagens:ler',
      'mensagens:enviar',
      'mensagens:marcar-lida',
      'presenca',
      'contatos:ler',
      'contatos:verificar',
      'inbox:ler',
    ]);
    const admin = API_KEY_DENIED.admin('ADMIN');
    expectForbidden(
      run(SessionsController, S.remove, { method: 'DELETE', apiKey: all }),
      admin,
    );
    expectForbidden(
      run(SessionsController, S.create, { method: 'POST', apiKey: all }),
      admin,
    );
    expectForbidden(
      run(SessionsController, S.update, { method: 'PATCH', apiKey: all }),
      admin,
    );
    expectForbidden(
      run(WebhooksController, WebhooksController.prototype.create, {
        method: 'POST',
        apiKey: all,
      }),
      admin,
    );
    expectForbidden(
      run(WebhooksController, WebhooksController.prototype.list, {
        method: 'GET',
        apiKey: all,
      }),
      admin,
    );
    expectForbidden(
      run(ApiKeysController, ApiKeysController.prototype.create, {
        method: 'POST',
        apiKey: all,
      }),
      admin,
    );
  });

  it('restrita: escopo faltando → 403 dizendo o escopo exigido', () => {
    expectForbidden(
      run(MessagesController, M.sendText, { method: 'POST', apiKey: leitura }),
      'Chave sem permissão para esta ação: requer escopo mensagens:enviar',
    );
    expectForbidden(
      run(InboxController, InboxController.prototype.conversations, {
        method: 'GET',
        apiKey: ia,
      }),
      'Chave sem permissão para esta ação: requer escopo inbox:ler',
    );
  });

  it('foto de perfil (consulta ao vivo) exige contatos:verificar: leitura não, atendimento-ia sim', () => {
    const C = ContactsController.prototype;
    expectForbidden(
      run(ContactsController, C.profilePicture, {
        method: 'GET',
        apiKey: leitura,
      }),
      'Chave sem permissão para esta ação: requer escopo contatos:verificar',
    );
    expect(
      run(ContactsController, C.profilePicture, { method: 'GET', apiKey: ia }),
    ).toBe(true);
    expect(
      run(ContactsController, C.listDirectory, {
        method: 'GET',
        apiKey: leitura,
      }),
    ).toBe(true);
  });

  it('@RequiresScope na CLASSE não libera nada (o guard lê só o handler)', () => {
    @Controller('x')
    @(RequiresScope('sessoes:ler') as unknown as ClassDecorator)
    class ClassScoped {
      @Get()
      read() {}
    }
    expectForbidden(
      run(ClassScoped, ClassScoped.prototype.read, {
        method: 'GET',
        apiKey: ia,
      }),
      API_KEY_DENIED.noScope,
    );
  });

  it('@MinRole(ADMIN) + @RequiresScope no mesmo método: a chave restrita continua negada', () => {
    class Misconfigured {
      @Post()
      @MinRole('ADMIN')
      @RequiresScope('mensagens:enviar')
      write() {}
    }
    expectForbidden(
      run(Misconfigured, Misconfigured.prototype.write, {
        method: 'POST',
        apiKey: ia,
      }),
      API_KEY_DENIED.admin('ADMIN'),
    );
    expect(
      run(Misconfigured, Misconfigured.prototype.write, {
        method: 'POST',
        apiKey: legacy,
      }),
    ).toBe(true);
  });
});

describe('P-121 — RolesGuard com JWT do painel (inalterado)', () => {
  const user = (role: string) => ({ sub: 'u', username: 'u', role });

  it('papel pelo verbo/@MinRole, sem olhar escopo', () => {
    expect(
      run(SessionsController, S.stop, {
        method: 'POST',
        user: user('OPERATOR'),
      }),
    ).toBe(true);
    expect(
      run(SessionsController, S.list, { method: 'GET', user: user('VIEWER') }),
    ).toBe(true);
    expect(
      run(SessionsController, S.remove, {
        method: 'DELETE',
        user: user('ADMIN'),
      }),
    ).toBe(true);
    const viewerWrite = run(MessagesController, M.sendText, {
      method: 'POST',
      user: user('VIEWER'),
    });
    expect(viewerWrite).toBeInstanceOf(ForbiddenException);
    expect((viewerWrite as Error).message).toBe(
      'Acesso negado: requer papel OPERATOR ou superior',
    );
    const operatorAdmin = run(SessionsController, S.remove, {
      method: 'DELETE',
      user: user('OPERATOR'),
    });
    expect((operatorAdmin as Error).message).toBe(
      'Acesso negado: requer papel ADMIN ou superior',
    );
  });

  it('sem credencial → 401', () => {
    expect(run(SessionsController, S.list, { method: 'GET' })).toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
