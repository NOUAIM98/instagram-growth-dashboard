import { LogoutButton } from "@/components/logout-button";
import { Badge } from "@/components/ui/badge";
import {
  type AccountGrowth,
  formatDelta,
  formatNumber,
  formatPct,
  growthBadges,
  sortAccounts,
  trend,
} from "@/lib/growth";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { redirect } from "next/navigation";
import { Suspense } from "react";

const TREND_CLASS = {
  positive: "text-green-700",
  negative: "text-red-600",
  neutral: "text-muted-foreground",
} as const;

// cacheComponents is on: request-time data (cookies/session) must be read inside <Suspense>.
export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Chargement…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  // User-scoped client (anon key + session cookie): RLS decides what is visible.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims) redirect("/login");

  const { data, error } = await supabase.from("account_growth").select("*");
  if (error) console.error("account_growth query failed:", error.message);
  const rows = error ? null : sortAccounts((data ?? []) as AccountGrowth[]);

  return (
    <div className="min-h-svh">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="font-semibold">Instagram Growth Dashboard</span>
          <div className="flex items-center gap-3 text-sm">
            <span className="truncate text-muted-foreground">{claims.email}</span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Mes comptes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Variation calculée entre la dernière stat et la stat la plus récente entre J-7 et J-10.
          Aucune donnée interpolée.
        </p>

        <div className="mt-6">
          {rows === null ? (
            <Notice role="alert" title="Impossible de charger les comptes.">
              Réessayez dans quelques instants.
            </Notice>
          ) : rows.length === 0 ? (
            <Notice title="Aucun compte pour le moment.">
              Les comptes Instagram associés à votre profil apparaîtront ici.
            </Notice>
          ) : (
            <GrowthTable rows={rows} />
          )}
        </div>
      </main>
    </div>
  );
}

function GrowthTable({ rows }: { rows: AccountGrowth[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Compte</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Followers actuels</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Variation 7 j</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Variation %</th>
            <th scope="col" className="px-4 py-3 font-medium">
              Statut
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.account_id} data-testid="account-row">
              <td className="px-4 py-3 font-medium">@{r.username}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatNumber(r.latest_followers)}</td>
              <td className={cn("px-4 py-3 text-right tabular-nums", TREND_CLASS[trend(r.delta)])}>
                {formatDelta(r.delta)}
              </td>
              <td className={cn("px-4 py-3 text-right tabular-nums", TREND_CLASS[trend(r.pct)])}>
                {formatPct(r.pct)}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {growthBadges(r).map((b) => (
                    <Badge
                      key={b.label}
                      variant="outline"
                      title={b.title}
                      className="cursor-help whitespace-nowrap font-normal tabular-nums"
                    >
                      {b.label}
                    </Badge>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Notice({
  title,
  children,
  role,
}: {
  title: string;
  children: React.ReactNode;
  role?: "alert";
}) {
  return (
    <div role={role} className="rounded-lg border border-dashed px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
