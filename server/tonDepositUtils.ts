/**
 * TON deposit helpers shared by the HTTP verification endpoint and the
 * background retry poller.
 *
 * A deposit is only credited when the on-chain message carries the memo of a
 * server-issued deposit intent. The chain transaction hash is stored with a
 * unique constraint, so replaying the same transfer can never credit twice.
 */

import { Address, Cell } from "@ton/core";
import { verifyTonTransactionData, type TonTransactionVerification } from "./securityUtils";

export const TON_DEPOSIT_WALLET = "UQCW9LwFkPRsLOVsGfl-65t9AJsfPXs8fTpDDEJL_RQhwPvJ";
export const TON_DEPOSIT_WALLET_RAW = Address.parse(TON_DEPOSIT_WALLET).toRawString();
export const DEPOSIT_INTENT_PREFIX = "A2C-";
export const DEPOSIT_INTENT_TTL_MS = 24 * 60 * 60 * 1000;

export function isDepositIntentBoc(boc: unknown): boolean {
  return typeof boc === "string" && boc.startsWith("intent:");
}

export function depositMemo(depositId: string): string {
  return `${DEPOSIT_INTENT_PREFIX}${depositId}`;
}

/**
 * Extract a text comment from a TON message body (base64 BOC).
 *
 * Standard text comments are a single cell with a 32-bit zero opcode followed
 * by the UTF-8 comment. Anything else (binary payloads, jetton transfers) is
 * rejected so it cannot accidentally be treated as a deposit memo.
 */
export function extractTonTextComment(bodyBase64: unknown): string | null {
  if (typeof bodyBase64 !== "string" || !bodyBase64) return null;
  try {
    const [cell] = Cell.fromBoc(Buffer.from(bodyBase64, "base64"));
    if (!cell) return null;
    const slice = cell.beginParse();
    if (slice.remainingBits < 32) return null;
    if (slice.loadUint(32) !== 0) return null;
    // Text comments are byte-aligned; reject stray bit payloads.
    if (slice.remainingBits % 8 !== 0) return null;
    const comment = slice.loadStringTail();
    return comment.length > 0 && comment.length <= 128 ? comment : null;
  } catch {
    return null;
  }
}

function decodedComment(tx: any): string | null {
  const decoded = tx?.in_msg?.message_content?.decoded;
  if (!decoded || typeof decoded !== "object") return null;
  const type = String(decoded["@type"] ?? "");
  if (type && type !== "text_comment") return null;
  const comment = decoded.comment;
  return typeof comment === "string" && comment.length > 0 && comment.length <= 128 ? comment : null;
}

export interface MatchedTonDeposit extends TonTransactionVerification {
  comment?: string | null;
}

/**
 * Find the first finalized inbound transaction that matches the expected
 * amount AND carries the exact deposit memo.
 */
export function matchDepositTransaction(
  txs: any[],
  options: { expectedNano: bigint; memo: string; windowMs?: number; nowMs?: number },
): MatchedTonDeposit {
  if (!Array.isArray(txs)) return { verified: false, reason: "malformed" };
  for (const tx of txs) {
    const result = verifyTonTransactionData({
      tx,
      depositWalletRaw: TON_DEPOSIT_WALLET_RAW,
      expectedNano: options.expectedNano,
      windowMs: options.windowMs,
      nowMs: options.nowMs,
    });
    if (!result.verified) continue;

    const comment = extractTonTextComment(tx?.in_msg?.message_content?.body) ?? decodedComment(tx);
    if (comment !== options.memo) continue;

    return { ...result, comment };
  }
  return { verified: false, reason: "no_matching_memo" };
}

export async function fetchDepositTransactions(): Promise<any[]> {
  const url = `https://toncenter.com/api/v3/transactions?account=${TON_DEPOSIT_WALLET}&limit=100&sort=desc`;
  const resp = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    console.warn(`⚠️ TON Center v3 API returned ${resp.status}`);
    return [];
  }
  const data = (await resp.json()) as any;
  return Array.isArray(data.transactions) ? data.transactions : [];
}
