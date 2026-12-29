"""2026 estimated annual vehicle registration / personal property tax per gas car.

Assumes a ~$35,000 passenger vehicle (representative new/recent sedan or mid-size SUV)
and includes state registration fees, TIF/wheel fees, and recurring ad-valorem /
personal property / excise / RTA taxes where charged annually.

Examples:
  - California (CA): ~$69 reg + ~$180 TIF + 0.65% VLF = $533/yr
  - Texas (TX):      ~$50.75 state + county fee + $7.50 inspection replacement = $80/yr
"""

from __future__ import annotations

ANNUAL_REG_FEE_BY_STATE_2026: dict[str, int] = {
    "US": 225,  # U.S. national benchmark average
    "AZ": 455,  # VLT (2.8% of 60% MSRP depreciated) + base reg
    "CA": 533,  # Base reg + TIF + 0.65% VLF
    "CO": 420,  # Specific Ownership Tax + base reg
    "DC": 155,  # Annual weight-based passenger reg
    "FL": 46,   # Weight-based annual reg (no ad valorem)
    "GA": 20,   # Annual tag fee (TAVT paid once at purchase)
    "IL": 151,  # Flat annual passenger vehicle reg
    "IN": 360,  # Vehicle Excise Tax + base reg
    "MA": 435,  # $25/$1k motor vehicle excise + annualized reg
    "MD": 111,  # Updated 2024–2026 passenger reg + surcharge
    "MI": 205,  # MSRP-based annual registration tax
    "MN": 350,  # 1.575% depreciated base value tax + filing
    "MO": 385,  # Personal property tax + base reg
    "NC": 320,  # Tag & Tax Together ($38.75 reg + local property tax)
    "NV": 400,  # Governmental Services Tax + base reg
    "NY": 85,   # Weight-based reg + local county fee (annualized)
    "OH": 56,   # Base $31 + permissive local fees
    "OR": 76,   # Biennial passenger reg annualized
    "PA": 45,   # Flat annual passenger vehicle reg
    "TN": 80,   # State $29 + local wheel tax avg
    "TX": 80,   # State $50.75 + county fee + $7.50 safety replacement
    "UT": 155,  # Uniform age-based fee + base reg
    "VA": 520,  # Personal property tax (net of PPTRA relief) + reg
    "WA": 430,  # Base/weight + Sound Transit RTA (1.1%) in Seattle metro
    "WI": 110,  # Base $85 + local wheel tax avg
}


def get_annual_reg_fee(state_code: str) -> int:
    """Return 2026 annual vehicle registration / property tax estimate for a state."""
    return ANNUAL_REG_FEE_BY_STATE_2026.get(state_code.upper(), ANNUAL_REG_FEE_BY_STATE_2026["US"])
