import assert from "node:assert/strict";
import test from "node:test";
import { detectContractAddress } from "../src/address.js";

test("detects an EVM contract address inside a message", () => {
  const address = "0x94fef3763ed87051267dcd7ffc5df416b6c03a7e";
  assert.deepEqual(detectContractAddress(`CA: ${address}`), { address, kind: "evm" });
});

test("detects a Solana contract address", () => {
  const address = "4ffcDt7tZrqnthdBoY38CAqcs6pFHqXVbnFDUGV8pump";
  assert.deepEqual(detectContractAddress(address), { address, kind: "solana" });
});

test("rejects normal prose", () => {
  assert.equal(detectContractAddress("send this to all groups"), null);
});
