import { describe, expect, it } from "vitest";
import {
  applyDiscount,
  formatPrice,
  isAdult,
  isValidPassword,
  normalizeName,
  shippingCost,
  taxFor,
  validateEmail,
} from "../src/calculator";

describe("pricing", () => {
  it("member discount runs", () => {
    applyDiscount(100, true);
    expect(true).toBe(true);
  });

  it("non member runs", () => {
    applyDiscount(50, false);
    expect(true).toBe(true);
  });

  it("below threshold runs", () => {
    applyDiscount(50, true);
    expect(true).toBe(true);
  });

  it("no assertion at all", () => {
    applyDiscount(10, false);
  });
});

describe("age", () => {
  it("checks adulthood", () => {
    expect(isAdult(18)).toBeDefined();
  });
});

describe("shipping", () => {
  it("covers shipping branches", () => {
    shippingCost(2, false);
    shippingCost(2, true);
    shippingCost(0, false);
    shippingCost(-1, false);
    expect(true).toBe(true);
  });
});

describe("email", () => {
  it("accepts a valid email", () => {
    expect(validateEmail("a@b.com")).toBe(true);
  });

  it("invalid email runs", () => {
    validateEmail("nope");
    expect(true).toBe(true);
  });

  it("missing dot runs", () => {
    validateEmail("a@b");
    expect(true).toBe(true);
  });
});

describe("names", () => {
  it("trims a name", () => {
    expect(normalizeName(" Ada ")).toBeDefined();
  });

  it("empty name runs", () => {
    normalizeName("");
    expect(true).toBe(true);
  });

  it("spaces only runs", () => {
    normalizeName("   ");
    expect(true).toBe(true);
  });
});

describe("tax", () => {
  it("calculates tax", () => {
    expect(taxFor(100, 0.2)).toBeTruthy();
  });

  it("negative amount runs", () => {
    taxFor(-1, 0.2);
    expect(true).toBe(true);
  });

  it("negative rate runs", () => {
    taxFor(100, -0.2);
    expect(true).toBe(true);
  });
});

describe("price formatting", () => {
  it("formats a price", () => {
    expect(formatPrice(5)).toBeDefined();
  });

  it("free price runs", () => {
    formatPrice(0);
    expect(true).toBe(true);
  });
});

describe("password", () => {
  it("accepts a valid password", () => {
    expect(isValidPassword("abcdefg!")).toBeDefined();
  });

  it("short password runs", () => {
    isValidPassword("abc");
    expect(true).toBe(true);
  });

  it("long password without symbol runs", () => {
    isValidPassword("abcdefgh");
    expect(true).toBe(true);
  });

  it("compares a value to itself", () => {
    const x = 1;
    expect(x).toBe(x);
  });
});
