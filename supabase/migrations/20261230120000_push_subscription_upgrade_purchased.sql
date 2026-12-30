-- 저장만 해둔 번호를 나중에 사서 QR로 찍으면, 같은 번호가 이미 등록돼 있어 새 줄이 유니크
-- 제약에 막히고 purchased=false가 그대로 남았다. 그러면 실제로 산 복권이 당첨돼도
-- "저장해둔 번호"로 알림이 간다. 막히기 전에 있던 줄을 산 것으로 올린다.
--
-- 앱이 직접 update하지 않는 이유: 이 표는 남의 번호와 알림 주소가 들어 있어 anon에게
-- select/update를 열지 않는다. 트리거면 옛 버전 앱에도 그대로 적용된다.
create or replace function public.upgrade_push_subscription_purchased()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mylotto_push_subscriptions s
     set purchased = true, purchase_type = new.purchase_type
   where s.push_token = new.push_token
     and s.draw_no = new.draw_no
     and s.numbers = new.numbers
     and s.copy_no = new.copy_no
     and s.purchased = false;
  -- 올렸으면 새 줄은 넣지 않는다.
  if found then return null; end if;
  return new;
end;
$$;

drop trigger if exists upgrade_purchased_before_insert on public.mylotto_push_subscriptions;
create trigger upgrade_purchased_before_insert
  before insert on public.mylotto_push_subscriptions
  for each row when (new.purchased)
  execute function public.upgrade_push_subscription_purchased();
