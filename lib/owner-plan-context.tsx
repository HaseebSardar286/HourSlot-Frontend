'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { OwnerPlan } from '@/lib/plan';
import UpgradePrompt from '@/components/UpgradePrompt';

/** Super admin rule for one owner menu: the feature it needs (null = open) and what to do without it. */
export type MenuRule = { featureCode: string | null; whenLocked: 'LOCK' | 'HIDE' };

type OwnerPlanContextValue = {
  plan: OwnerPlan | null;
  /** Menu rules by page path (e.g. /business/front-desk), from Admin → Plans & limits → Menus. */
  menus: Record<string, MenuRule>;
  loaded: boolean;
  refresh: () => Promise<void>;
};

const OwnerPlanContext = createContext<OwnerPlanContextValue>({
  plan: null,
  menus: {},
  loaded: false,
  refresh: async () => undefined,
});

export function OwnerPlanProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [plan, setPlan] = useState<OwnerPlan | null>(null);
  const [menus, setMenus] = useState<Record<string, MenuRule>>({});
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    // Session not restored yet: stay "not loaded" so pages don't render a 0-seat limit.
    if (authLoading) return;
    if (user?.role !== 'BUSINESS_OWNER') {
      setPlan(null);
      setLoaded(true);
      return;
    }
    const endpoint = user?.listingMode === 'INDIVIDUAL' ? '/api/provider/plan' : '/api/business/plan';
    try {
      const [data, rules] = await Promise.all([
        apiFetch<OwnerPlan>(endpoint),
        apiFetch<({ key: string } & MenuRule)[]>('/api/workspace/plan-menus').catch(() => []),
      ]);
      setPlan(data);
      setMenus(Object.fromEntries(rules.map((r) => [r.key, { featureCode: r.featureCode, whenLocked: r.whenLocked }])));
    } catch {
      setPlan(null);
    } finally {
      setLoaded(true);
    }
  }, [authLoading, user?.role, user?.listingMode]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data when the page opens
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ plan, menus, loaded, refresh }), [plan, menus, loaded, refresh]);

  return (
    <OwnerPlanContext.Provider value={value}>
      {children}
      {/* Owners only: staff and customers never see an upgrade prompt. */}
      {user?.role === 'BUSINESS_OWNER' && <UpgradePrompt />}
    </OwnerPlanContext.Provider>
  );
}

export function useOwnerPlan() {
  return useContext(OwnerPlanContext);
}
