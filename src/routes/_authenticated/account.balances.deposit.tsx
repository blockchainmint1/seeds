import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { copyOrThrow } from "@/lib/clipboard";
import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ScanQr } from "@/components/site/ScanQr";
import { AlertTriangle, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Note, TabTitle } from "@/components/account/ui";
import { CoinNetworkPicker } from "@/components/account/CoinNetworkPicker";
import { fmtCoin, usePocketBalances, usePocketLink } from "@/components/account/use-pocket";
import { depositStates, findAsset, findNetwork, withdrawRoute } from "@/lib/account/deposit-options";
import { getWithdrawals } from "@/lib/withdraw/withdraw.functions";
import { usePathStates } from "@/lib/paths/use-path-states";

type Search = { coin?: string; network?: string };

export const Route = createFileRoute("/_authenticated/account/balances/deposit")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({
    coin: typeof s.coin === "string" && /^[A-Za-z]{2,6}$/.test(s.coin) ? s.coin.toUpperCase() : undefined,
    network: typeof s.network === "string" && /^[a-z-]{2,12}$/.test(s.network) ? s.network : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Deposit crypto — Seeds" },
      { name: "description", content: "Deposit TSD, TXC, BTC, ETH, USDC, USDT, LTC, ISK, BNB, ZCU, PLS, HEX and more into your own HME trading pocket, with QR code and network warnings." },
      { property: "og:title", content: "Deposit crypto — Seeds" },
      { property: "og:description", content: "Pick a coin and network, then send to your own HME trading-pocket address." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Deposit,
});

function Deposit() {
  usePathStates(); // drawn again when a launch-path switch changes on an open page
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const link = usePocketLink();
  const l = link.data;
  const { rows } = usePocketBalances(l?.addresses, l?.id);
  const asset = findAsset(search.coin);
  const net = findNetwork(asset, search.network);
  const linked = new Set(Object.keys(l?.addresses ?? {}));
  // Check each Seeds-sent network independently, including before selection.
  const readWithdrawals = useServerFn(getWithdrawals);
  const sendNetworks = asset?.networks.filter((n) => withdrawRoute(n) === "seeds") ?? [];
  const checks = useQueries({ queries: sendNetworks.map((n) => {
    const key = `${asset?.symbol}:${n.id}`;
    return { queryKey: ["withdrawals", key], queryFn: () => readWithdrawals({ data: { key } }), enabled: Boolean(l), refetchInterval: 20_000 };
  }) });
  const blockers = Object.fromEntries(sendNetworks.flatMap((n, i) => {
    const data = checks[i]?.data;
    return data ? [[n.id, data.blocker]] : [];
  }));
  const states = depositStates(asset, Boolean(l), l?.addresses ?? {}, blockers);
  const state = net ? states[net.id] : null;
  const row = net ? rows.find((r) => r.asset.symbol === asset?.symbol && r.net.id === net.id) : undefined;
  const balance = row?.balance ?? null;
  const arriving = row?.arriving ?? 0;
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-5">
      <TabTitle title="Deposit" desc="Coins go straight to your own trading pocket. Seeds never holds them." />
      {!link.isPending && !l ? (
        <Note tone="warn">Link your trading pocket first — <Link to="/account/security" className="text-primary underline">go to Security</Link>.</Note>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <Card>
          <CoinNetworkPicker
            asset={asset}
            net={net}
            linked={linked}
            onAsset={(coin) => { setCopied(false); navigate({ search: { coin, network: undefined }, replace: true }); }}
            onNetwork={(network) => { setCopied(false); navigate({ search: (p) => ({ ...p, network }), replace: true }); }}
            disabledNote={(n) => {
              if (!l) return null;
              if (withdrawRoute(n) === "seeds" && !Object.hasOwn(blockers, n.id)) return "Checking…";
              return states[n.id]?.ok ? null : "Not available";
            }}
          />
          {net && state ? (
            <div className="mt-6 border-t border-border pt-6">
              <p className="mb-3 text-sm font-semibold"><span className="mr-2 inline-grid h-5 w-5 place-items-center rounded-full bg-primary/15 font-mono text-[11px] text-primary">3</span>Send to this address</p>
              {state.ok ? (
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                  <div className="mx-auto shrink-0 rounded-md bg-accent p-4 text-foreground ring-1 ring-primary/30 sm:mx-0">
                    <ScanQr value={state.address} size={168} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">{asset!.symbol} address · {net.label}</p>
                      <p data-qa-mask className="mt-1 break-all rounded-sm border border-border bg-background px-3 py-2 font-mono text-sm">{state.address}</p>
                    </div>
                    <Button variant="outline" onClick={async () => { try { await copyOrThrow(state.address); setCopied(true); } catch { setCopied(false); } }}>
                      {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy address"}
                    </Button>
                    <p className="text-xs text-muted-foreground">In your pocket now: <span data-qa-mask className="num text-foreground">{fmtCoin(balance)} {asset!.symbol}</span></p>
                    {arriving > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        On its way: <span data-qa-mask className="num">+{fmtCoin(arriving)} {asset!.symbol}</span> — it shows in your balance once it's in a block.
                      </p>
                    ) : null}
                    <ul className="space-y-1.5">
                      {[`Only send ${asset!.symbol} on ${net.label} to this address.`, ...net.notes].map((n) => (
                        <li key={n} className="flex gap-2 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" /> <span className="min-w-0 [overflow-wrap:anywhere]">{n}</span></li>
                      ))}
                    </ul>
                    {withdrawRoute(net) === "swap" ? <Note tone="warn">To take this coin out, withdraw it through Seeds (Withdraw tab) or swap it to TSD.</Note> : null}
                  </div>
                </div>
              ) : (
                <Note tone="warn">{state.reason}</Note>
              )}
            </div>
          ) : null}
        </Card>
        <aside className="space-y-4 text-sm">
          <Card title="Good to know">
            <ul className="space-y-3 text-muted-foreground">
              <li><b className="text-foreground">Your address, not ours.</b> This is your trading pocket's own receive address.</li>
              <li><b className="text-foreground">How long?</b> Balances show once the network confirms the payment — minutes for most coins, longer for Bitcoin when the network is busy.</li>
              <li><b className="text-foreground">Wrong network?</b> Coins sent on a network you didn't pick may only be recoverable with your recovery phrase in another wallet.</li>
              <li><b className="text-foreground">Using HME Wallet?</b> Move funds from your main wallet into the Trading pocket inside HME Wallet — same result, no copy-paste.</li>
            </ul>
          </Card>
          <Button asChild variant="ghost" className="w-full"><Link to="/account/balances">See all balances</Link></Button>
        </aside>
      </div>
    </div>
  );
}
