import { ForbiddenError } from '@/db/repositories/errors';

export type UserRole = 'admin' | 'chef' | 'operational';

export type Permission =
  | 'operational:read'
  | 'sheets:write'
  | 'events:create'
  | 'events:update'
  | 'events:delete'
  | 'events:swap_dish'
  | 'clients:write'
  | 'packages:write'
  | 'dishes:write'
  | 'products:write'
  | 'preparations:write'
  | 'backup:export'
  | 'backup:import'
  | 'settings:write'
  | 'state:overwrite'
  | 'state:reset'
  | 'users:manage'
  | 'invitations:manage';

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  admin: new Set<Permission>([
    'operational:read',
    'sheets:write',
    'events:create',
    'events:update',
    'events:delete',
    'events:swap_dish',
    'clients:write',
    'packages:write',
    'dishes:write',
    'products:write',
    'preparations:write',
    'backup:export',
    'backup:import',
    'settings:write',
    'state:overwrite',
    'state:reset',
    'users:manage',
    'invitations:manage',
  ]),
  chef: new Set<Permission>([
    'operational:read',
    'sheets:write',
    'events:create',
    'events:update',
    'events:delete',
    'events:swap_dish',
    'clients:write',
    'packages:write',
    'dishes:write',
    'products:write',
    'preparations:write',
    'backup:export',
  ]),
  operational: new Set<Permission>(['operational:read', 'sheets:write']),
};

export function hasRolePermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function assertRolePermission(role: UserRole, permission: Permission): void {
  if (!hasRolePermission(role, permission)) {
    throw new ForbiddenError(
      `Perfil "${role}" não possui permissão para executar esta operação (${permission}).`
    );
  }
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  chef: 'Chef',
  operational: 'Operacional',
};
