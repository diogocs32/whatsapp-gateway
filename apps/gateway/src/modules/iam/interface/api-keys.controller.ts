import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { ApiKeyService } from '../application/api-key.service';
import {
  API_KEY_PRESET_NAMES,
  API_KEY_SCOPES,
  isApiKeyScope,
  scopesForCreate,
} from '../domain/api-key-scope';
import { JwtAuthGuard } from './auth.guard';
import { MinRole } from './roles.decorator';
import { RolesGuard } from './roles.guard';

// P-121 (D-055): `preset` OU `scopes` (aditivos — só `{name}` continua criando a chave Completa de
// sempre). `scopes` vazio é recusado: "nenhuma permissão" virar acesso total seria armadilha; quem
// quer acesso total omite os dois ou manda `preset: "completo"`.
export const createApiKeySchema = z
  .object({
    name: z.string().min(1).max(60),
    preset: z
      .enum(API_KEY_PRESET_NAMES, {
        message: `preset inválido: use ${API_KEY_PRESET_NAMES.join(' | ')}`,
      })
      .optional(),
    scopes: z
      .array(z.string().max(60), {
        message: 'scopes deve ser uma lista de escopos',
      })
      .min(
        1,
        'scopes vazio: informe ao menos um escopo, ou omita para criar a chave Completa',
      )
      .max(50)
      .optional(),
  })
  .superRefine((d, ctx) => {
    if (d.preset !== undefined && d.scopes !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scopes'],
        message: 'Informe preset OU scopes, não os dois',
      });
    }
    const unknown = (d.scopes ?? []).filter((s) => !isApiKeyScope(s));
    if (unknown.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scopes'],
        message: `Escopo desconhecido: ${unknown.join(', ')} (válidos: ${API_KEY_SCOPES.join(', ')})`,
      });
    }
  });

// CRUD de API keys — só pelo painel (JWT). A chave em texto é retornada UMA ÚNICA VEZ na criação.
@UseGuards(JwtAuthGuard, RolesGuard)
@MinRole('ADMIN')
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly apiKeys: ApiKeyService) {}

  @Post()
  async create(@Body() body: unknown) {
    const parsed = createApiKeySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'nome inválido',
      );
    }
    const { name, preset, scopes } = parsed.data;
    // Desconhecido já virou 400 acima; o filtro só estreita o tipo. → { id, name, prefix, key, scopes }
    return this.apiKeys.create(
      name,
      scopesForCreate({ preset, scopes: scopes?.filter(isApiKeyScope) }),
    );
  }

  @Get()
  async list() {
    const rows = await this.apiKeys.list();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      prefix: r.prefix,
      scopes: r.scopes, // P-121 (aditivo): vazio = Completa
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      revokedAt: r.revokedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  @Delete(':id')
  async revoke(@Param('id') id: string) {
    await this.apiKeys.revoke(id);
    return { ok: true };
  }
}
