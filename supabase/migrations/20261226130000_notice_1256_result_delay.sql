-- 1256회 결과가 늦게 반영된 것을 알리는 공지. 12월 27일까지만 보이고 저절로 지워진다.
insert into public.app_notices (id, title, message) values
  (
    '12560000-0000-4000-8000-000020261226',
    '1256회 당첨 결과 안내',
    '당첨 결과를 받아오는 코드 오류로 당첨 결과 발표가 늦었습니다.'
  );

-- pg_cron은 UTC 기준: 12/27 15:00 UTC = 12/28 00:00 KST. 한 번 지우고 예약도 스스로 없앤다.
select cron.schedule(
  'remove-notice-1256',
  '0 15 27 12 *',
  $$
    delete from public.app_notices where id = '12560000-0000-4000-8000-000020261226';
    select cron.unschedule('remove-notice-1256');
  $$
);
