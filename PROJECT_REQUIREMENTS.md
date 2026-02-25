# Project Requirements: Convergent Business Simulation

## 1. Overview
Build a single-player, turn-based startup simulation game inspired by MIT CleanStart. Each turn represents one business quarter. Players input decisions, advance the turn, and review updated financial and operational outcomes. The scope represents one complete vertical slice: decisions in, model executes server-side, results displayed.

## 2. Tech Stack
- **Frontend / Fullstack Framework**: Next.js
- **Backend / Database / Auth**: Supabase

## 3. Core Requirements

1. **Authentication and Session Persistence**:
   - Email and password login via Supabase.
   - Game state must be persisted server-side and survive a full page reload.

2. **Quarterly Decision Panel**:
   - The player sets four inputs per turn:
     - Unit price
     - New engineers to hire
     - New sales staff to hire
     - Salary as a percentage of industry average (default 100)

3. **Advance Turn Execution**:
   - A single action submits decisions (e.g., `POST /advance`).
   - The simulation model MUST run server-side.
   - The resulting game state is persisted in Supabase and the updated output is displayed.
   - Clients must **not** compute simulation outcomes.

4. **Dashboard**:
   - After each turn, display:
     - Cash on hand
     - Revenue
     - Net income
     - Headcount by role
     - Current quarter
   - Provide a chart or table displaying the history of the last 4 quarters.

5. **Office Visualization**:
   - A visual representation of the startup that updates each turn.
   - Desks should fill as headcount grows, and empty capacity/desks must remain visible as placeholders.
   - Engineering and Sales staff must be visually distinct.

6. **Win / Lose States**:
   - **Lose State**: The game ends if Cash reaches $0.
   - **Win State**: Reaching Year 10 (Quarter 40) with positive Cash triggers a win state, showing cumulative profit.

## 4. Simulation Model & Formulas

The internal game economy uses the following formulas. Note: `new_hires` = `new_engineers + new_sales_staff`.

### Initial State (Turn 0 / Start of Game)
- **Cash**: $1,000,000
- **Engineers**: 4
- **Sales Staff**: 2
- **Product Quality**: 50 (scale: 0 to 100)
- **Competitors**: 2 (fixed)

### Per Quarter Calculations (Server-side)
- **Industry Average Salary**: $30,000 / quarter
- **Salary Cost / Person**: `(salary_pct / 100) * 30,000`
- **Product Quality**: `quality = Math.min(...)` where `quality += engineers * 0.5` (capped at 100)
- **Market Demand**: `demand = Math.max(...)` where `demand = (quality * 10) - (price * 0.0001)` (floor: 0)
- **Units Sold**: `units = Math.floor(demand * (sales_staff * 0.5))` (must be an integer)
- **Revenue**: `revenue = price * units`
- **Total Payroll**: `total_payroll = salary_cost * (engineers + sales_staff)`
- **Net Income**: `net_income = revenue - total_payroll`
- **New Hire Cost**: `new_hire_cost = new_hires * 5,000` (one-time fee per new employee, deducted from cash)
- **End of Quarter Cash**: `cash_end_of_quarter = cash + net_income - new_hire_cost`

## 5. Evaluation Criteria
- **Frontend Usability**: Functional UI that clearly communicates game state and results. Judgment over polish.
- **API Design**: Coherent endpoints (`POST /advance`). Must be server-authoritative and immediately understandable.
- **Data Model**: Supabase database schema correctly tracks user sessions, game instances, and quarter-by-quarter history.
- **Code Quality & Tradeoffs**: Code must be readable, structured logically, with any descoping decisions explicitly documented in the README.

## 6. Deliverables
- Source code in standard Next.js directory layout.
- Clean README with setup instructions (under 5 commands), descoping details, and known issues.
