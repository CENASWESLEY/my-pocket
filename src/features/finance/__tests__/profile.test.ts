import assert from "node:assert/strict";
import test from "node:test";
import { isUserProfile, MAX_AVATAR_LENGTH } from "@/features/settings/services/profile";
import { isFinanceState } from "../services/repository";
import { createEmptyState } from "../data/demo";

test("profile edits survive JSON backup round trips without altering finance records or rejecting old backups", () => {
  const state = createEmptyState();
  assert.ok(isFinanceState(state));
  const next = { ...state, profile: { name: "Mark", avatar: "data:image/jpeg;base64,YWJj" } };
  const restored = JSON.parse(JSON.stringify(next));
  assert.ok(isFinanceState(restored));
  assert.deepEqual(restored.profile, next.profile);
  assert.deepEqual(restored.transactions, state.transactions);
  assert.equal(restored.openingBalance, state.openingBalance);
});
test("profile backups reject remote, executable, oversized images and invalid names", () => {
  for (const profile of [
    { name: "" },
    { name: " " },
    { name: "x".repeat(81) },
    { name: "Mark", avatar: "https://example.com/photo.jpg" },
    { name: "Mark", avatar: "data:image/svg+xml;base64,YWJj" },
    { name: "Mark", avatar: "data:image/jpeg;base64," + "A".repeat(MAX_AVATAR_LENGTH) },
  ]) {
    assert.equal(isUserProfile(profile), false);
    assert.equal(isFinanceState({ ...createEmptyState(), profile }), false);
  }
});
