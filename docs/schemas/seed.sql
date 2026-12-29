-- ============================================================================
-- GlowGuard v2: Seed Reference Data
-- (active_ingredients, ingredient_aliases, ingredient_clash_rules)
-- ============================================================================

-- 1. Core Active Ingredients
insert into public.active_ingredients (ingredient_name, description) values
  ('Vitamin C',         'Antioxidant that brightens skin and helps fade dark spots.'),
  ('Retinol',           'Vitamin A derivative that accelerates cell turnover and targets acne and fine lines.'),
  ('Niacinamide',       'Form of Vitamin B3 that supports the skin barrier and helps control oil.'),
  ('Salicylic Acid',    'BHA exfoliant that unclogs pores and targets acne.'),
  ('Glycolic Acid',     'AHA exfoliant that removes dead skin cells and improves texture.'),
  ('Lactic Acid',       'Gentle AHA exfoliant that hydrates while smoothing skin.'),
  ('Benzoyl Peroxide',  'Antibacterial treatment for active acne breakouts.'),
  ('Hyaluronic Acid',   'Humectant that attracts and retains moisture in the skin.'),
  ('Azelaic Acid',      'Soothing active that helps with redness, acne, and hyperpigmentation.'),
  ('Ceramides',         'Lipids that strengthen and repair the skin moisture barrier.'),
  ('Tretinoin',         'Prescription-strength retinoid for acne and skin renewal.'),
  ('SPF / UV Filters',  'Broad-spectrum filters that protect skin from UVA/UVB damage.')
on conflict (ingredient_name) do nothing;

-- 2. Ingredient Aliases (Maps common label / AI-extracted names -> canonical active)
insert into public.ingredient_aliases (ingredient_id, alias_name)
select ai.ingredient_id, v.alias_name
from (values
  ('Vitamin C',        'ascorbic acid'),
  ('Vitamin C',        'l-ascorbic acid'),
  ('Vitamin C',        'sodium ascorbyl phosphate'),
  ('Vitamin C',        'ethyl ascorbic acid'),
  ('Retinol',          'vitamin a'),
  ('Retinol',          'retinyl palmitate'),
  ('Niacinamide',      'vitamin b3'),
  ('Niacinamide',      'nicotinamide'),
  ('Salicylic Acid',   'bha'),
  ('Salicylic Acid',   'beta hydroxy acid'),
  ('Glycolic Acid',    'aha'),
  ('Lactic Acid',      'sodium lactate'),
  ('Benzoyl Peroxide', 'bpo'),
  ('Hyaluronic Acid',  'sodium hyaluronate'),
  ('Hyaluronic Acid',  'hydrolyzed hyaluronic acid'),
  ('Tretinoin',        'retinoic acid'),
  ('Tretinoin',        'all-trans retinoic acid')
) as v(canonical_name, alias_name)
join public.active_ingredients ai on ai.ingredient_name = v.canonical_name
on conflict (alias_name) do nothing;

-- 3. Deterministic Clash Rules (automatically orders ingredient_id_1 < ingredient_id_2)
insert into public.ingredient_clash_rules (
  ingredient_id_1,
  ingredient_id_2,
  warning_text,
  severity_level,
  source_reference
)
select
  least(a.ingredient_id, b.ingredient_id),
  greatest(a.ingredient_id, b.ingredient_id),
  v.warning_text,
  v.severity_level,
  v.source_reference
from (values
  ('Retinol', 'Salicylic Acid',
   'Layering retinol with salicylic acid can increase dryness, peeling, and irritation. Alternate nights or use salicylic acid in the AM.',
   'high', 'AAD Skincare Layering Guidelines'),
  ('Retinol', 'Glycolic Acid',
   'Combining retinol and glycolic acid may over-exfoliate and compromise your skin barrier. Use on separate nights.',
   'high', 'AAD Skincare Layering Guidelines'),
  ('Retinol', 'Benzoyl Peroxide',
   'Using retinol and benzoyl peroxide together can cause excessive irritation and may reduce retinol effectiveness. Split AM/PM.',
   'high', 'Dermatological Formulation Reference'),
  ('Retinol', 'Vitamin C',
   'Strong Vitamin C and retinol in the same routine may irritate sensitive skin. Use Vitamin C in the AM and retinol in the PM.',
   'moderate', 'AAD Skincare Layering Guidelines'),
  ('Tretinoin', 'Salicylic Acid',
   'Tretinoin with salicylic acid significantly raises the risk of irritation and barrier damage. Keep them on separate routines.',
   'high', 'Dermatological Clinical Guidance'),
  ('Tretinoin', 'Glycolic Acid',
   'Combining prescription tretinoin with glycolic acid increases risk of redness and peeling. Avoid layering in the same session.',
   'high', 'Dermatological Clinical Guidance'),
  ('Tretinoin', 'Benzoyl Peroxide',
   'Benzoyl peroxide can irritate skin on tretinoin and deactivate standard tretinoin formulations. Use in separate AM/PM slots.',
   'high', 'FDA Tretinoin Labeling Guidance'),
  ('Vitamin C', 'Glycolic Acid',
   'Both work at low pH; layering them together can cause stinging or redness. Use Vitamin C in the AM and AHA at night.',
   'moderate', 'Cosmetic Chemistry Reference'),
  ('Vitamin C', 'Benzoyl Peroxide',
   'Benzoyl peroxide can oxidize Vitamin C, reducing its brightening benefits. Use on alternating routines.',
   'moderate', 'Cosmetic Chemistry Reference'),
  ('Salicylic Acid', 'Glycolic Acid',
   'Stacking BHA and AHA exfoliants in one step increases the risk of over-exfoliation and sensitivity.',
   'moderate', 'AAD Skincare Layering Guidelines')
) as v(name_1, name_2, warning_text, severity_level, source_reference)
join public.active_ingredients a on a.ingredient_name = v.name_1
join public.active_ingredients b on b.ingredient_name = v.name_2
on conflict (ingredient_id_1, ingredient_id_2) do nothing;