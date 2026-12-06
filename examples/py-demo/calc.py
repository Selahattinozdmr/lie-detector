def apply_discount(total, member):
    if member and total >= 100:
        return total * 0.9
    return total


def is_adult(age):
    return age >= 18


def shipping_cost(weight, express):
    if weight <= 0:
        return 0
    base = weight * 2
    return base + 5 if express else base


def validate_email(email):
    return "@" in email and "." in email


def normalize_name(name):
    trimmed = name.strip()
    if not trimmed:
        return "anonymous"
    return trimmed.lower()


def tax_for(amount, rate):
    if amount < 0 or rate < 0:
        return 0
    return amount * rate


def format_price(amount):
    if amount == 0:
        return "free"
    return f"${amount:.2f}"


def is_valid_password(password):
    if len(password) < 8:
        return False
    return "!" in password or "?" in password
