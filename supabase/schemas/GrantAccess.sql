-- ============================================================================
-- GlowGuard v2: Table & Sequence Grants for Supabase Data API
-- ============================================================================

-- Allow API roles to access the public schema
grant usage on schema public to anon, authenticated;

-- Public / reference tables: readable by both signed-out (anon) and signed-in users
grant select on
  public.active_ingredients,
  public.ingredient_aliases,
  public.ingredient_clash_rules,
  public.product_ingredients,
  public.products,
  public.product_recommendations
to anon, authenticated;

-- User-specific tables: readable by signed-in users (filtered by RLS)
grant select on
  public.users,
  public.user_products,
  public.routines,
  public.routine_products,
  public.routine_logs
to authenticated;

-- Write access for signed-in users (restricted per-row and per-role by RLS)
grant insert, update, delete on
  public.users,
  public.products,
  public.product_ingredients,
  public.user_products,
  public.routines,
  public.routine_products,
  public.routine_logs,
  public.active_ingredients,
  public.ingredient_aliases,
  public.ingredient_clash_rules,
  public.product_recommendations
to authenticated;

-- Allow auto-incrementing IDs (SERIAL / IDENTITY sequences) to work on INSERT
grant usage, select on all sequences in schema public to anon, authenticated;