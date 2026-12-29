"""Full isolated MySQL 8.0 replay; no connection to the running application database."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import time
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("lex_database", ROOT / "deploy/database/manage.py")
DB = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(DB)


class DatabaseBootstrapTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.container = "lex-database-test-" + uuid.uuid4().hex[:10]
        subprocess.run(["docker", "run", "-d", "--name", cls.container, "--network", "none",
                        "--tmpfs", "/var/lib/mysql", "-e", "MYSQL_ALLOW_EMPTY_PASSWORD=yes",
                        "-v", str(ROOT / "deploy/database") + ":/opt/lex-database:ro",
                        "mysql:8.0",
                        "--innodb-buffer-pool-size=64M", "--performance-schema=OFF", "--max-connections=30"],
                       check=True, capture_output=True)
        cls.addClassCleanup(lambda: subprocess.run(["docker", "rm", "-f", cls.container], capture_output=True))
        for _ in range(100):
            if not subprocess.run(["docker", "exec", cls.container, "mysqladmin", "--protocol=tcp",
                                   "-h127.0.0.1", "ping", "--silent"], capture_output=True).returncode:
                break
            time.sleep(.5)
        else:
            raise RuntimeError("Temporary MySQL did not start")
        slots = json.loads((DB.HERE / "baseline/private-slots.json").read_text())
        cls.secrets = json.dumps({r["slot"]: "fixture-" + r["slot"] for r in slots})

    def setUp(self):
        DB.mysql(self.container, "DROP DATABASE IF EXISTS bladex; DROP DATABASE IF EXISTS `xxl-job-v2.4.1`;")
        self.previous = os.environ.get("LEX_SEED_SECRETS_JSON")
        os.environ["LEX_SEED_SECRETS_JSON"] = self.secrets

    def tearDown(self):
        if self.previous is None:
            os.environ.pop("LEX_SEED_SECRETS_JSON", None)
        else:
            os.environ["LEX_SEED_SECRETS_JSON"] = self.previous

    def assert_snapshot(self):
        report = DB.audit(self.container)
        for category in report:
            if category == "seed_tables":
                continue
            self.assertEqual({"missing": [], "extra_or_changed": []}, report[category])
        self.assertTrue(all(r["matches"] for r in report["seed_tables"].values()))
        manifest = json.loads((DB.HERE / "baseline/manifest.json").read_text())
        self.assertIn(["bladex", "follow_lead_rating", "BASE TABLE"], [row[:3] for row in manifest["schema"]["objects"]])
        counts = DB.query(self.container, " UNION ALL ".join(
            "SELECT JSON_ARRAY(" + DB.literal(db + "." + table) + ",COUNT(*)) FROM "
            + DB.ident(db) + "." + DB.ident(table)
            for db, table, kind, *_ in manifest["schema"]["objects"] if kind == "BASE TABLE"))
        for table, count in counts:
            self.assertEqual(manifest["seed_counts"].get(table, 0), count, table)
        self.assertEqual([["admin"], ["manager"]], DB.query(self.container,
                         "SELECT JSON_ARRAY(account) FROM bladex.blade_user ORDER BY account"))
        self.assertEqual([[16]], DB.query(self.container,
            "SELECT JSON_ARRAY(COUNT(*)) FROM `xxl-job-v2.4.1`.`xxl_job_info` "
            "WHERE id BETWEEN 2 AND 17 AND author='LEX'"))
        self.assertEqual([[2]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_user_dept"))
        log_grants = DB.query(self.container, """
            SELECT JSON_ARRAY(u.account,COUNT(DISTINCT m.id)) FROM bladex.blade_user u
            JOIN bladex.blade_role r ON FIND_IN_SET(r.id,u.role_id)
            LEFT JOIN bladex.blade_role_menu rm ON rm.role_id=r.id
            LEFT JOIN bladex.blade_menu m ON m.id=rm.menu_id AND m.is_deleted=0
                AND (m.code='logs' OR m.code LIKE 'logs:%' OR m.code IN ('log_api_view','log_error_view','log_usual_view'))
            WHERE u.account IN ('admin','manager') AND u.tenant_id='000000' AND u.is_deleted=0
            GROUP BY u.account ORDER BY u.account""")
        self.assertEqual([["admin", 10], ["manager", 0]], log_grants)
        self.assertEqual([[0]], DB.query(self.container, """
            SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_menu m
            WHERE m.is_deleted=0 AND NOT EXISTS (
                SELECT 1 FROM bladex.blade_role_menu rm
                WHERE rm.menu_id=m.id AND rm.role_id=1123598816738675201)"""))
        self.assertEqual([[0]], DB.query(self.container, """
            SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_scope_api s
            WHERE s.is_deleted=0 AND NOT EXISTS (
                SELECT 1 FROM bladex.blade_role_scope rs
                WHERE rs.scope_id=s.id AND rs.scope_category=2 AND rs.role_id=1123598816738675201)"""))
        self.assertEqual([[0]], DB.query(self.container,
            "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_role_menu x "
            "LEFT JOIN bladex.blade_role r ON r.id=x.role_id LEFT JOIN bladex.blade_menu m ON m.id=x.menu_id "
            "WHERE r.id IS NULL OR m.id IS NULL"))

    def test_python_replay_matches_every_field_index_and_seed_and_preserves_later_edits(self):
        DB.initialize(self.container)
        self.assert_snapshot()
        DB.mysql(self.container, "UPDATE bladex.blade_country SET name_en='operator-customized' WHERE id=4;")
        DB.initialize(self.container)
        self.assertEqual([["operator-customized"]], DB.query(self.container, "SELECT JSON_ARRAY(name_en) FROM bladex.blade_country WHERE id=4"))
        manifest = json.loads((DB.HERE / "baseline/manifest.json").read_text())
        self.assertEqual([[1]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.lex_deploy_migrations"))
        DB.mysql(self.container, "UPDATE bladex.lex_deploy_migrations SET checksum=REPEAT('0',64) WHERE version=" + DB.literal(manifest["baseline"]))
        with self.assertRaisesRegex(RuntimeError, "baseline checksum changed"):
            DB.initialize(self.container)

    def test_crm_and_sync_are_ready_without_post_install_sql(self):
        DB.initialize(self.container)
        for table, columns in {
            "blade_role": "remark",
            "crm_client": "tags, registration_source, client_type, preferred_contact, wechat",
            "blade_email_template": "title, type",
            "blade_manager_api_key": "default_account_group, trade_instructions_json, order_types_json, allow_create_account",
            "blade_integration_setting": "kind, name, payload, revision",
            "trade_quote_sync_task": "id, status, mode, operator, progress_percent",
            "trade_quote_sync_log": "task_id, log_time, tag, message, is_anomaly",
            "trade_weekly_schedule": "tenant_id, time_zone, sessions",
            "blade_user_google_auth": "id, tenant_id, user_id, label, secret_key, create_user, create_time, last_used_time, is_deleted",
        }.items():
            DB.mysql(self.container, f"SELECT {columns} FROM bladex.{table} LIMIT 0")
        self.assertEqual([[0]], DB.query(self.container, """
            SELECT JSON_ARRAY(COUNT(*)) FROM information_schema.tables
            WHERE table_schema='bladex' AND table_name IN ('blade_download_job','blade_prop_site_config')
        """))
        self.assertEqual([[0]], DB.query(self.container, """
            SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_menu WHERE code IN ('prop-config','download-center')
        """))
        self.assertEqual([["quote-sources:sync-history"]], DB.query(self.container, """
            SELECT JSON_ARRAY(code) FROM bladex.blade_menu
            WHERE code='quote-sources:sync-history' AND is_deleted=0
        """))
        self.assertEqual([["AAPL", 1]], DB.query(self.container, """
            SELECT JSON_ARRAY(h.symbol,h.sort_order) FROM bladex.trade_hot_symbol h
            JOIN bladex.trade_symbols s ON BINARY s.symbol = BINARY h.symbol AND s.is_deleted=0
            WHERE h.tenant_id='000000' AND h.is_deleted=0 ORDER BY h.sort_order
        """))
        for table in ("trade_quote_sync_task", "trade_quote_sync_log", "blade_manager_api_key",
                      "blade_user_google_auth", "trade_automation_rule", "trade_routing_rule", "trade_account", "crm_client"):
            self.assertEqual([[0]], DB.query(self.container, f"SELECT JSON_ARRAY(COUNT(*)) FROM bladex.{table}"), table)

    def test_system_user_profiles_list_existing_accounts(self):
        import xml.etree.ElementTree as ET
        DB.initialize(self.container)
        mapper = ET.parse(ROOT / "trade-service/trade-crm/src/main/java/org/trade/crm/mapper/ManagerMapper.xml")
        node = mapper.find("./select[@id='selectManagerPage']")
        # Execute the real mapper's unfiltered query, omitting inactive <if> branches.
        sql = node.text + "".join(child.tail or "" for child in node)
        def accounts(query=sql):
            return [next(value for value in row.split("\t") if value in ("admin", "manager"))
                    for row in DB.mysql(self.container, "USE bladex;" + query + ";").splitlines()]
        self.assertEqual(["admin", "manager"], accounts())
        self.assertEqual(["admin"], accounts(sql + " LIMIT 0,1"))
        self.assertEqual(["manager"], accounts(sql + " LIMIT 1,1"))

    def test_lex_provider_migration_updates_key_and_preserves_custom_settings(self):
        DB.initialize(self.container)
        migration = (DB.HERE / "migrations/20261228-lex-provider.sql").read_text()
        query = ("SELECT JSON_ARRAY(dict_key, dict_value) FROM bladex.blade_dict_biz "
                 "WHERE id=1842912534792318977")
        original = DB.query(self.container, query)[0][1]
        DB.mysql(self.container, "UPDATE bladex.blade_dict_biz SET dict_key='VTS' WHERE id=1842912534792318977")
        DB.mysql(self.container, migration)
        key, value = DB.query(self.container, query)[0]
        self.assertEqual("LEX", key)
        config = json.loads(value)
        self.assertEqual(("LEX", "LEX"), (config["title"], config["desc"]))
        self.assertEqual("https://client.vtstrade.com", config["serviceUrl"])
        self.assertTrue(config["logoUrl"].startswith("https://file.vtstrade.com/"))
        DB.mysql(self.container, migration)
        self.assertEqual([[key, value]], DB.query(self.container, query))
        custom = original.replace('"title":"LEX"', '"title":"Custom"')
        DB.mysql(self.container, "UPDATE bladex.blade_dict_biz SET dict_key='VTS',dict_value=" + DB.literal(custom)
                 + " WHERE id=1842912534792318977")
        DB.mysql(self.container, migration)
        self.assertEqual([[key, custom]], DB.query(self.container, query))

    def test_lex_namespace_migration_keeps_history_and_custom_values(self):
        DB.initialize(self.container)
        DB.mysql(self.container, """
            RENAME TABLE bladex.lex_website TO bladex.vts_website,
                         bladex.lex_deploy_migrations TO bladex.vts_deploy_migrations;
            UPDATE bladex.blade_dept SET dept_name='custom' WHERE id=1123598813738675201;
            UPDATE bladex.blade_oss SET endpoint='http://vts-minio:9000' WHERE id=1132486733992468482;
        """)
        sql = (DB.HERE / "migrations/20261228-lex-identifiers.sql").read_text()
        for _ in range(2):
            DB.mysql(self.container, sql)
        DB.initialize(self.container)
        self.assertEqual([["custom", "http://lex-minio:9000"]], DB.query(self.container, """
            SELECT JSON_ARRAY(d.dept_name,o.endpoint) FROM bladex.blade_dept d CROSS JOIN bladex.blade_oss o
            WHERE d.id=1123598813738675201 AND o.id=1132486733992468482"""))
        self.assertEqual([[1]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.lex_deploy_migrations"))

    def test_fresh_seed_has_vantage_contracts_in_all_active_groups(self):
        DB.initialize(self.container)
        values = DB.query(self.container, """
            SELECT JSON_ARRAY(s.symbol, COUNT(*), SUM(CASE
                WHEN s.symbol='USDHKD' THEN c.trade_license='20'
                WHEN s.symbol='GER40' THEN c.contract_size=1 AND c.min_trade=.1
                    AND c.max_trade=500 AND c.trade_step=.1 AND c.limit_stop_level=50
                WHEN s.classify='50' THEN c.quotation_size * POW(10,-s.symbol_decimal)=.01
                ELSE 1 END))
            FROM bladex.trade_symbols s JOIN (
                SELECT symbol,symbol_conf_id FROM bladex.trade_symbols WHERE is_deleted=0
                UNION ALL SELECT symbols,symbol_conf_id FROM bladex.trade_account_group_symbols
                    WHERE is_deleted=0 AND is_default=0 AND status=1
            ) t ON t.symbol=s.symbol JOIN bladex.trade_symbol_conf c ON c.id=t.symbol_conf_id
            WHERE s.is_deleted=0 GROUP BY s.symbol
        """)
        self.assertEqual(56, len(values))
        symbols = {symbol for symbol, count, matched in values if count == matched == 6}
        self.assertEqual(56, len(symbols))
        self.assertEqual([[0]], DB.query(self.container,
            "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.trade_symbols s "
            "LEFT JOIN bladex.trade_symbol_conf c ON c.id=s.symbol_conf_id WHERE c.id IS NULL"))
        self.assertEqual([[10]], DB.query(self.container,
            "SELECT JSON_ARRAY(COUNT(*)) FROM information_schema.triggers WHERE TRIGGER_SCHEMA='bladex'"))
        self.assertTrue({'USDHKD', 'GER40', 'AAPL'} <= symbols)
        self.assertNotIn('GER30', symbols)
        icons = DB.query(self.container,
            "SELECT JSON_ARRAY(img_url) FROM bladex.trade_symbols WHERE classify='50' AND is_deleted=0")
        self.assertEqual(20, len(icons))
        self.assertEqual(20, len({url for url, in icons}))
        attach = ROOT / "deploy/release-1.1.0/docker-service/docker-minio/attach"
        for url, in icons:
            self.assertTrue(url.startswith("upload/symbol/"), url)
            self.assertTrue((attach / url[len("upload/"):]).is_file(), url)

    def test_snapshot_requires_an_explicit_unused_baseline_version(self):
        current = json.loads((DB.HERE / "baseline/manifest.json").read_text())["baseline"]
        for version in [None, current]:
            with self.assertRaises(RuntimeError):
                DB.snapshot(self.container, version)

    def test_native_docker_entrypoint_replays_and_is_repeatable_without_retaining_secret_input(self):
        result = subprocess.run(["docker", "exec", "-i", self.container, "sh", "-c",
                                 "IFS= read -r LEX_SEED_SECRETS_JSON; export LEX_SEED_SECRETS_JSON; exec /opt/lex-database/init.sh"],
                                input=self.secrets + "\n", text=True, capture_output=True)
        self.assertEqual(0, result.returncode, result.stderr)
        self.assert_snapshot()
        result = subprocess.run(["docker", "exec", self.container, "sh", "/opt/lex-database/init.sh"],
                                text=True, capture_output=True)
        self.assertEqual(0, result.returncode, result.stderr)
        self.assert_snapshot()

    def test_missing_private_settings_fail_before_importing_any_tables(self):
        os.environ.pop("LEX_SEED_SECRETS_JSON")
        with self.assertRaisesRegex(RuntimeError, "Missing runtime private"):
            DB.initialize(self.container)
        self.assertEqual([[0]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM information_schema.tables WHERE table_schema='bladex'"))

    def test_nonempty_target_cannot_be_overwritten(self):
        DB.mysql(self.container, "CREATE DATABASE bladex; CREATE TABLE bladex.operator_data(id INT); INSERT INTO bladex.operator_data VALUES(7);")
        with self.assertRaisesRegex(RuntimeError, "not empty"):
            DB.initialize(self.container)
        # A receipt from a previous baseline must not enable a second import.
        DB.mysql(self.container, "CREATE TABLE bladex.lex_deploy_migrations(version VARCHAR(128) PRIMARY KEY,checksum CHAR(64)); "
                 "INSERT INTO bladex.lex_deploy_migrations VALUES ('20261202-orbstack-config-v9',REPEAT('9',64));")
        with self.assertRaisesRegex(RuntimeError, "not empty"):
            DB.initialize(self.container)
        result = subprocess.run(["docker", "exec", self.container, "/opt/lex-database/init.sh"], capture_output=True, text=True)
        self.assertNotEqual(0, result.returncode)
        self.assertIn("nonempty database", result.stderr)
        self.assertEqual([["20261202-orbstack-config-v9"]], DB.query(self.container,
            "SELECT JSON_ARRAY(version) FROM bladex.lex_deploy_migrations"))
        self.assertEqual([[7]], DB.query(self.container, "SELECT JSON_ARRAY(id) FROM bladex.operator_data"))

    def test_audit_reports_missing_tables_instead_of_failing_with_unknown_column(self):
        DB.mysql(self.container, "CREATE DATABASE bladex; CREATE TABLE bladex.operator_data(id INT)")
        report = DB.audit(self.container)
        self.assertGreater(len(report["objects"]["missing"]), 0)
        self.assertTrue(all(not r["matches"] for r in report["seed_tables"].values()))

    def test_failed_seed_transaction_can_resume_without_partial_configuration(self):
        settings = json.loads(self.secrets)
        settings["s0001"] = "x" * 1024  # Longer than the OAuth client secret column.
        os.environ["LEX_SEED_SECRETS_JSON"] = json.dumps(settings)
        with self.assertRaises(RuntimeError):
            DB.initialize(self.container)
        self.assertEqual([[0]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM bladex.blade_country"))
        os.environ["LEX_SEED_SECRETS_JSON"] = self.secrets
        DB.initialize(self.container)
        self.assert_snapshot()

    def test_adopting_an_aligned_existing_database_does_not_replace_operator_data(self):
        DB.initialize(self.container)
        DB.mysql(self.container, "DROP TABLE bladex.lex_deploy_migrations; UPDATE bladex.blade_country SET name_en='operator-customized' WHERE id=4;")
        DB.adopt(self.container)
        self.assertEqual([["operator-customized"]], DB.query(self.container, "SELECT JSON_ARRAY(name_en) FROM bladex.blade_country WHERE id=4"))

    def test_real_mysql_first_boot_uses_the_canonical_entrypoint(self):
        cold = "lex-database-cold-" + uuid.uuid4().hex[:10]
        subprocess.run(["docker", "run", "-d", "--name", cold, "--network", "none", "--tmpfs", "/var/lib/mysql",
                        "-e", "MYSQL_ALLOW_EMPTY_PASSWORD=yes", "-e", "MYSQL_DATABASE=bladex",
                        "-e", "LEX_SEED_SECRETS_JSON=" + self.secrets,
                        "-v", str(ROOT / "deploy/database") + ":/opt/lex-database:ro",
                        "-v", str(ROOT / "deploy/database/docker-init.sh") + ":/docker-entrypoint-initdb.d/10-lex-database.sh:ro",
                        "-v", str(ROOT / "deploy/docker-compose/mysql-init/diagnostic-client.cnf") + ":/etc/mysql/conf.d/diagnostic-client.cnf:ro",
                        "mysql:8.0",
                        "--innodb-buffer-pool-size=64M", "--performance-schema=OFF", "--max-connections=30",
                        "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci"], check=True, capture_output=True)
        self.addCleanup(lambda: subprocess.run(["docker", "rm", "-f", cold], capture_output=True))
        for _ in range(100):
            ready = subprocess.run(["docker", "exec", cold, "mysqladmin", "--protocol=tcp", "-h127.0.0.1", "ping", "--silent"], capture_output=True)
            if not ready.returncode:
                break
            time.sleep(.5)
        else:
            self.fail("Real first-boot initialization failed")
        previous = self.container
        try:
            self.container = cold
            self.assert_snapshot()
            self.assertEqual([[30000, 0]], DB.query(cold,
                "SELECT JSON_ARRAY(@@session.max_execution_time, @@global.max_execution_time)"))
        finally:
            self.container = previous

    def test_close_diagnostic_only_compares_the_selected_window(self):
        DB.initialize(self.container)
        sql = (ROOT / "deploy/kline-tools/diagnose-close.sql").read_text()
        DB.mysql(self.container, """
            INSERT INTO bladex.market_symbol_kline(symbol,kline_type,kline_time,`close`,history_source_identity)
            VALUES ('TEST','1min',100,2,NULL), ('TEST','1min',110,5,NULL),
                   ('TEST','1min',120,10,'src'), ('TEST','1min',130,20,'src'),
                   ('TEST','1hour',125,3,NULL), ('OTHER','1min',125,4,'src');
        """)
        def compare(start, end):
            return DB.mysql(self.container, "USE bladex; SET @symbol='TEST', @kline_type='1min', "
                            f"@from_ms={start}, @to_ms={end};\n" + sql).strip().split("\t")

        row = compare(100, 130)
        self.assertEqual(["TEST", "1min", "110", "5.00000000", "120", "10.00000000"], row[:6])
        self.assertEqual(2, float(row[6]))
        self.assertEqual(["NULL", "NULL", "NULL"], compare(100, 120)[4:])
        for bounds in [(130, 100), (0, 604800001), ("NULL", 130)]:
            self.assertEqual([""], compare(*bounds))

    def test_production_tcp_client_initializes_checks_and_adopts_without_overwriting(self):
        password = "fixture-" + uuid.uuid4().hex
        DB.mysql(self.container, "CREATE USER 'bootstrap_test'@'%' IDENTIFIED BY " + DB.literal(password)
                 + "; GRANT ALL PRIVILEGES ON *.* TO 'bootstrap_test'@'%'")
        command = ["docker", "exec", "-i", "-e", "MYSQL_HOST=127.0.0.1", "-e", "MYSQL_PORT=3306",
                   "-e", "MYSQL_USER=bootstrap_test", "-e", "MYSQL_PASSWORD=" + password,
                   "-e", "MYSQL_SSL_MODE=REQUIRED", self.container]
        result = subprocess.run(command + ["sh", "-c", "IFS= read -r LEX_SEED_SECRETS_JSON; export LEX_SEED_SECRETS_JSON; exec /opt/lex-database/init.sh"],
                                input=self.secrets + "\n", text=True, capture_output=True)
        self.assertEqual(0, result.returncode, result.stderr)
        self.assert_snapshot()
        DB.mysql(self.container, "UPDATE bladex.blade_country SET name_en='production-customized' WHERE id=4; DROP TABLE bladex.lex_deploy_migrations")
        for action in ["check", "adopt", "init"]:
            # Env goes before the container name; the private input is unnecessary for existing data.
            result = subprocess.run(command[:-1] + ["-e", "LEX_DATABASE_ACTION=" + action, command[-1],
                                    "sh", "/opt/lex-database/init.sh"], text=True, capture_output=True)
            self.assertEqual(0, result.returncode, result.stderr)
        self.assertEqual([["production-customized"]], DB.query(self.container, "SELECT JSON_ARRAY(name_en) FROM bladex.blade_country WHERE id=4"))

    def test_production_check_rejects_an_incomplete_schema_without_importing_data(self):
        result = subprocess.run(["docker", "exec", "-e", "LEX_DATABASE_ACTION=check", self.container,
                                 "sh", "/opt/lex-database/init.sh"], text=True, capture_output=True)
        self.assertNotEqual(0, result.returncode)
        self.assertIn("applications must not start", result.stderr)
        self.assertEqual([[0]], DB.query(self.container, "SELECT JSON_ARRAY(COUNT(*)) FROM information_schema.tables WHERE table_schema='bladex'"))

    def test_production_compose_blocks_all_applications_until_database_success(self):
        compose = ["docker", "compose", "--env-file", str(ROOT / "deploy/docker-compose/.env.prod"),
                   "-f", str(ROOT / "deploy/docker-compose/docker-compose_prod.yml"), "config", "--format", "json"]
        env = os.environ | {"LEX_DB_HOST": "test-db.invalid", "LEX_DB_USER": "fixture", "LEX_DB_PASSWORD": "fixture"}
        result = subprocess.run(compose, env=env, text=True, capture_output=True)
        self.assertEqual(0, result.returncode, result.stderr)
        services = json.loads(result.stdout)["services"]
        applications = [service for name, service in services.items() if name != "database-init"]
        self.assertEqual(20, len(applications))
        self.assertTrue(all(s["depends_on"]["database-init"]["condition"] == "service_completed_successfully" for s in applications))
        self.assertEqual("host", services["database-init"]["network_mode"])
        self.assertNotIn("lex-mysql", services)
        for name in ["LEX_DB_HOST", "LEX_DB_USER", "LEX_DB_PASSWORD"]:
            env.pop(name)
        self.assertNotEqual(0, subprocess.run(compose, env=env, capture_output=True).returncode)


if __name__ == "__main__":
    unittest.main()
