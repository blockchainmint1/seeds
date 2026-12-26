import { LocalTime } from "@/components/site/LocalTime";
import { BackToBalances } from "@/components/site/BackToBalances";
import { cleanAmountText } from "@/lib/withdraw/rules";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownUp, ChevronDown, Clock, ShieldCheck, Wallet } from "lucide-react";
import { PROTOCOL_LABEL, SWAP_COINS, swapCoin, type Protocol, type SwapCoinId } from "@/lib/xchain/assets";
import { getSwapQuotes, getSwapSendContext, getSwapStatus } from "@/lib/xchain/swap.functions";
import { landsOutsideHmeWallet, receivePocket } from "@/lib/xchain/send-rules";
import { getTsdRouteQuote } from "@/lib/xchain/tsd-route.functions";
import { TSD_ROUTE_PAUSED_MESSAGE } from "@/lib/xchain/tsd-route";
import { quoteDexSwap } from "@/lib/dex/dex.functions";
import { DEX_NETWORKS } from "@/lib/dex/venues";
import { displaySymbol } from "@/lib/dex/starters";
import { ECOSYSTEM_TOKENS } from "@/lib/dex/ecosystem-tokens";
import { sideFor, sideFromTokenParam } from "@/lib/account/swap-link";
import { TSD_DEX } from "@/lib/dex/swap-rules";
import { quoteTwoStepSwap } from "@/lib/two-step/two-step.functions";
import { availableSwapOptions, bestIndex, coinForToken, normalizeSide, planSwap, sameSide, type RouteOption, type SwapSide } from "@/lib/swap/plan";
import { fmtCompact } from "@/lib/format";
import { ETHEREUM_SWAP_MIN_USD, ethereumMinimumProblem, routeUsesEthereum } from "@/lib/swap/minimum";
import { useSession } from "@/hooks/use-session";
import { TsdRouteResult } from "@/components/swap/TsdRoute";
import { MySwaps } from "@/components/swap/MySwaps";
import { parseSwapRef } from "@/lib/activity/activity-rules";
import { AnyCoinPicker } from "@/components/swap/AnyCoinPicker";
import { CrossChainRoutes, type XRoute } from "@/components/swap/CrossChainResult";
import { PocketSwap, QuoteDetails, type DexCoin, type DexQuoteResult } from "@/components/swap/DexResult";
import { TwoStepResult, type TwoStepQuoteResult } from "@/components/swap/TwoStepResult";
import { RelayResult, type RelayQuoteResult } from "@/components/swap/RelayResult";
import { quoteRelaySwap } from "@/lib/relay/relay.functions";
import { HypeChainResult, type HypeChainQuoteResult } from "@/components/swap/HypeChainResult";
import { quoteHypeChainSwap } from "@/lib/hype-chain/hype-chain.functions";
import { getTonSwapContext, quoteTonUsdt } from "@/lib/ston/ston.functions";
import { tonShortcutAmount } from "@/lib/swap/shortcut";
import { usePocketBalances, usePocketLink, fmtCoin, type BalanceRow } from "@/components/account/use-pocket";
import { TonUsdtResult, type TonUsdtQuote } from "@/components/swap/TonUsdtResult";
import { WrappedChainResult, type WrappedBuyQuote } from "@/components/swap/WrappedChainResult";
import { quoteWrappedBuySwap } from "@/lib/wrapped-route/chain.functions";
import { WRAPPED_NATIVES } from "@/lib/wrapped-route/chain-rules";
import { rowKey, useSetAsides } from "@/components/account/use-set-asides";
import { availableAfterSetAsides } from "@/lib/set-asides";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { quoteFailures } from "@/lib/swap/quote-failures";
import { pauseDetour } from "@/lib/swap/pause-detour";
import { quoteAcrossPreview } from "@/lib/across/across.functions";
import { quoteCirclePreview } from "@/lib/circle/circle.functions";
import { quoteLifiPreview } from "@/lib/lifi/lifi.functions";
import type { BridgePreview } from "@/lib/bridge";
import { CircleTesterStart } from "@/components/swap/CircleTesterStart";
import { getCircleStartStatus } from "@/lib/evm-bridge/evm-bridge.functions";
import { usePathStates } from "@/lib/paths/use-path-states";

type SwapSearch = { from?: string; to?: string; amount?: string; sw?: string };
const sideOk = (v: unknown): v is string => v === "TSD" || v === "TXC" || v === "ISK" || v === "ZCU" || v === "HYPE" || v === "TON" || v === "USDT_TON" || (typeof v === "string" && (Boolean(sideFromTokenParam(v)) || Boolean(sideFor(v, "ethereum")) || Boolean(swapCoin(v as SwapCoinId)) || ECOSYSTEM_TOKENS.some((t) => t.symbol === v)));
const toSide = (v: string): SwapSide => (v === "TSD" ? { kind: "tsd" } : v === "TXC" ? { kind: "txc" } : v === "ISK" || v === "ZCU" ? { kind: "txc", coin: v } : v === "HYPE" ? { kind: "hype" } : v === "TON" ? { kind: "ton" } : v === "USDT_TON" ? { kind: "ton_usdt" } : sideFromTokenParam(v) ?? sideFor(v, "ethereum")?.side ?? { kind: "coin", id: v as SwapCoinId });

export const Route = createFileRoute("/swap")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): SwapSearch => ({
    from: sideOk(s.from) ? s.from : undefined,
    to: sideOk(s.to) ? s.to : undefined,
    // The URL may carry the amount as a number (?amount=10) or a string.
    amount: (typeof s.amount === "string" || typeof s.amount === "number") && /^\d{1,9}(\.\d{1,8})?$/.test(String(s.amount)) ? String(s.amount) : undefined,
    // A history row can open the page on one record in My swaps (?sw=chain:<id>).
    sw: typeof s.sw === "string" && parseSwapRef(s.sw) ? s.sw : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Swap Any Coin — THORChain, Maya, Uniswap & More | Seeds" },
      {
        name: "description",
        content:
           "One swap form for every coin: Bitcoin, Ether, Solana and XRP through THORChain and Maya, any token on Uniswap, PancakeSwap and PulseX, native USDC through Circle CCTP and LI.FI, and TSD. Seeds picks the best route and every swap pays your own pocket.",
      },
      { property: "og:title", content: "Swap any coin — Seeds" },
      { property: "og:description", content: "Pick what you send and what you get. Seeds compares THORChain, Maya and the pools and shows every fee. Multi-step swaps and outside payouts wait for your Telegram tap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async () => ({ status: await getSwapStatus() }),
  errorComponent: ({ error }) => (
    <div role="alert" className="mx-auto max-w-7xl px-5 py-16 font-mono text-sm text-destructive">
      {(error as Error).message}
    </div>
  ),
  notFoundComponent: () => <div className="mx-auto max-w-7xl px-5 py-16 font-mono text-sm">Not found.</div>,
  component: SwapPage,
});

const PROTOCOLS: Protocol[] = ["thorchain", "maya"];

const usd = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 1 ? 4 : 2 });
const fmtNum = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? "—" : n === 0 ? "0" : n >= 1 ? n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 2 : 6 }) : n.toPrecision(6).replace(/0+$/, "");

/** Symbol + network for any side of a swap. */
/** The pocket Balances row holding the coin on this side, if Seeds reads one. */
function balanceRowFor(s: SwapSide, rows: BalanceRow[]): BalanceRow | null {
  const pick = (sym: string, ok: (r: BalanceRow) => boolean) => rows.find((r) => r.asset.symbol === sym && ok(r)) ?? null;
  if (s.kind === "tsd") return pick("TSD", (r) => r.net.id === "txc-omni");
  if (s.kind === "txc") { const c = s.coin ?? "TXC"; return pick(c, (r) => r.net.id === c.toLowerCase()); }
  if (s.kind === "ton") return pick("TON", (r) => r.net.id === "ton");
  if (s.kind === "ton_usdt") return pick("USDT", (r) => r.net.id === "ton");
  if (s.kind === "hype") return pick("HYPE", (r) => r.net.id === "hyperevm");
  if (s.kind === "token") return pick(s.symbol, (r) => r.net.evmChain === s.network);
  const c = swapCoin(s.id);
  if (!c) return null;
  const same = rows.filter((r) => r.asset.symbol === c.symbol);
  return same.find((r) => r.net.label.toLowerCase() === c.network.toLowerCase()) ?? (same.length === 1 ? same[0]! : null);
}

function sideLabel(s: SwapSide): { symbol: string; network: string } {
  if (s.kind === "tsd") return { symbol: "TSD", network: "TEXITcoin" };
  if (s.kind === "hype") return { symbol: "HYPE", network: "Hyperliquid" };
  if (s.kind === "txc") return { symbol: s.coin ?? "TXC", network: WRAPPED_NATIVES[s.coin ?? "TXC"].name };
  if (s.kind === "ton") return { symbol: "TON", network: "TON" };
  if (s.kind === "ton_usdt") return { symbol: "USD₮", network: "TON" };
  if (s.kind === "coin") {
    const c = swapCoin(s.id)!;
    return { symbol: c.symbol, network: c.network };
  }
  return { symbol: displaySymbol(s.network, s.address, s.symbol), network: DEX_NETWORKS[s.network].name };
}

/** The pool-token form of a side, for a pool route on that network. */
function asDexCoin(s: SwapSide, address: string): DexCoin {
  if (s.kind === "tsd") return { address: TSD_DEX, symbol: "TSD", name: "Texas Stable Dollar" };
  if (s.kind === "token") return { address: s.address, symbol: s.symbol, name: s.name ?? s.symbol };
  if (s.kind === "hype") return { address, symbol: "HYPE", name: "Hyperliquid" };
  if (s.kind === "txc") return { address, symbol: s.coin ?? "TXC", name: WRAPPED_NATIVES[s.coin ?? "TXC"].name };
  if (s.kind === "ton") return { address, symbol: "TON", name: "Toncoin" };
  if (s.kind === "ton_usdt") return { address, symbol: "USD₮", name: "Tether USD on TON" };
  const c = swapCoin(s.id)!;
  return { address, symbol: c.symbol, name: c.name };
}

type Result =
  | { kind: "across"; opt: Extract<RouteOption, { kind: "across" }>; out: null; label: string; data: Awaited<ReturnType<typeof quoteAcrossPreview>>; error?: undefined }
  | { kind: "circle"; opt: Extract<RouteOption, { kind: "circle" }>; out: null; label: string; data: BridgePreview; error?: undefined }
  | { kind: "lifi"; opt: Extract<RouteOption, { kind: "lifi" }>; out: null; label: string; data: BridgePreview; error?: undefined }
  | { kind: "xchain"; opt: Extract<RouteOption, { kind: "xchain" }>; out: number | null; label: string; routes: XRoute[]; inputUsd: number | null; error?: undefined }
  | { kind: "tsd"; opt: Extract<RouteOption, { kind: "tsd" }>; out: number | null; label: string; data: Awaited<ReturnType<typeof getTsdRouteQuote>>; error?: undefined }
  | { kind: "dex"; opt: Extract<RouteOption, { kind: "dex" }>; out: number | null; label: string; data: DexQuoteResult; error?: undefined }
  | { kind: "two"; opt: Extract<RouteOption, { kind: "two" }>; out: number | null; label: string; data: TwoStepQuoteResult; error?: undefined }
  | { kind: "relay"; opt: Extract<RouteOption, { kind: "relay" }>; out: number | null; label: string; data: RelayQuoteResult; error?: undefined }
  | { kind: "hype_chain"; opt: Extract<RouteOption, { kind: "hype_chain" }>; out: number | null; label: string; data: HypeChainQuoteResult; error?: undefined }
  | { kind: "wrapped_chain"; opt: Extract<RouteOption, { kind: "wrapped_chain" }>; out: number | null; label: string; data: WrappedBuyQuote; error?: undefined }
  | { kind: "ston"; opt: Extract<RouteOption, { kind: "ston" }>; out: number | null; label: string; data: TonUsdtQuote; error?: undefined }
  | { kind: "error"; opt: RouteOption; out: null; label: string; error: string };

function bridgeReasons(d: BridgePreview): string[] {
  const fees = d.fees.map((f) => `${f.label}: ${fmtNum(f.amount)} ${f.symbol}${f.usd != null ? ` (${usd(f.usd)})` : ""}`).join("; ");
  const gas = d.gasUsd != null ? ` Estimated network gas: ${usd(d.gasUsd)}.` : "";
  const time = d.seconds != null ? ` Estimated time: ${d.seconds >= 60 ? `${Math.round(d.seconds / 60)} minutes` : `${d.seconds} seconds`}.` : "";
  return [`Price preview through ${d.rail}: ${fmtNum(d.expectedOut)} received, minimum ${fmtNum(d.minimumOut)}. ${fees}${gas}${time} ${d.note} ${d.blocker}`];
}

function failedReasons(r: Result): string[] {
  if (r.kind === "across") return [`Price preview: ${fmtNum(r.data.expectedOut)} received, minimum ${fmtNum(r.data.minimumOut)}; estimated ${r.data.seconds} seconds. ${r.data.blocker}`];
  if (r.kind === "circle" || r.kind === "lifi") return bridgeReasons(r.data);
  if (r.kind === "error") return quoteFailures({ error: r.error });
  if (r.kind === "xchain") return quoteFailures({ routes: r.routes });
  if (r.kind === "tsd" && r.data.networkErrors?.length) return r.data.networkErrors;
  if (r.kind === "dex") return ["No supported pool returned a price for this pair on this network."];
  return "error" in r.data && typeof r.data.error === "string"
    ? quoteFailures({ error: r.data.error }) : [];
}

function optionLabel(o: RouteOption): string {
  if (o.kind === "across") return "Across · Ethereum ↔ Base (not enabled)";
  if (o.kind === "circle") return "Circle CCTP Standard · official USDC bridge (preview)";
  if (o.kind === "lifi") return "LI.FI · backup bridge aggregator (preview)";
  if (o.kind === "xchain") return "THORChain / Maya";
  if (o.kind === "tsd") return "TSD Bridge + THORChain / Maya";
  if (o.kind === "dex") return `Pools on ${DEX_NETWORKS[o.network].name}`;
  if (o.kind === "relay") return "Relay";
  if (o.kind === "ston") return "STON.fi on TON";
  if (o.kind === "wrapped_chain") { const w = WRAPPED_NATIVES[o.coin].wrapped; return o.preCoin ? `THORChain/Maya + Uniswap (${w}) + ${w} bridge at 0%` : o.tokenIn ? `Uniswap (${w}) + ${w} bridge at 0%` : `TSD Bridge + Uniswap (${w}) + ${w} bridge at 0%`; }
  if (o.kind === "hype_chain") return `${o.via === "tsd" ? "TSD Bridge" : "THORChain / Maya"} + Relay via ETH${o.direction === "to_ton_usdt" ? " + STON.fi" : ""}`;
  return `Two steps on ${DEX_NETWORKS[o.network].name}`;
}

/** Failed minimums cannot be chosen or reach a money-action panel. Server repeats the check. */
function withMinimum(r: Result, allowUnknownDollarValue = false): Result {
  if (r.kind === "error" || r.out == null) return r;
  const value = r.kind === "xchain" ? r.inputUsd
    : r.kind === "dex" ? r.data.valueInUsd
    : r.kind === "relay" ? r.data.inUsd
    : r.kind === "wrapped_chain" ? r.data.amountIn
    : r.kind === "ston" ? null : r.data.amountUsd;
  const why = ethereumMinimumProblem(routeUsesEthereum(r.opt), value, r.kind === "dex" && allowUnknownDollarValue);
  return why ? { kind: "error", opt: r.opt, out: null, label: r.label, error: why } : r;
}

function SwapPage() {
  usePathStates(); // drawn again when a launch-path switch changes on an open page
  const loader = Route.useLoaderData();
  const fetchStatus = useServerFn(getSwapStatus);
  const { data: status } = useQuery({
    queryKey: ["swap-status"],
    queryFn: () => fetchStatus(),
    initialData: loader.status,
    refetchInterval: 30_000,
  });

  // A link can open the form on a pair (e.g. the setup guide's "Convert 10 TSD to ETH").
  const search = Route.useSearch();
  const initPair = search.from && search.to && search.from !== search.to;
  const [from, setFrom] = useState<SwapSide>(initPair ? toSide(search.from!) : { kind: "tsd" });
  const [to, setTo] = useState<SwapSide>(initPair ? toSide(search.to!) : { kind: "coin", id: "BTC" as SwapCoinId });
  const [amountText, setAmount] = useState(search.amount ?? "50");
  // Keep what the member typed (a comma included) and clean it only for use.
  const amount = cleanAmountText(amountText).replace(/[^0-9.]/g, "");
  const [picking, setPicking] = useState<null | "from" | "to">(null);
  const [destination, setDestination] = useState("");
  const [elsewhere, setElsewhere] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [allowUnknownDollarValue, setAllowUnknownDollarValue] = useState(false);

  const { user } = useSession();
  const fetchSendCtx = useServerFn(getSwapSendContext);
  const { data: sendCtx } = useQuery({
    queryKey: ["swap-send-ctx", user?.id ?? null],
    queryFn: () => fetchSendCtx(),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  const plan = planSwap(from, to);
  const routeOptions = availableSwapOptions(plan.options, { tsdTester: Boolean(sendCtx?.isAdmin) });
  const tsdOnlyPause = routeOptions.length === 0 && plan.options.length > 0 ? TSD_ROUTE_PAUSED_MESSAGE : null;
  // QA-0148: a paused one-tap route still has a way through as two ordinary swaps.
  const detour = tsdOnlyPause ? pauseDetour(from, to, { tsdTester: Boolean(sendCtx?.isAdmin) }) : null;
  const toCoin = to.kind === "coin" ? swapCoin(to.id)! : null;
  const hasXchain = plan.options.some((o) => o.kind === "xchain");
  const ownPocket = toCoin ? receivePocket(toCoin) : null;
  const ownAddress = ownPocket ? (sendCtx?.link?.addresses as Record<string, string> | undefined)?.[ownPocket] ?? null : null;
  const toPocket = Boolean(ownAddress) && !elsewhere;
  // Only THORChain/Maya can pay an outside address; every other route pays the member's own pocket.
  const outside = hasXchain && elsewhere;

  const fetchX = useServerFn(getSwapQuotes);
  const fetchTsd = useServerFn(getTsdRouteQuote);
  const fetchDex = useServerFn(quoteDexSwap);
  const fetchTwo = useServerFn(quoteTwoStepSwap);
  const fetchRelay = useServerFn(quoteRelaySwap);
  const fetchChain = useServerFn(quoteHypeChainSwap);
  const fetchSton = useServerFn(quoteTonUsdt);
  const fetchWrapped = useServerFn(quoteWrappedBuySwap);
  const fetchAcross = useServerFn(quoteAcrossPreview);
  const fetchCircle = useServerFn(quoteCirclePreview);
  const circleStatus = useServerFn(getCircleStartStatus);
  const circleStart = useQuery({ queryKey: ["circle-start-status"], queryFn: () => circleStatus(), enabled: Boolean(user), staleTime: 60_000 });
  const fetchLifi = useServerFn(quoteLifiPreview);
  const quote = useMutation({
    mutationFn: async (): Promise<Result[]> => {
      const opts = outside ? routeOptions.filter((o) => o.kind === "xchain") : routeOptions;
      return Promise.all(opts.map(async (o): Promise<Result> => {
        const label = optionLabel(o);
        try {
          if (o.kind === "across") {
            const d = await fetchAcross({ data: { originNetwork: o.originNetwork, destinationNetwork: o.destinationNetwork, tokenIn: o.tokenIn, tokenOut: o.tokenOut, amount } });
            // A preview must never displace a route with a verified send flow.
            return { kind: "across", opt: o, out: null, label, data: d };
          }
          if (o.kind === "circle" || o.kind === "lifi") {
            const input = { data: { originNetwork: o.originNetwork, destinationNetwork: o.destinationNetwork, tokenIn: o.tokenIn, tokenOut: o.tokenOut, amount } };
            const d = o.kind === "circle" ? await fetchCircle(input) : await fetchLifi(input);
            // Like Across, an unreviewed provider preview never displaces a verified send flow.
            return o.kind === "circle"
              ? { kind: "circle" as const, opt: o, out: null, label: "Circle CCTP Standard · official USDC bridge (preview)", data: d }
              : { kind: "lifi" as const, opt: o, out: null, label: `${d.rail} (preview)`, data: d };
          }
          if (o.kind === "xchain") {
            const r = await fetchX({ data: { from: o.from, to: o.to, amount, destination: toPocket ? ownAddress ?? "" : destination } });
            const best = r.routes.filter((x) => x.ok).sort((a, b) => b.expectedOut - a.expectedOut)[0];
            return { kind: "xchain", opt: o, out: best?.expectedOut ?? null, label: best ? `${best.label}` : label, routes: r.routes, inputUsd: r.inputUsd ?? null };
          }
          if (o.kind === "tsd") {
            const d = await fetchTsd({ data: { direction: o.direction, coin: o.coin, amount } });
            return { kind: "tsd", opt: o, out: d.ok ? d.out : null, label, data: d };
          }
          if (o.kind === "dex") {
            const d = await fetchDex({ data: { network: o.network, tokenIn: o.tokenIn, tokenOut: o.tokenOut, amount } });
            const name = d.best ? `${d.best.venueName} on ${DEX_NETWORKS[o.network].name}${d.tsd ? " + TSD Bridge" : ""}` : label;
            return { kind: "dex", opt: o, out: d.best?.amountOut ?? null, label: name, data: d };
          }
          if (o.kind === "relay") {
            const d = await fetchRelay({ data: { direction: o.direction, amount } });
            return { kind: "relay", opt: o, out: d.out, label, data: d };
          }
          if (o.kind === "ston") {
            const d = await fetchSton({ data: { amount } });
            return { kind: "ston", opt: o, out: d.out, label, data: d };
          }
          if (o.kind === "wrapped_chain") {
            const d = await fetchWrapped({ data: { amount, direction: o.direction, coin: o.coin, tokenIn: o.tokenIn, preCoin: o.preCoin } });
            if (!d.ok) return { kind: "error", opt: o, out: null, label, error: d.error ?? "No price right now." };
            return { kind: "wrapped_chain", opt: o, out: d.out, label, data: d };
          }
          if (o.kind === "hype_chain") {
            const d = await fetchChain({ data: { direction: o.direction, via: o.via, coin: o.coin, amount } });
            if (!d.ok) return { kind: "error", opt: o, out: null, label, error: d.error ?? "No price right now." };
            return { kind: "hype_chain", opt: o, out: d.out, label, data: d };
          }
          const d = await fetchTwo({ data: { direction: o.direction, network: o.network, token: o.token, coin: o.coin, amount } });
          const name = d.ok && d.mid && d.protocol
            ? (o.direction === "dex_then_x" ? `${d.venueName} + ${PROTOCOL_LABEL[d.protocol]}` : `${PROTOCOL_LABEL[d.protocol]} + ${d.venueName}`) + ` via ${d.mid.symbol}`
            : label;
          return { kind: "two", opt: o, out: d.ok ? d.out : null, label: name, data: d };
        } catch (e) {
          return { kind: "error", opt: o, out: null, label, error: e instanceof Error ? e.message : String(e) };
        }
      }));
    },
    onSuccess: () => setChosen(null),
  });
  const reset = () => { quote.reset(); setChosen(null); setAllowUnknownDollarValue(false); };

  useEffect(() => {
    if (toPocket && ownAddress && destination !== ownAddress) setDestination(ownAddress);
  }, [toPocket, ownAddress, destination]);

  function setPair(f: SwapSide, t: SwapSide) {
    setFrom(normalizeSide(f));
    setTo(normalizeSide(t));
    setDestination("");
    setElsewhere(false);
    reset();
  }
  function choose(s: SwapSide) {
    if (picking === "from") setPair(s, sameSide(s, to) ? from : to);
    else setPair(sameSide(s, from) ? to : from, s);
  }

  const results = (quote.data ?? []).map((r) => withMinimum(r, allowUnknownDollarValue));
  const circleCanStart = Boolean(user && circleStart.data?.canStart && results.some((r) => r.kind === "circle" && r.data.minimumOut > 0));
  const lifiCanStart = Boolean(user && circleStart.data?.lifiCanStart && results.some((r) => r.kind === "lifi" && r.data.minimumOut > 0));
  const missingDexDollarValue = (quote.data ?? []).some((r) => r.kind === "dex" && r.opt.network === "ethereum" && r.data.best && r.data.valueInUsd == null);
  const best = bestIndex(results.map((r) => r.out));
  const pickIdx = chosen ?? best;
  const sel = pickIdx != null ? results[pickIdx] : null;
  const failed = results.filter((r) => r.out == null);
  const fromL = sideLabel(from), toL = sideLabel(to);
  const pocketLink = usePocketLink();
  const pl = user ? pocketLink.data ?? null : null;
  const { rows: pocketRows, prices: pocketPrices } = usePocketBalances(pl?.addresses, pl?.id);
  const fromPrice = from.kind === "tsd" ? 1
    : from.kind === "ton" ? pocketPrices.data?.quotes.find((c) => c.symbol === "TON")?.price ?? null
    : from.kind === "coin" ? status.coins.find((c) => c.id === from.id)?.priceUsd ?? null : null;
  const amountNum = Number(amount);
  const linkCtx = sendCtx?.link ? { mode: sendCtx.link.mode, hasKey: sendCtx.link.hasKey, pockets: sendCtx.link.pockets as string[] } : null;
  const validAmount = /^\d+(\.\d+)?$/.test(amount) && amountNum > 0;
  const landsOutside = toCoin && landsOutsideHmeWallet(toCoin) ? toCoin : null;
  const tokenOnly = to.kind === "token" && !coinForToken(to.network, to.address);

  // Shortcut hint: already holding enough TON for a "→ USD₮ on TON" swap means one STON.fi step beats the long route.
  const wantsShortcut = Boolean(user) && to.kind === "ton_usdt" && from.kind !== "ton" && validAmount && fromPrice != null;
  const fetchTonCtx = useServerFn(getTonSwapContext);
  const tonCtx = useQuery({ queryKey: ["ton-swap-ctx", user?.id ?? null], queryFn: () => fetchTonCtx(), enabled: wantsShortcut, refetchInterval: 60_000 });
  const tonRate = useQuery({ queryKey: ["ton-usdt-rate"], queryFn: () => fetchSton({ data: { amount: "1" } }), enabled: wantsShortcut && Boolean(tonCtx.data && !tonCtx.data.blocker), staleTime: 60_000 });
  const shortcut = wantsShortcut && tonCtx.data && !tonCtx.data.blocker
    ? tonShortcutAmount({ usd: amountNum * (fromPrice ?? 0), usdtPerTon: tonRate.data?.out ?? null, balanceTon: tonCtx.data.balanceTon ?? null, feeTon: tonRate.data?.networkTon ?? 0.265 })
    : null;

  const fromRow = pl ? balanceRowFor(from, pocketRows) : null;
  const setAsides = useSetAsides(pocketRows, Boolean(user && pl));
  const fromHeld = fromRow && setAsides.query.data && !setAsides.query.isError
    ? setAsides.byRow[rowKey(fromRow)] ?? 0 : null;
  const fromAvailable = availableAfterSetAsides(fromRow?.balance ?? null, fromHeld);
  // Display-only: the server re-checks balance and holds at start.
  const overAvailable = Boolean(user) && fromAvailable != null && validAmount && amountNum > fromAvailable;


  return (
    <div className="mx-auto max-w-7xl space-y-12 px-5 py-14">
      <BackToBalances />
      <header className="space-y-3">
        <p className="font-mono text-[11px] tracking-[0.28em] text-primary uppercase">Swap</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-5xl">Any coin, one form.</h1>
        <p className="max-w-2xl text-muted-foreground">
          Swap TSD, any of the {SWAP_COINS.length} coins THORChain and Maya trade, or any coin on Ethereum, Base, BNB Chain and
          PulseChain. Pick what you send and what you get — Seeds asks every route that can do it, shows the best price, and never holds your coins.
        </p>
        <p className="inline-flex items-center gap-2 rounded-sm border border-primary/40 bg-primary/10 px-3 py-1.5 font-mono text-[11px] text-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
          Anyone can compare prices. Sign in to swap: coins go from your own trading pocket, and only after you approve.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section className="min-w-0 space-y-6">
          <form
            className="space-y-4 rounded-sm border border-border bg-surface p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (plan.options.length && validAmount) quote.mutate();
            }}
          >
            <h2 className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">What would you like to swap?</h2>
            <div className="space-y-3" data-testid="swap-quote-line">
              <div className="space-y-3 rounded-lg border border-border bg-background p-5">
                <label htmlFor="swap-amount" className="block text-lg font-semibold">You send</label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                  <SideButton label="Coin you send" side={from} onClick={() => setPicking("from")} />
                  <input
                    id="swap-amount"
                    aria-label="Amount you send"
                    inputMode="decimal"
                    placeholder="0"
                    value={amountText}
                    onChange={(e) => { setAmount(e.target.value.replace(/[^0-9.,\s]/g, "")); reset(); }}
                    className="h-16 w-full min-w-0 bg-transparent num text-right text-4xl font-bold outline-none placeholder:text-muted-foreground/50 md:text-5xl"
                  />
                </div>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setPair(to, from)}
                  aria-label="Swap direction"
                  className="-my-6 z-10 flex h-12 w-12 items-center justify-center rounded-full border-4 border-surface bg-background text-muted-foreground transition-colors hover:text-primary"
                >
                  <ArrowDownUp className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-3 rounded-lg border border-border bg-background p-5">
                <p className="text-lg font-semibold">You receive</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                  <SideButton label="Coin you receive" side={to} onClick={() => setPicking("to")} />
                  <button
                    type="submit"
                    disabled={quote.isPending || !validAmount || !routeOptions.length || Boolean(tsdOnlyPause) || overAvailable}
                    className="h-14 w-full shrink-0 rounded-full bg-action px-8 text-lg font-bold text-action-foreground transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto sm:justify-self-end"
                  >
                    {quote.isPending ? "Checking every route…" : "Get quote"}
                  </button>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-[11px] text-muted-foreground">
                ≈ {usd(Number.isFinite(amountNum) && fromPrice ? amountNum * fromPrice : null)} · {fromL.network}
                {fromRow && (
                  <>
                    {" · "}Available to swap <span className="text-foreground">{fromAvailable == null ? "…" : fmtCoin(fromAvailable)} {fromL.symbol}</span>
                    {fromAvailable != null && fromAvailable > 0 && (
                      <Button type="button" variant="link" className="ml-2 h-auto p-0 text-[11px]" onClick={() => { setAmount(String(fromAvailable)); reset(); }}>Max</Button>
                    )}
                  </>
                )}
              </p>
              {fromHeld != null && fromHeld > 0 ? <p className="font-mono text-[11px] text-muted-foreground">{fmtCoin(fromHeld)} {fromL.symbol} in orders, trades & pending sends — not available to swap.</p> : null}
              {fromRow && setAsides.query.isError ? <p role="alert" className="text-xs text-destructive">Couldn't check your trade commitments. Available balance is unavailable until they can be checked.</p> : null}
              {plan.options.some(routeUsesEthereum) ? <p className="text-xs text-muted-foreground">Ethereum routes: minimum ${ETHEREUM_SWAP_MIN_USD} worth of the coin you send.</p> : null}
              {missingDexDollarValue ? (
                <div className="space-y-2 text-sm">
                  <label className="flex items-start gap-2">
                    <Checkbox checked={allowUnknownDollarValue} onCheckedChange={(v) => { setAllowUnknownDollarValue(v === true); setChosen(null); }} />
                    <span>Continue without a dollar valuation</span>
                  </label>
                  <p className="text-xs text-muted-foreground">Dollar value is unknown. The live pool quote, minimum received, approval, network fees and spending limits still apply.</p>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] text-muted-foreground">{fromL.symbol} on {fromL.network} → {toL.symbol} on {toL.network}</p>
              {fromL.network !== toL.network && plan.options.length ? (
                <p className="text-xs text-muted-foreground">
                  {fromL.symbol} on {fromL.network} → {toL.symbol} on {toL.network} needs a bridge. Uniswap pools swap within one network. {plan.options.some((o) => o.kind === "circle") && circleStart.data?.canStart
                    ? "You can send this with Circle's official bridge, 1 USDC for 1 USDC. Get a quote to see the Send button."
                    : plan.options.some((o) => o.kind === "lifi") && circleStart.data?.lifiCanStart
                    ? "You can send native USDC with LI.FI between Ethereum and Base. Get a quote to see the Send button and every fee."
                    : plan.options.some((o) => o.kind === "circle")
                    ? "Circle CCTP is the primary native-USDC route and LI.FI is the backup; both currently show prices only, not transfer buttons. Across is another preview connection being prepared."
                    : plan.options.some((o) => o.kind === "across")
                      ? "Across is a separate cross-network price preview, not yet a transfer route."
                      : "THORChain and Maya handle the cross-network routes shown below."}
                </p>
              ) : null}
            </div>

            {plan.problem ? <p className="border-l-2 border-warn pl-3 text-xs text-foreground">{plan.problem}</p> : null}

            {/* USD₮ on TON is only reachable from TON, so a link that opens on TSD → USD₮ on TON
                hands the member the one tap that starts the route. */}
            {to.kind === "ton_usdt" && !plan.options.length ? (
              <button
                type="button"
                onClick={() => setPair({ kind: "tsd" }, { kind: "ton" })}
                className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                Start with TSD → TON
              </button>
            ) : null}

            {hasXchain && toCoin ? (
              <div className="space-y-2">
                {toPocket ? (
                  <>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Wallet className="h-3.5 w-3.5" /> Lands in your own trading pocket
                      <span className="font-mono text-[11px] text-foreground">{ownAddress!.slice(0, 8)}…{ownAddress!.slice(-6)}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => { setElsewhere(true); setDestination(""); reset(); }}
                      className="font-mono text-[11px] text-muted-foreground underline underline-offset-2 hover:text-primary"
                    >
                      Send it somewhere else
                    </button>
                  </>
                ) : (
                  <>
                    <label htmlFor="swap-dest" className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                      {ownAddress ? "Outside" : "Your"} {toCoin.network} receiving address {ownAddress ? null : <span className="normal-case tracking-normal">(optional)</span>}
                    </label>
                    <input
                      id="swap-dest"
                      value={destination}
                      placeholder={toCoin.addressHint}
                      onChange={(e) => { setDestination(e.target.value.trim()); reset(); }}
                      className="h-11 w-full rounded-sm border border-input bg-background px-3 font-mono text-sm outline-none focus:border-primary"
                    />
                    {ownAddress ? (
                      <>
                        <p className="border-l-2 border-warn pl-3 text-xs text-foreground">
                          Paying anywhere but your own pocket counts as a withdrawal: you’ll need two-factor on, a code from the last 10 minutes, and an Approve tap in Telegram. Only THORChain and Maya can pay an outside address.
                        </p>
                        <button
                          type="button"
                          onClick={() => { setElsewhere(false); reset(); }}
                          className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-primary hover:text-primary"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Send it to my trading pocket instead
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">Add it to run the full send checks: the swap instruction is verified to pay exactly this address.</p>
                    )}
                  </>
                )}
              </div>
            ) : plan.options.length ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Wallet className="h-3.5 w-3.5" /> Lands in your own trading pocket{to.kind === "tsd" ? " as TSD on TEXITcoin" : tokenOnly ? ` on ${toL.network}` : ""}.
              </p>
            ) : null}
            {shortcut ? (
              <div className="space-y-2 rounded-sm border border-primary/40 bg-primary/10 p-3 text-xs text-foreground">
                <p>
                  <span className="font-semibold">Faster route:</span> you already have {fmtCompact(tonCtx.data?.balanceTon ?? 0)} TON in your TON pocket. Swapping about {shortcut} TON straight to USD₮ on TON is one quick STON.fi step instead of three, with fewer network fees — and your {fromL.symbol} stays put.
                </p>
                <button type="button" className="font-semibold text-primary underline" onClick={() => { setPair({ kind: "ton" }, { kind: "ton_usdt" }); setAmount(shortcut); }}>
                  Use my TON instead
                </button>
              </div>
            ) : null}
            {landsOutside && (toPocket || !hasXchain) ? (
              <p className="border-l-2 border-warn pl-3 text-xs text-foreground">
                {landsOutside.symbol} stays in your Seeds trading pocket. If you linked HME Wallet, it can’t hold {landsOutside.symbol} — swap it back to TSD before you revoke Seeds’ access.
              </p>
            ) : null}

            {overAvailable ? <p role="alert" className="rounded-sm border border-warn bg-warn/10 p-3 text-sm text-foreground">You have {fmtCoin(fromAvailable ?? 0)} {fromL.symbol} available to swap. Lower the amount to get a quote.</p> : null}
            {tsdOnlyPause && !detour ? <p role="alert" className="rounded-sm border border-warn bg-warn/10 p-3 text-sm text-foreground">{tsdOnlyPause}</p> : null}
            {detour ? (
              <div role="alert" className="space-y-2 rounded-sm border border-warn bg-warn/10 p-3 text-sm text-foreground">
                <p>
                  The one-tap {sideLabel(from).symbol} → {sideLabel(to).symbol} swap is paused for now. You can still make it as two swaps: first {sideLabel(detour.first.from).symbol} → USDC on Ethereum, then {sideLabel(detour.then.from).symbol} → {sideLabel(detour.then.to).symbol}. Each one gets its own price and your approval.
                </p>
                <button
                  type="button"
                  onClick={() => setPair(detour.first.from, detour.first.to)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  Start with {sideLabel(detour.first.from).symbol} → {sideLabel(detour.first.to).symbol}
                </button>
              </div>
            ) : null}
          </form>

          {(() => {
            const c = results.find((r) => r.kind === "circle");
            return c && c.kind === "circle" && c.data.minimumOut ? (
              <CircleTesterStart pair={{ originNetwork: c.opt.originNetwork, destinationNetwork: c.opt.destinationNetwork, tokenIn: c.opt.tokenIn, tokenOut: c.opt.tokenOut }} amount={amount} preview={c.data} signedIn={Boolean(user)} overAvailable={overAvailable} />
            ) : null;
          })()}
          {(() => {
            const l = results.find((r) => r.kind === "lifi");
            return l && l.kind === "lifi" && l.data.minimumOut ? (
              <CircleTesterStart provider="lifi" pair={{ originNetwork: l.opt.originNetwork, destinationNetwork: l.opt.destinationNetwork, tokenIn: l.opt.tokenIn, tokenOut: l.opt.tokenOut }} amount={amount} preview={l.data} signedIn={Boolean(user)} overAvailable={overAvailable} />
            ) : null;
          })()}

          {results.length > 1 ? (
            <div className="rounded-sm border border-border bg-surface">
              <h2 className="border-b border-border px-4 py-3 font-mono text-[11px] tracking-[0.2em] uppercase">Quotes</h2>
              <ul role="radiogroup" aria-label="Route" className="divide-y divide-border">
                {results.map((r, i) => (
                  <li key={`${r.opt.kind}-${i}`}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={i === pickIdx}
                      disabled={r.out == null}
                      onClick={() => setChosen(i)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm disabled:cursor-not-allowed ${i === pickIdx ? "bg-primary/10" : "hover:bg-background"}`}
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{r.label}</span>
                        {r.out == null ? (
                          <span className="block text-xs text-muted-foreground">{r.kind === "circle" && circleCanStart ? `${fmtNum(r.data.minimumOut)} ${toL.symbol} received, no Circle fee. Use the Send with Circle box above.` : r.kind === "lifi" && lifiCanStart ? `At least ${fmtNum(r.data.minimumOut)} ${toL.symbol} received. Use the Send with LI.FI box above.` : failedReasons(r).join(" ") || "This route did not return a price. Try Get quote again shortly."}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-right font-mono text-xs tabular-nums">
                        {r.out != null ? `${fmtNum(r.out)} ${toL.symbol}` : "—"}
                        {i === best ? <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground uppercase">Best</span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {results.length > 0 && best == null && !circleCanStart && !lifiCanStart ? (
            <div role="alert" className="space-y-3 border-l-2 border-destructive bg-surface p-4 text-sm">
              <h2 className="font-semibold text-destructive">{results.some((r) => r.kind === "across" || r.kind === "circle" || r.kind === "lifi") ? "No ready-to-send route" : "Couldn’t get a price"}: {fromL.symbol} on {fromL.network} → {toL.symbol} on {toL.network}</h2>
              <p>No swap was started by this price request.</p>
              <ul className="space-y-2 text-muted-foreground">
                {failed.map((r, i) => (
                  <li key={`${r.opt.kind}-${i}`}>
                    <span className="font-semibold text-foreground">{r.label}: </span>
                    {failedReasons(r).length ? (
                      <ul className="mt-1 space-y-1">
                        {failedReasons(r).map((reason) => <li key={reason}>{reason}</li>)}
                      </ul>
                    ) : "The route did not return a price or a reason."}
                  </li>
                ))}
              </ul>
              <p>{failed.some((r) => r.kind === "tsd" && r.data.networkErrors?.length)
                ? "Each network has its own reason. If one is paused but another mentions a minimum, try an amount above that minimum and get a fresh price. Nothing moves until you approve a swap."
                : failed.some((r) => failedReasons(r).some((why) => /paused|halted/i.test(why)))
                ? "A required network is paused. Try again when trading resumes, or choose a different receiving network. Swapping to ETH on Ethereum alone will not move it to Base."
                : "Check the reasons above. If a minimum or fee is mentioned, adjust the amount or fee balance; otherwise try Get quote again shortly or choose another pair."}</p>
              <Button type="button" variant="outline" disabled={quote.isPending || !validAmount} onClick={() => quote.mutate()}>Try Get quote again</Button>
            </div>
          ) : null}

          {sel ? <Selected r={sel} from={from} to={to} amount={amount} destination={destination} signedIn={Boolean(user)} sendCtx={sendCtx ?? null} linkCtx={linkCtx} onSent={reset} allowUnknownDollarValue={allowUnknownDollarValue} /> : null}

          <div id="my-swaps" className="scroll-mt-24" />
          <MySwaps signedIn={Boolean(user)} sends={sendCtx?.sends ?? []} focus={search.sw} />
        </section>

        <aside className="space-y-4">
          <div className="rounded-sm border border-border bg-surface p-5 text-sm">
            <h2 className="mb-3 font-mono text-[11px] tracking-[0.2em] uppercase">How Seeds picks the route</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Same network (like ETH → PEPE): Uniswap, PancakeSwap or PulseX, priced straight from the pools.</li>
              <li>Different networks (like BTC → ETH): THORChain or Maya, compared side by side.</li>
              <li>Native USDC between Ethereum and Base: Circle's official CCTP Standard bridge is primary, with LI.FI as the backup. Their actual provider and every fee are shown separately.</li>
              <li>TSD on one side: TSD Bridge turns it into USDC in your own pocket first (or last).</li>
              <li>When no single network reaches (like PEPE → BTC): two swaps through a plain coin such as ETH or USDC, with one Telegram tap.</li>
              <li>When more than one can do it, every route is asked and the best price is picked for you. You can choose another.</li>
              <li>HYPE on Hyperliquid swaps through Relay, an outside bridge, paid back to the same pocket address. Other coins and TSD reach HYPE in one tap through ETH.</li>
              <li>TON is bought the same way: ETH through Relay, paid into your own TON pocket. TSD and other coins reach TON in one tap through ETH.</li>
              <li>Every swap pays back into your own pocket. Multi-step routes run on one Approve tap in Telegram, and paying an outside address needs two-factor and a tap.</li>
            </ul>
          </div>
          <div className="rounded-sm border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="font-mono text-[11px] tracking-[0.2em] uppercase">Network status</h2>
              <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                <LocalTime value={status.generatedAt} options={{ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }} />
              </span>
            </div>
            <div className="max-h-[40rem] overflow-y-auto">
            <table className="w-full font-mono text-xs">
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left text-[10px] tracking-wider text-muted-foreground uppercase">
                  <th className="px-4 py-2 font-normal">Coin</th>
                  <th className="px-2 py-2 text-right font-normal">Price</th>
                  <th className="px-2 py-2 text-center font-normal">THOR</th>
                  <th className="px-4 py-2 text-center font-normal">Maya</th>
                </tr>
              </thead>
              <tbody>
                {status.coins.map((c) => {
                  const coin = swapCoin(c.id)!;
                  return (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-4 py-2">
                        {coin.symbol}
                        <span className="block text-[10px] text-muted-foreground">{coin.network}</span>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{usd(c.priceUsd)}</td>
                      {PROTOCOLS.map((p) => {
                        const r = c.routes[p];
                        return (
                          <td key={p} className={`py-2 text-center ${p === "maya" ? "px-4" : "px-2"}`}>
                            {r.live ? (
                              <span title={r.depthUsd ? `Pool depth ${usd(r.depthUsd)}` : undefined} className="text-primary">
                                ● <span className="text-[10px] text-muted-foreground">{r.depthUsd ? `$${fmtCompact(r.depthUsd)}` : "live"}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">{r.note ?? "—"}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <p className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground">
              ● live, with pool depth. Scroll for all {status.coins.length} coins. Prices from THORChain pools; Maya-only coins are priced through Maya.{" "}
              {PROTOCOLS.filter((p) => !status.protocols[p].reachable)
                .map((p) => `${PROTOCOL_LABEL[p]} is not answering right now.`)
                .join(" ")}
            </p>
          </div>
        </aside>
      </div>
      <section className="grid gap-6 md:grid-cols-3">
        {[
          {
            t: "1 · Quote",
            d: "Seeds asks every route that can do your pair — THORChain, Maya, Uniswap, PancakeSwap, PulseX, Circle CCTP and LI.FI, plus TSD Bridge when TSD is on one side — and shows every fee up front.",
          },
          {
            t: "2 · Check",
            d: "Before any coin moves, the swap must pay exactly your pocket and coin, carry price protection, and pass a fresh price check and test run. Chain-to-chain vaults are confirmed by two independent servers.",
          },
          {
            t: "3 · Confirm and go",
            d: "Confirm on the page and Seeds sends from your own trading pocket. Multi-step swaps and outside payouts wait for one Approve tap in Telegram. A two-step swap stops safely — with the in-between coin in your pocket — if the price falls below your minimum.",
          },
        ].map((s) => (
          <div key={s.t} className="rounded-sm border border-border bg-surface p-5">
            <h3 className="font-mono text-[11px] tracking-[0.2em] text-primary uppercase">{s.t}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
          </div>
        ))}
      </section>

      <p className="max-w-3xl text-xs text-muted-foreground">
        THORChain, Maya Protocol, Uniswap, PancakeSwap, PulseX, Circle and LI.FI are independent networks or services; Seeds does not run them. Quotes expire within minutes and
        large trades move the price. Anyone can list a coin on the pools — warnings never stop you choosing, they make the risk plain. Tokens such as
        WBTC or USDC on BNB Chain are issued by third parties on those networks. TSD swaps convert through TSD Bridge, the single issuer of Texas Stable Dollar — see{" "}
        <Link to="/tsd" className="text-primary underline-offset-2 hover:underline">TSD</Link>.
      </p>

      <AnyCoinPicker
        open={picking !== null}
        title={picking === "from" ? "Pick the coin you send" : "Pick the coin you receive"}
        onClose={() => setPicking(null)}
        onPick={choose}
      />
    </div>
  );
}

function SideButton({ label, side, onClick }: { label: string; side: SwapSide; onClick: () => void }) {
  const l = sideLabel(side);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-14 w-full shrink-0 items-center justify-between gap-2 rounded-full border border-input bg-surface px-5 text-left text-lg font-bold hover:border-primary sm:w-60"
    >
      <span className="min-w-0 truncate">
        {l.symbol} <span className="text-muted-foreground">· {l.network}</span>
      </span>
      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** The detail card for the chosen route, with its own send step. */
function Selected({ r, from, to, amount, destination, signedIn, sendCtx, linkCtx, onSent, allowUnknownDollarValue }: {
  r: Result;
  from: SwapSide;
  to: SwapSide;
  amount: string;
  destination: string;
  signedIn: boolean;
  sendCtx: Awaited<ReturnType<typeof getSwapSendContext>> | null;
  linkCtx: { mode: string; hasKey: boolean; pockets: string[] } | null;
  onSent: () => void;
  allowUnknownDollarValue: boolean;
}) {
  if (r.kind === "xchain") {
    return (
      <CrossChainRoutes
        routes={r.routes}
        fromCoin={swapCoin(r.opt.from)!}
        toCoin={swapCoin(r.opt.to)!}
        amount={amount}
        destination={destination}
        inputUsd={r.inputUsd}
        signedIn={signedIn}
        sendCtx={sendCtx}
        onSent={onSent}
      />
    );
  }
  if (r.kind === "tsd") {
    return (
      <TsdRouteResult
        direction={r.opt.direction}
        coin={swapCoin(r.opt.coin)!}
        amount={amount}
        q={r.data}
        signedIn={signedIn}
        link={linkCtx as never}
        isAdmin={Boolean(sendCtx?.isAdmin)}
      />
    );
  }
  if (r.kind === "dex") {
    const net = r.opt.network;
    const fromC = asDexCoin(from, r.opt.tokenIn);
    const toC = asDexCoin(to, r.opt.tokenOut);
    return (
      <>
        <PocketSwap d={r.data} network={net} from={fromC} to={toC} amount={amount} allowUnknownDollarValue={allowUnknownDollarValue} />
        <QuoteDetails d={r.data} network={net} from={fromC} to={toC} />
      </>
    );
  }
  if (r.kind === "relay") return <RelayResult q={r.data} amount={amount} onSent={onSent} />;
  if (r.kind === "ston") return <TonUsdtResult q={r.data} amount={amount} onSent={onSent} />;
  if (r.kind === "wrapped_chain") return <WrappedChainResult q={r.data} direction={r.opt.direction} coin={r.opt.coin} tokenIn={r.opt.tokenIn} preCoin={r.opt.preCoin} amount={amount} onSent={onSent} />;
  if (r.kind === "hype_chain") return <HypeChainResult q={r.data} amount={amount} symbol={sideLabel(r.opt.direction === "from_hype" ? to : from).symbol} onSent={onSent} />;
  if (r.kind === "two") {
    return <TwoStepResult q={r.data} amount={amount} symbolIn={sideLabel(from).symbol} symbolOut={sideLabel(to).symbol} />;
  }
  return null;
}
