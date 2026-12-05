-- 서버 깨워 두기 간격 30분 → 5분 (2026-12-05)
-- 30분 간격으로는 효과가 없었다: 마지막 호출 8분 뒤 이미 서버가 내려가 첫 응답이 1.0초였다(이후 0.16초).
-- 시간대는 그대로(한국 시간 평일 15:00~21:55, 주말 08:00~21:55). pg_cron은 UTC 기준(한국 = UTC + 9).

select cron.unschedule(jobname) from cron.job where jobname like 'chdam-warm-%';

select cron.schedule('chdam-warm-weekday', '*/5 6-12 * * 1-5',
  $$ select net.http_get('https://003-youtube-bookmark.vercel.app/api/health') $$);
select cron.schedule('chdam-warm-weekend-early', '*/5 23 * * 5,6',
  $$ select net.http_get('https://003-youtube-bookmark.vercel.app/api/health') $$);
select cron.schedule('chdam-warm-weekend', '*/5 0-12 * * 0,6',
  $$ select net.http_get('https://003-youtube-bookmark.vercel.app/api/health') $$);

-- 확인: select jobname, schedule from cron.job where jobname like 'chdam-warm-%';
