const EVM_ADDRESS = /(?<![a-fA-F0-9])0x[a-fA-F0-9]{40}(?![a-fA-F0-9])/;
const SOLANA_ADDRESS = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/;

export type AddressKind = "evm" | "solana";

export interface DetectedAddress {
  address: string;
  kind: AddressKind;
}

export function detectContractAddress(text: string): DetectedAddress | null {
  const evm = text.match(EVM_ADDRESS)?.[0];
  if (evm) return { address: evm, kind: "evm" };

  const solana = text.match(SOLANA_ADDRESS)?.[0];
  if (solana) return { address: solana, kind: "solana" };

  return null;
}
