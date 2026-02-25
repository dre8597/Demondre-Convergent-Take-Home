# Convergent Simulation Game

A zero-to-one implementation of a corporate business simulation game built with **Next.js 14**, **React 18**, **Supabase SSR**, **Zod**, and **Tailwind CSS**.

## Overview

The Convergent Simulation Game puts the player in the seat of a corporate executive. The player starts with $1,000,000 in cash and a handful of staff. Over the course of 40 turns (10 years), the player must balance engineering, sales, unit pricing, and salaries to survive. If cash drops to zero, the company goes bankrupt and the player loses. If the player survives all 40 quarters, they win.

## Tech Stack & Architecture

This project strictly adheres to modern architectural patterns to ensure scalability, type-safety, and maintainability:

- **Framework**: Next.js 14 using the App Router (`app/`) for optimized server-rendered components and API compilation.
- **Data & Auth**: Supabase SSR (Server-Side Rendering) ensures that user sessions and game states are safely tracked and queried securely via Postgres RLS.
- **Validation Boundary**: Zod acts as a strict typing boundary on API endpoints to guarantee sanitized and compliant inputs from the client.
- **Styling**: Tailwind CSS for rapid, scalable UI construction.

### Architectural Decisions

1. **Modular Game Engine**:
   The business logic (`src/lib/gameEngine.ts`) is fully decoupled from the Next.js API routes and React components. This separation of concerns means the simulation rules can be heavily unit-tested and modified without accidentally breaking UI layer state.
   
2. **Server-Authoritative Game State**:
   To prevent cheating (e.g., arbitrarily editing balance in the browser), all quarterly advancements are processed server-side via `/api/advance`. The client submits decisions (Price, Hires, Salaries), which are parsed strictly with `Zod`. The server fetches the true current state from the database, applies the game engine logic, updates the database, and returns the newly computed state to the client.

3. **Component-Driven UI Design**:
   The user interface is broken down into highly readable and focused components (`Dashboard.tsx`, `DecisionPanel.tsx`, `OfficeView.tsx`). The main `page.tsx` acts as the orchestrator, passing data and callbacks down into the subcomponents.

## Setup Instructions

### Prerequisites
- Node.js (v18 or higher recommended)
- A Supabase account (or local Supabase setup)

### 1. Clone the Repository & Install Dependencies
```bash
npm install
# or
yarn install
# or
pnpm install
```

### 2. Environment Variables
Create a `.env.local` file in the root of the project to connect to your Supabase instance:
```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Database Schema
Ensure your Supabase project contains the appropriate schema to handle authentication and game tracking. The project leverages two core custom tables:
- `games`: Tracks active game sessions bound to a `user_id`, handling the overall status (`active`, `won`, `lost`).
- `game_turns`: A historical ledger containing the specific quarterly snapshots of a certain Game ID (Tracking `cash`, `engineers`, `revenue`, `quality`, etc.).

### 4. Running the Development Server
```bash
npm run dev
```
Navigate to [http://localhost:3000](http://localhost:3000). You will be prompted to log in or create an account before playing.

## Development & Testing

### Linting
To check for standard code convention violations (configured automatically in `eslint-config-next`):
```bash
npm run lint
```

### Build Verification
Before deploying, confirm that all typings and pages compile cleanly:
```bash
npm run build
```

The game's robust typing ensures that changes in component signatures or API returns are natively checked by TypeScript, minimizing the possibility of runtime layout shifts or invalid object errors.