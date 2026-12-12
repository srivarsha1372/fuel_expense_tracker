# FuelLog — Project Instructions

## 1. Project Overview

FuelLog is a motorcycle fuel and expense tracking Progressive Web Application.

The application is primarily designed for iPhone users and developed on Windows.

The application must support:
- Fuel tracking.
- Mileage calculations.
- Motorcycle expense tracking.
- Maintenance history.
- Financial analytics.
- Cloud synchronization.
- Offline data entry.
- Multiple motorcycles in the future.

Default locale: India.

Currency: INR (₹).

Distance: Kilometres.

Fuel volume: Litres.

## 2. Technology Stack

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- React Router
- TanStack Query
- React Hook Form
- Zod
- Recharts
- Lucide React

Backend:
- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Row Level Security
- Supabase Storage

PWA:
- vite-plugin-pwa
- Service Workers
- IndexedDB
- Dexie.js

Deployment:
- GitHub
- Vercel

## 3. Architecture Rules

1. Use feature-based architecture.
2. Keep UI, business logic and database services separate.
3. Use TypeScript strict mode.
4. Avoid unnecessary dependencies.
5. Create reusable components.
6. Never hardcode production database credentials.
7. Never expose Supabase service-role keys in frontend code.
8. Use Supabase RLS for all user-owned records.
9. Keep database migrations version-controlled.
10. Do not duplicate business logic across components.

## 4. Business Logic

Fuel expenditure:

total_amount = fuel_quantity * price_per_litre

Mileage:

Use the full-tank-to-full-tank calculation method.

distance = current_full_tank_odometer - previous_full_tank_odometer

fuel_consumed = sum of fuel purchased between the two full-tank readings, including the current full-tank refill.

mileage = distance / fuel_consumed

Do not report confirmed mileage when insufficient full-tank records exist.

Cost per kilometre:

total relevant expense / total distance travelled.

Clearly distinguish estimated and confirmed mileage.

## 5. Database Rules

Use PostgreSQL numeric types for financial and measurement values.

Use UUID primary keys.

All user-owned records must have user_id.

All database tables containing user data must have RLS enabled.

Prevent cross-user data access.

Use database migrations for schema changes.

Validate ownership of related motorcycle records.

## 6. UI/UX Requirements

Design mobile-first.

Prioritize iPhone Safari.

Use a clean, modern, minimal interface.

Support dark and light themes.

Use consistent spacing, typography and reusable design tokens.

Keep primary actions accessible with one-handed use.

Fuel entry should require minimal interaction.

Use responsive charts and tables.

Avoid unnecessary animations.

Provide loading, empty, error and offline states.

## 7. Offline Requirements

Cache the application shell.

Store offline-created records in IndexedDB.

Queue pending database mutations.

Synchronize when connectivity returns.

Prevent duplicate submissions.

Do not silently discard failed synchronization attempts.

Show synchronization status to the user.

## 8. Development Workflow

Work incrementally.

Before implementing a feature:
1. Inspect the existing architecture.
2. Identify affected files.
3. Explain the proposed implementation briefly.
4. Implement the feature.
5. Run TypeScript checks.
6. Run relevant tests.
7. Fix errors before proceeding.

Never rewrite working modules unnecessarily.

Do not introduce new dependencies without justification.

Do not modify database schemas without creating migrations.

Do not use mock data in production.

## 9. Quality Requirements

- No TypeScript errors.
- No console errors.
- No exposed secrets.
- No insecure database policies.
- No duplicate fuel entries.
- Correct mileage calculations.
- Accurate financial calculations.
- Responsive iPhone layouts.
- Reliable offline synchronization.

## 10. Completion Criteria

A feature is complete only when:
- Implementation is finished.
- Validation is implemented.
- Relevant tests pass.
- Mobile responsiveness is verified.
- Error handling is implemented.
- Documentation is updated.