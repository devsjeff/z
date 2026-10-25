-- Five business types common in tier-2 and tier-3 towns, each with its own
-- website designs: jewellers, sweet shops / bakeries, boutiques / tailors,
-- seed & fertiliser shops (Krishi Kendra) and marriage gardens / banquet halls.
alter type public.business_category add value if not exists 'jewellery_shop' before 'other';
alter type public.business_category add value if not exists 'sweets_bakery' before 'other';
alter type public.business_category add value if not exists 'boutique_tailor' before 'other';
alter type public.business_category add value if not exists 'agri_store' before 'other';
alter type public.business_category add value if not exists 'banquet_hall' before 'other';
