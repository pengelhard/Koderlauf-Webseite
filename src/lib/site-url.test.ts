import assert from "node:assert/strict";
import test from "node:test";
import { getBuildSiteUrl, getBuildTarget, getSiteUrlFromHost, hostFromHeaders } from "./site-url.ts";

function headerMap(values: Record<string, string | null>) {
  return {
    get(name: string) {
      return values[name.toLowerCase()] ?? null;
    },
  };
}

test("Testdomain-Host schlägt vercel.app x-forwarded-host", () => {
  const host = hostFromHeaders(
    headerMap({
      host: "test.koderlauf.de",
      "x-forwarded-host": "koderlauf-git-main-example.vercel.app",
    }),
  );
  assert.equal(host, "test.koderlauf.de");
  assert.equal(getSiteUrlFromHost(host), "https://test.koderlauf.de");
});

test("Production-Host bleibt koderlauf.de", () => {
  assert.equal(getSiteUrlFromHost("koderlauf.de"), "https://koderlauf.de");
  assert.equal(getSiteUrlFromHost("www.koderlauf.de"), "https://koderlauf.de");
});

test("Build-Ziel: production-Branch und Vercel-Production sind koderlauf.de", () => {
  assert.equal(getBuildTarget({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "production" }), "production");
  assert.equal(getBuildSiteUrl({ VERCEL_ENV: "production" }), "https://koderlauf.de");
});

test("Build-Ziel: main-Branch ist test.koderlauf.de", () => {
  assert.equal(getBuildTarget({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "main" }), "test");
  assert.equal(getBuildSiteUrl({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "main" }), "https://test.koderlauf.de");
  assert.equal(getBuildTarget({ NEXT_PUBLIC_SITE_URL: "https://test.koderlauf.de/" }), "test");
});

test("Build-Ziel: Feature-Branches und lokal verhalten sich wie Production", () => {
  assert.equal(getBuildTarget({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "feat/x" }), "production");
  assert.equal(getBuildTarget({}), "production");
});
