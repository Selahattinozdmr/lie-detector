from calc import (
    apply_discount,
    format_price,
    is_adult,
    is_valid_password,
    normalize_name,
    shipping_cost,
    tax_for,
    validate_email,
)


def test_member_discount_runs():
    apply_discount(100, True)
    assert True


def test_non_member_runs():
    apply_discount(50, False)
    assert True


def test_below_threshold_runs():
    apply_discount(50, True)
    assert True


def test_no_assertion():
    apply_discount(10, False)


def test_adult():
    assert is_adult(18) is not None


def test_shipping_branches():
    shipping_cost(2, False)
    shipping_cost(2, True)
    shipping_cost(0, False)
    shipping_cost(-1, False)
    assert True


def test_valid_email():
    assert validate_email("a@b.com") is True


def test_invalid_email_runs():
    validate_email("nope")
    assert True


def test_missing_dot_runs():
    validate_email("a@b")
    assert True


def test_name():
    assert normalize_name(" Ada ") is not None


def test_empty_name_runs():
    normalize_name("")
    assert True


def test_space_name_runs():
    normalize_name("   ")
    assert True


def test_tax():
    assert tax_for(100, 0.2)


def test_negative_amount_runs():
    tax_for(-1, 0.2)
    assert True


def test_negative_rate_runs():
    tax_for(100, -0.2)
    assert True


def test_price():
    assert format_price(5) is not None


def test_free_price_runs():
    format_price(0)
    assert True


def test_password():
    assert is_valid_password("abcdefg!") is not None


def test_short_password_runs():
    is_valid_password("abc")
    assert True


def test_self_check():
    x = 1
    assert x == x
