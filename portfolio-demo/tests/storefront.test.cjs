"use strict";

const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { extname, resolve, sep } = require("node:path");
const { chromium } = require("playwright");

const ROOT = resolve(__dirname, "..");
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
};
let browser, server, origin;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const name = new URL(request.url, "http://localhost").pathname;
      const file = resolve(ROOT, "." + (name === "/" ? "/index.html" : name));
      if (!file.startsWith(ROOT + sep)) {
        response.writeHead(403).end();
        return;
      }
      const bytes = await readFile(file);
      response.writeHead(200, {
        "content-type": CONTENT_TYPES[extname(file)] || "application/octet-stream",
      });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_BROWSER_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE }
      : {}),
  });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((done) => server.close(done));
});

async function withPage(viewport, run) {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // This demo has no external integration. Never send test data off localhost.
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin ? route.continue() : route.abort();
    });
    await page.goto(origin);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("estore-demo-v2")));
const go = async (page, route, heading) => {
  await page.locator('a[data-route="' + route + '"]').click();
  await page.getByRole("heading", { level: 1, name: heading }).waitFor();
};

test("catalog renders 22 products, local photos, category/search/sorting", () =>
  withPage(desktop, async (page) => {
    await go(page, "products", "Discover electronics");
    assert.equal(await page.locator(".product").count(), 22);
    assert.equal(await page.locator("#product-count").textContent(), "22 products");
    const photos = await page.locator(".product-photo").evaluateAll(
      (images) => images.map((img) => img.getAttribute("src"))
    );
    assert.equal(new Set(photos).size, 22);
    for (const photo of photos) {
      const response = await page.request.get(origin + "/" + photo);
      assert.equal(response.status(), 200, photo);
      const bytes = await response.body();
      assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
      assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
    }
    await page.getByLabel("Category", { exact: true }).selectOption("Mobiles");
    assert.equal(await page.locator(".product").count(), 6);
    await page.getByLabel("Sort products").selectOption("low");
    const ids = await page.locator(".product").evaluateAll((cards) => cards.map(
      (el) => Number(el.dataset.product)
    ));
    const catalog = (await state(page)).products;
    const prices = ids.map((id) => catalog.find((p) => p.id === id).price);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    await page.getByLabel("Search products").fill("iPhone 13 Pro");
    assert.equal(await page.locator(".product").count(), 1);
    await page.getByLabel("Search products").fill("no such product xyz");
    await page.getByRole("heading", { name: "No matching products" }).waitFor();
  })
);

test("wishlist, details, sample checkout, inventory and history survive reload", () =>
  withPage(desktop, async (page) => {
    await go(page, "products", "Discover electronics");
    const first = page.locator('.product[data-product="1"]');
    await first.getByRole("button", { name: "Save iPhone 13 Pro" }).click();
    assert.deepEqual((await state(page)).wishlist, [1]);
    await go(page, "saved", "Your saved tech");
    assert.equal(await page.locator(".product").count(), 1);
    await page.reload();
    await page.getByRole("heading", { level: 1, name: "Your saved tech" }).waitFor();
    await page.getByRole("button", { name: "View iPhone 13 Pro details" }).click();
    await page.getByRole("dialog", { name: "Product details" }).waitFor();
    await page.getByRole("button", { name: "Yes", exact: true }).click();
    assert.equal((await state(page)).feedback[1], "yes");
    await page.getByRole("button", { name: "Close product details" }).click();
    await page.locator('.product[data-product="1"] [data-action="add"]').click();
    assert.equal(await page.locator("#cart-count").innerText(), "1");
    await go(page, "cart", "Your cart");
    await page.getByLabel("Sample customer").selectOption("2");
    await page.getByRole("button", { name: "Increase iPhone 13 Pro" }).click();
    assert.equal(await page.getByLabel("Sample customer").inputValue(), "2");
    assert.equal(await page.locator("#cart-count").innerText(), "2");
    const beforeOrder = await state(page);
    const product = beforeOrder.products.find((p) => p.id === 1);
    await page.getByRole("button", { name: "Place demo order" }).click();
    await page.getByRole("heading", { level: 1, name: "Order history" }).waitFor();
    await page.getByRole("heading", { name: "Order #1001" }).waitFor();
    const placed = await state(page);
    assert.equal(placed.orders.length, 1);
    assert.equal(placed.orders[0].customer, 2);
    assert.equal(placed.orders[0].total, product.price * 2);
    assert.equal(placed.products.find((p) => p.id === 1).stock, product.stock - 2);
    assert.deepEqual(placed.cart, {});
    await page.reload();
    await page.getByRole("heading", { name: "Order #1001" }).waitFor();
    assert.equal((await state(page)).orders.length, 1);
    await page.getByRole("button", { name: "Reset demo data" }).click();
    await page.locator("#confirm-dialog").getByRole("button", { name: "Reset", exact: true }).click();
    await page.getByRole("heading", { name: "No demo orders yet" }).waitFor();
    assert.deepEqual((await state(page)).orders, []);
    assert.deepEqual((await state(page)).wishlist, []);
    assert.equal((await state(page)).products.find((p) => p.id === 1).stock, product.stock);
  })
);

test("mobile navigation and responsive layout work with isolated data", () =>
  withPage(mobile, async (page) => {
    await page.getByRole("button", { name: "Open navigation" }).click();
    assert.equal(await page.getByRole("button", { name: "Open navigation" }).getAttribute("aria-expanded"), "true");
    await go(page, "products", "Discover electronics");
    assert.equal(await page.getByRole("button", { name: "Open navigation" }).getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator(".product").count(), 22);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole("button", { name: "Open navigation" }).click();
    await go(page, "customers", "Demo customers");
    assert.equal(await page.locator(".customer").count(), 3);
    await page.getByRole("button", { name: "Add sample customer" }).click();
    assert.equal(await page.locator(".customer").count(), 4);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  })
);
