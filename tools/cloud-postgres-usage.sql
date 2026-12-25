-- 连接目标环境后单次执行。只看会话和表级累计计数，不读取账号或 SQL 正文。
-- 连接本身会产生一次数据库访问。不要把这段查询配置为定时保活。
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';

SELECT now() AS sampled_at, stats_reset
FROM pg_stat_database WHERE datname = current_database();

SELECT CASE
         WHEN application_name IN ('yuyue-game','yuyue-migration') THEN application_name
         WHEN application_name IS NULL THEN 'not_visible'
         WHEN application_name = '' THEN 'unnamed'
         ELSE 'other'
       END AS client_group,
       state, count(*) AS connections, min(backend_start) AS oldest_connection
FROM pg_stat_activity
WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'
GROUP BY 1, 2 ORDER BY 1, 2;

SELECT CASE
         WHEN relname IN ('yy_accounts','yy_sessions','yy_bookings','yy_ranked_matches') THEN 'yuyue'
         WHEN schemaname IN ('auth','storage') THEN schemaname
         ELSE 'other'
       END AS table_group,
       count(*) AS tables, sum(seq_scan) AS sequential_scans, sum(coalesce(idx_scan,0)) AS index_scans,
       sum(n_tup_ins + n_tup_upd + n_tup_del) AS changed_rows
FROM pg_stat_user_tables
GROUP BY 1 ORDER BY 1;
COMMIT;
