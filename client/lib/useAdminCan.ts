'use client';
import { useCallback } from 'react';
import { useAuth } from './auth-context';
import { hasAdminPermission } from './adminConfig';
import type { AdminAction, AdminSection } from './api';

/** `can('users', 'delete')` — true for the Super Admin or a staff admin granted that action. */
export function useAdminCan() {
  const { user } = useAuth();
  return useCallback(
    (section: AdminSection, action: AdminAction = 'read') => hasAdminPermission(user, section, action),
    [user],
  );
}
