"use client";

/**
 * Lazy, browser-only wrapper around `@zama-fhe/relayer-sdk`.
 *
 * The SDK ships WASM, IndexedDB, and Web Worker code that cannot run
 * during SSR. We therefore load it dynamically the first time a client
 * component asks for the instance.
 */

import type { Address } from "viem";
import { bytesToHex } from "viem";

let instancePromise: Promise<any> | null = null;
let instanceWindow: any = null;

async function loadInstance() {
  // Dynamic import keeps WASM out of the SSR bundle.
  const sdk = await import("@zama-fhe/relayer-sdk/web");
  await sdk.initSDK();
  // SepoliaConfig already contains the relayer URL and the network preset.
  // We inject the active EIP-1193 provider when present, or fall back to a
  // public RPC URL so warmup still succeeds before the user connects.
  const eth = (window as any).ethereum;
  const network =
    eth ??
    process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ??
    "https://ethereum-sepolia-rpc.publicnode.com";
  const config = { ...sdk.SepoliaConfig, network };
  const instance = await sdk.createInstance(config);
  instanceWindow = instance;
  return instance;
}

export function getZamaInstance() {
  if (!instancePromise) instancePromise = loadInstance();
  return instancePromise;
}

export type EncryptedInput = { handle: `0x${string}`; inputProof: `0x${string}` };

/** Encrypt a single u64 value as `externalEuint64 + bytes inputProof`. */
export async function encryptUint64ForContract(
  contractAddress: Address,
  userAddress: Address,
  value: bigint,
): Promise<EncryptedInput> {
  const instance = await getZamaInstance();
  const buffer = instance.createEncryptedInput(contractAddress, userAddress);
  buffer.add64(value);
  const result = await buffer.encrypt();
  return {
    handle: bytesToHex(result.handles[0]) as `0x${string}`,
    inputProof: bytesToHex(result.inputProof) as `0x${string}`,
  };
}

export type HandlePair = { handle: string; contractAddress: Address };

/**
 * Sign an EIP-712 user-decrypt request and ask the relayer to return
 * cleartext for the supplied handles. `signTypedDataAsync` is the viem
 * wagmi action signature.
 */
export async function userDecryptHandles(args: {
  handles: HandlePair[];
  signTypedDataAsync: (params: {
    domain: any;
    types: any;
    primaryType: string;
    message: any;
  }) => Promise<`0x${string}`>;
  signerAddress: Address;
  durationDays?: number;
}): Promise<Record<string, bigint | boolean | string>> {
  const instance = await getZamaInstance();
  const { handles, signTypedDataAsync, signerAddress, durationDays = 7 } = args;
  const keypair = instance.generateKeypair();
  const handleContractPairs = handles.map((h) => ({
    handle: h.handle,
    contractAddress: h.contractAddress,
  }));
  const startTimeStamp = Math.floor(Date.now() / 1000);
  const contractAddresses = Array.from(new Set(handles.map((h) => h.contractAddress)));

  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimeStamp,
    durationDays,
  );

  // viem's signTypedData expects only the primary type's struct in `types`,
  // not EIP712Domain (it gets injected automatically).
  const types = {
    UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification,
  };
  const signature = await signTypedDataAsync({
    domain: eip712.domain,
    types,
    primaryType: "UserDecryptRequestVerification",
    message: eip712.message,
  });

  try {
    const result = await instance.userDecrypt(
      handleContractPairs,
      keypair.privateKey,
      keypair.publicKey,
      signature.replace(/^0x/, ""),
      contractAddresses,
      signerAddress,
      startTimeStamp,
      durationDays,
    );
    return result as Record<string, bigint | boolean | string>;
  } catch (err) {
    // The SDK wraps relayer 4xx into Error.cause = { responseJson: { error: { label, message } } }.
    // Surface the relayer's own label (e.g. "not_ready_for_decryption" vs
    // "not_allowed_on_host_acl") so the caller can retry with intent and
    // the user sees a precise message instead of a generic "extra beat" line.
    const cause: any = (err as any)?.cause;
    const relayerLabel = cause?.responseJson?.error?.label;
    const relayerMessage = cause?.responseJson?.error?.message;
    if (relayerLabel) {
      // eslint-disable-next-line no-console
      console.warn(
        "[zama userDecrypt] relayer rejected:",
        relayerLabel,
        relayerMessage ?? "",
        { handles: handleContractPairs.map((h) => h.handle), signerAddress },
      );
      const e2 = new Error(`${relayerLabel}: ${relayerMessage ?? ""}`.trim());
      (e2 as any).label = relayerLabel;
      (e2 as any).cause = cause;
      throw e2;
    }
    throw err;
  }
}

export type PublicDecryptOutput = {
  clearValues: Record<string, bigint | boolean | string>;
  abiEncodedClearValues: `0x${string}`;
  decryptionProof: `0x${string}`;
};

/** Public-decrypt a list of `makePubliclyDecryptable`'d handles. */
export async function publicDecryptHandles(handles: string[]): Promise<PublicDecryptOutput> {
  const instance = await getZamaInstance();
  const result = await instance.publicDecrypt(handles);
  return {
    clearValues: result.clearValues as Record<string, bigint | boolean | string>,
    abiEncodedClearValues: result.abiEncodedClearValues as `0x${string}`,
    decryptionProof: result.decryptionProof as `0x${string}`,
  };
}

/** Quick health probe used by the providers warmup. */
export function isZamaReady() {
  return Boolean(instanceWindow);
}
