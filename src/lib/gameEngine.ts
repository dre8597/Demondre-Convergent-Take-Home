export type GameState = {
  cash: number;
  engineers: number;
  sales_staff: number;
  quality: number;
};

export type Decisions = {
  price: number;
  new_engineers: number;
  new_sales_staff: number;
  salary_pct: number;
};

export type QuarterResult = {
  revenue: number;
  net_income: number;
  total_payroll: number;
  new_hire_cost: number;
  units_sold: number;
};

const INDUSTRY_AVG_SALARY = 30000;
const HIRE_COST = 5000;

export function simulateQuarter(
  prevState: GameState,
  decisions: Decisions
): { nextState: GameState; results: QuarterResult } {
  const { price, new_engineers, new_sales_staff, salary_pct } = decisions;

  // New Headcount
  const engineers = prevState.engineers + new_engineers;
  const sales_staff = prevState.sales_staff + new_sales_staff;
  const new_hires = new_engineers + new_sales_staff;
  
  // Quality Caps at 100
  const quality = Math.min(100, prevState.quality + engineers * 0.5);
  
  // Market Demand & Sales
  const demand = Math.max(0, (quality * 10) - (price * 0.0001));
  const units_sold = Math.floor(demand * (sales_staff * 0.5));
  const revenue = price * units_sold;
  
  // Costs
  const salary_cost_per_person = (salary_pct / 100) * INDUSTRY_AVG_SALARY;
  const total_payroll = salary_cost_per_person * (engineers + sales_staff);
  const new_hire_cost = new_hires * HIRE_COST;
  
  const net_income = revenue - total_payroll;
  const cash_end_of_quarter = prevState.cash + net_income - new_hire_cost;

  return {
    nextState: {
      cash: cash_end_of_quarter,
      engineers,
      sales_staff,
      quality,
    },
    results: {
      revenue,
      net_income,
      total_payroll,
      new_hire_cost,
      units_sold
    }
  };
}
