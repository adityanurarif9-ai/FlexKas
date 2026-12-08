import test from "node:test";
import assert from "node:assert/strict";
import {
  TEAM_ROSTER,
  validateReplacement,
} from "../server/auth/account-roster.js";

const strong = "RahasiaTim2026!";
const payload = () => ({
  accounts: TEAM_ROSTER.map((row) => ({
    member_key: row.member_key,
    email: row.email,
    password: strong,
  })),
});

test("roster is exactly one admin and four viewers", () => {
  assert.equal(TEAM_ROSTER.length, 5);
  assert.equal(TEAM_ROSTER.filter((row) => row.access_role === "admin").length, 1);
  assert.equal(
    TEAM_ROSTER.find((row) => row.access_role === "admin").member_key,
    "fakhri",
  );
  assert.equal(TEAM_ROSTER.find((row) => row.member_key === "fakhri").display_role, "Bendahara");
});

test("valid payload yields the roster in order", () => {
  const accounts = validateReplacement(payload());
  assert.deepEqual(
    accounts.map((row) => row.member_key),
    TEAM_ROSTER.map((row) => row.member_key),
  );
  assert.ok(accounts.every((row) => row.password === strong));
});

test("password policy is not weakened: short or unfilled passwords abort", () => {
  for (const password of ["", "pendek", "FILL_LOCALLY", "a".repeat(11)]) {
    const input = payload();
    input.accounts[0].password = password;
    assert.throws(() => validateReplacement(input), /Password fakhri/);
  }
});

test("password is never echoed in validation errors", () => {
  const input = payload();
  input.accounts[2].password = "pendek-rahasia";
  try {
    validateReplacement(input);
    assert.fail("harus gagal");
  } catch (error) {
    assert.equal(error.message.includes("pendek-rahasia"), false);
  }
});

test("wrong email, unknown, duplicate or missing members abort", () => {
  const wrongEmail = payload();
  wrongEmail.accounts[1].email = "adit@gmail.com";
  assert.throws(() => validateReplacement(wrongEmail), /Email adit/);

  const unknown = payload();
  unknown.accounts[4].member_key = "unknown";
  assert.throws(() => validateReplacement(unknown), /member_key tidak dikenal/);

  const duplicate = payload();
  duplicate.accounts[3].member_key = "adit";
  assert.throws(() => validateReplacement(duplicate), /member_key ganda/);

  const missing = payload();
  missing.accounts.pop();
  assert.throws(() => validateReplacement(missing), /tepat 5 akun/);
});

test("display labels come from the shared team roster, not from access role", () => {
  const byKey = Object.fromEntries(TEAM_ROSTER.map((row) => [row.member_key, row]));
  assert.equal(byKey.fakhri.display_role, "Bendahara");
  assert.equal(byKey.adit.display_role, "Leader");
  assert.equal(byKey.rainer.display_role, "Wakil Leader");
  assert.equal(byKey.kiandra.display_role, "Keamanan");
  assert.equal(byKey.bima.display_role, "Kreatif");
});

test("credential file is excluded from Git and from the Docker build context", async () => {
  const { readFile } = await import("node:fs/promises");
  const gitignore = await readFile(new URL("../.gitignore", import.meta.url), "utf8");
  const dockerignore = await readFile(new URL("../.dockerignore", import.meta.url), "utf8");
  assert.match(gitignore, /^\.local-data\/$/m);
  assert.match(dockerignore, /^\.local-data$/m);
});

test("replacement script never writes or prints a password", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("../scripts/replace-accounts.mjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /writeFile|appendFile|stdout\.write/);
  assert.doesNotMatch(source, /console\.log\([^)]*password/i);
  assert.match(source, /withTransaction/);
  assert.match(source, /hashPassword/);
});