-- Random featured products for the public catalog.
-- SECURITY INVOKER is intentional: SELECT remains governed by cards RLS.
create or replace function public.get_random_featured_cards(
  p_category_id uuid default null,
  p_limit integer default 24
)
returns table (
  id uuid,
  name text,
  image_url text,
  price numeric,
  stock integer,
  card_number text
)
language sql
volatile
security invoker
set search_path = ''
as $function$
  select
    c.id,
    c.name,
    c.image_url,
    c.price,
    c.stock,
    c.card_number
  from public.cards as c
  where c.published = true
    and c.stock > 0
    and lower(btrim(coalesce(c.name, ''))) not in (
      'producto al azar',
      'producto al azar 1',
      'producto al azar 2'
    )
    and (p_category_id is null or c.category_id = p_category_id)
  order by random()
  limit least(greatest(coalesce(p_limit, 24), 1), 48);
$function$;

-- Grant anon only the columns needed by this public catalog RPC.
-- RLS still limits visible rows to published cards.
grant select (id, name, image_url, price, stock, card_number, category_id, published)
  on table public.cards to anon;

revoke all on function public.get_random_featured_cards(uuid, integer) from public;
revoke all on function public.get_random_featured_cards(uuid, integer) from anon;
revoke all on function public.get_random_featured_cards(uuid, integer) from authenticated;
grant execute on function public.get_random_featured_cards(uuid, integer)
  to anon, authenticated;

comment on function public.get_random_featured_cards(uuid, integer) is
  'Returns a random sample of published, in-stock cards while respecting cards RLS.';

-- Make the new RPC visible to PostgREST without waiting for its schema cache refresh.
notify pgrst, 'reload schema';
