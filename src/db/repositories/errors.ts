export type RepositoryErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'TOO_MANY_REQUESTS'
  | 'CONCURRENCY_CONFLICT'
  | 'NOT_FOUND'
  | 'DUPLICATE_ERROR'
  | 'VALIDATION_ERROR'
  | 'INTEGRITY_ERROR'
  | 'DB_NOT_CONFIGURED'
  | 'INTERNAL_ERROR';

export class RepositoryError extends Error {
  public readonly code: RepositoryErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: RepositoryErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ConcurrencyConflictError extends RepositoryError {
  constructor(
    entity: string,
    id: string,
    expectedVersion?: number,
    actualVersion?: number
  ) {
    super(
      'CONCURRENCY_CONFLICT',
      `Conflito de edição simultânea em ${entity} (${id}). Os dados foram alterados por outro usuário; recarregue antes de salvar novamente.`,
      409,
      { entity, id, expectedVersion, actualVersion }
    );
  }
}

export class EntityNotFoundError extends RepositoryError {
  constructor(entity: string, id: string) {
    super('NOT_FOUND', `${entity} (${id}) não encontrado(a) neste tenant.`, 404, {
      entity,
      id,
    });
  }
}

export class DuplicateEntityError extends RepositoryError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('DUPLICATE_ERROR', message, 409, details);
  }
}

export class ServerValidationError extends RepositoryError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

export class IntegrityConstraintError extends RepositoryError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('INTEGRITY_ERROR', message, 409, details);
  }
}

export class DatabaseNotConfiguredError extends RepositoryError {
  constructor() {
    super(
      'DB_NOT_CONFIGURED',
      'PostgreSQL ainda não configurado neste ambiente (DATABASE_URL ausente).',
      503
    );
  }
}

export class UnauthenticatedError extends RepositoryError {
  constructor(message = 'Sessão expirada ou não autenticada. Faça login para continuar.') {
    super('UNAUTHENTICATED', message, 401);
  }
}

export class ForbiddenError extends RepositoryError {
  constructor(message = 'Você não possui permissão para executar esta operação.') {
    super('FORBIDDEN', message, 403);
  }
}

export class TooManyRequestsError extends RepositoryError {
  constructor(retryAfterSeconds: number) {
    super(
      'TOO_MANY_REQUESTS',
      `Muitas tentativas de acesso. Aguarde ${retryAfterSeconds}s antes de tentar novamente.`,
      429,
      { retryAfterSeconds }
    );
  }
}

/**
 * Converte erros de domínio ou códigos PostgreSQL em resposta HTTP segura,
 * sem vazar connection strings, credenciais ou stack traces internos.
 */
export function toSafeHttpError(err: unknown): {
  status: number;
  body: { error: string; code: RepositoryErrorCode; details?: Record<string, unknown> };
} {
  if (err instanceof RepositoryError) {
    return {
      status: err.statusCode,
      body: {
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
    };
  }

  const pgErr =
    (err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } })
      ?.cause ?? (err as { code?: string; constraint?: string });
  if (pgErr && typeof pgErr.code === 'string') {
    if (pgErr.code === '23505') {
      return {
        status: 409,
        body: {
          error: 'Registro duplicado: já existe um item com os mesmos identificadores únicos.',
          code: 'DUPLICATE_ERROR',
          details: pgErr.constraint ? { constraint: pgErr.constraint } : undefined,
        },
      };
    }
    if (pgErr.code === '23503' || pgErr.code === '23514' || pgErr.code === '23502') {
      return {
        status: 409,
        body: {
          error: 'Violação de integridade referencial ou restrição de dados no banco.',
          code: 'INTEGRITY_ERROR',
          details: pgErr.constraint ? { constraint: pgErr.constraint } : undefined,
        },
      };
    }
  }

  return {
    status: 500,
    body: {
      error: 'Erro interno ao processar persistência no servidor.',
      code: 'INTERNAL_ERROR',
    },
  };
}
