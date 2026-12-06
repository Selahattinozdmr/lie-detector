export function applyDiscount(total: number, member: boolean): number {
  if (member && total >= 100) {
    return total * 0.9;
  }
  return total;
}

export function isAdult(age: number): boolean {
  return age >= 18;
}

export function shippingCost(weight: number, express: boolean): number {
  if (weight <= 0) {
    return 0;
  }
  const base = weight * 2;
  return express ? base + 5 : base;
}

export function validateEmail(email: string): boolean {
  return email.includes("@") && email.includes(".");
}

export function normalizeName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return "anonymous";
  }
  return trimmed.toLowerCase();
}

export function taxFor(amount: number, rate: number): number {
  if (amount < 0 || rate < 0) {
    return 0;
  }
  return amount * rate;
}

export function formatPrice(amount: number): string {
  if (amount === 0) {
    return "free";
  }
  return "$" + amount.toFixed(2);
}

export function isValidPassword(password: string): boolean {
  if (password.length < 8) {
    return false;
  }
  return password.includes("!") || password.includes("?");
}
