import re
import subprocess
import unittest
from pathlib import Path

COMPOSE = Path(__file__).resolve().parents[1] / "docker-compose"


class WebUpstreamTest(unittest.TestCase):
    def test_nginx_upstreams_are_compose_services(self):
        for profile in ("dev", "test"):
            with self.subTest(profile=profile):
                services = subprocess.check_output(
                    ["docker", "compose", "-f", str(COMPOSE / f"docker-compose_{profile}.yml"),
                     "config", "--no-interpolate", "--services"], text=True
                ).splitlines()
                self.assertIn("web-trade-system", services)
                for service in ("web-trade-system", "web-trade-crm-manager"):
                    if service not in services:
                        continue
                    nginx = (COMPOSE / service / "nginx.conf").read_text()
                    hosts = set(re.findall(r"^\s*set\s+\$\w+_upstream\s+http://([\w-]+):", nginx, re.M))
                    self.assertTrue(hosts, service)
                    self.assertFalse(hosts.difference(services), f"{service}: {hosts.difference(services)}")
