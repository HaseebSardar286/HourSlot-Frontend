export type OwnerPlan = {
  planCode: string;
  planName: string;
  status: string;
  price: number;
  currency: string;
  billingInterval: string;
  entitlements: Record<string, unknown>;
  usage: {
    branches: number;
    staff: number;
    businesses: number;
    serviceAreas?: number;
    bookingsThisMonth?: number;
  };
  unlocksAt: Record<string, string>;
  /** End of the paid period (ISO), null on Starter. */
  periodEnd?: string | null;
  graceDays?: number;
};

export function hasFeature(plan: OwnerPlan | null, code: string): boolean {
  if (!plan) {
    return false;
  }
  return Boolean(plan.entitlements?.[code]);
}

export function atLimit(
  plan: OwnerPlan | null,
  usageKey: 'branches' | 'staff' | 'businesses' | 'serviceAreas' | 'bookingsThisMonth',
  limitCode: string
): boolean {
  // Unknown plan (fetch failed): don't lock the UI; the API still enforces the real limit.
  if (!plan || plan.entitlements?.[limitCode] == null) {
    return false;
  }
  const max = Number(plan.entitlements[limitCode]);
  if (isUnlimited(max)) {
    return false;
  }
  return (plan.usage?.[usageKey] ?? 0) >= max;
}

export function upgradeHint(plan: OwnerPlan | null, code: string, feature: string): string {
  const current = plan?.planName || 'Starter';
  const target = plan?.unlocksAt?.[code] || 'a paid plan';
  return `Your ${current} plan does not include ${feature}. Upgrade to ${target} to unlock it.`;
}

export function limitHint(plan: OwnerPlan | null, limitCode: string, unit: string): string {
  // Plan not loaded (network/DB hiccup): say nothing rather than claim a 0 limit.
  if (!plan || plan.entitlements?.[limitCode] == null) {
    return `Manage your ${unit} here.`;
  }
  const current = plan.planName || 'Starter';
  const max = Number(plan?.entitlements?.[limitCode] ?? 0);
  if (isUnlimited(max)) {
    return `Your ${current} plan has no limit on ${unit}.`;
  }
  const target = plan?.unlocksAt?.[limitCode] || 'a higher plan';
  // "branches" -> "branch", "staff members" -> "staff member" when the limit is 1.
  const label = max === 1 ? unit.replace(/(es|s)$/, (m) => (unit.endsWith('ches') ? '' : m === 'es' ? 'e' : '')) : unit;
  return `Your ${current} plan allows ${max} ${label}. Upgrade to ${target} to add more.`;
}

/** -1 means unlimited (set by the admin in Plans & limits). */
export function isUnlimited(max: number): boolean {
  return max < 0;
}

/** Limits shown as usage bars: plan limit code -> usage key. */
export const USAGE_OF: Record<string, keyof OwnerPlan['usage']> = {
  max_bookings_monthly: 'bookingsThisMonth',
  max_staff: 'staff',
  max_branches: 'branches',
  max_service_areas: 'serviceAreas',
};

/**
 * Whether an owner menu is open on the current plan, per the super admin's menu rules.
 * Unknown plan or no rule = open (the server still enforces its own checks).
 */
export function menuAccess(
  plan: OwnerPlan | null,
  rule: { featureCode: string | null; whenLocked: 'LOCK' | 'HIDE' } | undefined,
): { locked: boolean; hidden: boolean; feature: string | null; unlocksAt: string | null } {
  const feature = rule?.featureCode || null;
  if (!plan || !feature) return { locked: false, hidden: false, feature, unlocksAt: null };
  const locked = !hasFeature(plan, feature);
  return { locked, hidden: locked && rule?.whenLocked === 'HIDE', feature, unlocksAt: plan.unlocksAt?.[feature] || null };
}
