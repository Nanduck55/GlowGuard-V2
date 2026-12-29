-- ============================================================================
-- GlowGuard v2: Row-Level Security (RLS) Policies
-- ============================================================================

-- Helper functions to avoid infinite recursion when checking roles
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.users
    where user_id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.is_consultant()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.users
    where user_id = auth.uid() and role in ('consultant', 'admin') and status = 'active'
  );
$$;

-- 1. USERS
create policy "Users can view own profile"
  on public.users for select using (auth.uid() = user_id or public.is_admin());

create policy "Users can insert own profile on signup"
  on public.users for insert with check (auth.uid() = user_id);

create policy "Users can update own profile"
  on public.users for update using (auth.uid() = user_id or public.is_admin());

-- 2. ACTIVE INGREDIENTS (Everyone signed in reads; consultants/admins manage)
create policy "Read active ingredients"
  on public.active_ingredients for select using (auth.role() = 'authenticated' or auth.role() = 'anon');

create policy "Manage active ingredients"
  on public.active_ingredients for all using (public.is_consultant());

-- 3. INGREDIENT ALIASES (Same as active_ingredients)
create policy "Read ingredient aliases"
  on public.ingredient_aliases for select using (auth.role() = 'authenticated' or auth.role() = 'anon');

create policy "Manage ingredient aliases"
  on public.ingredient_aliases for all using (public.is_consultant());

-- 4. INGREDIENT CLASH RULES
create policy "Read clash rules"
  on public.ingredient_clash_rules for select using (auth.role() = 'authenticated' or auth.role() = 'anon');

create policy "Manage clash rules"
  on public.ingredient_clash_rules for all using (public.is_consultant());

-- 5. PRODUCTS (Verified catalog + user's own custom products)
create policy "Read verified or own products"
  on public.products for select
  using (verification_status = 'verified' or user_id = auth.uid() or public.is_consultant());

create policy "Users insert own products"
  on public.products for insert
  with check (user_id = auth.uid() or public.is_consultant());

create policy "Users update own products or consultant verifies"
  on public.products for update
  using (user_id = auth.uid() or public.is_consultant());

create policy "Users delete own products"
  on public.products for delete
  using (user_id = auth.uid() or public.is_admin());

-- 6. PRODUCT INGREDIENTS
create policy "Read product ingredients"
  on public.product_ingredients for select using (true);

create policy "Manage own product ingredients"
  on public.product_ingredients for all
  using (
    exists (
      select 1 from public.products p
      where p.product_id = product_ingredients.product_id
        and (p.user_id = auth.uid() or public.is_consultant())
    )
  );

-- 7. USER PRODUCTS (Personal shelf — private per user)
create policy "Manage own shelf"
  on public.user_products for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 8. ROUTINES (Private per user)
create policy "Manage own routines"
  on public.routines for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 9. ROUTINE PRODUCTS (Private via parent routine)
create policy "Manage own routine products"
  on public.routine_products for all
  using (
    exists (
      select 1 from public.routines r
      where r.routine_id = routine_products.routine_id and r.user_id = auth.uid()
    )
  );

-- 10. ROUTINE LOGS (Private via parent routine_product -> routine)
create policy "Manage own routine logs"
  on public.routine_logs for all
  using (
    exists (
      select 1 from public.routine_products rp
      join public.routines r on r.routine_id = rp.routine_id
      where rp.routine_product_id = routine_logs.routine_product_id
        and r.user_id = auth.uid()
    )
  );

-- 11. PRODUCT RECOMMENDATIONS
create policy "Read visible recommendations"
  on public.product_recommendations for select
  using (is_visible = true or public.is_consultant());

create policy "Manage recommendations"
  on public.product_recommendations for all
  using (public.is_consultant());