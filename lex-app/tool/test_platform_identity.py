"""Verify LEX native identifiers using a disposable copy and synthetic Firebase files."""
import json
import plistlib
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANDROID = "com.lex.lex_app"
IOS = "com.lex.lexApp"


class PlatformIdentityTest(unittest.TestCase):
    def test_native_config_and_firebase_registration(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for relative in (
                "tool/configure_platforms.py",
                "tool/configure_firebase.py",
                "android/settings.gradle",
                "android/app/build.gradle",
                "android/app/src/main/AndroidManifest.xml",
                "ios/Runner/Info.plist",
                "ios/Runner.xcodeproj/project.pbxproj",
            ):
                target = root / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, target)

            def run(tool):
                return subprocess.run([sys.executable, root / "tool" / tool],
                                      text=True, capture_output=True)

            self.assertIn(f'applicationId = "{ANDROID}"', (root / "android/app/build.gradle").read_text())
            project = root / "ios/Runner.xcodeproj/project.pbxproj"
            self.assertIn(f"PRODUCT_BUNDLE_IDENTIFIER = {IOS};", project.read_text())
            for _ in range(2):
                result = run("configure_platforms.py")
                self.assertEqual(result.returncode, 0, result.stderr)
            manifest = ET.parse(root / "android/app/src/main/AndroidManifest.xml")
            ns = "{http://schemas.android.com/apk/res/android}"
            schemes = [(d.get(ns + "scheme"), d.get(ns + "host")) for d in manifest.iter("data")]
            self.assertEqual(schemes.count(("lexapp", "kyc-result")), 1)
            info = plistlib.loads((root / "ios/Runner/Info.plist").read_bytes())
            self.assertEqual(sum("lexapp" in t["CFBundleURLSchemes"] for t in info["CFBundleURLTypes"]), 1)
            self.assertIn("lexapp://kyc-result", (ROOT / "lib/features/profile/face_verification_page.dart").read_text())

            source = root / "config/firebase"
            source.mkdir(parents=True)
            for android, ios, expected in (("wrong", IOS, False), (ANDROID, "wrong", False),
                                           (ANDROID, IOS, True), (ANDROID, IOS, True)):
                config = {"client": [{"client_info": {"android_client_info": {"package_name": android}}}],
                          "project_info": {"project_id": "fixture"}}
                (source / "google-services.json").write_text(json.dumps(config))
                (source / "GoogleService-Info.plist").write_bytes(
                    plistlib.dumps({"BUNDLE_ID": ios, "PROJECT_ID": "fixture"}))
                result = run("configure_firebase.py")
                self.assertEqual(result.returncode == 0, expected, result.stderr)
                self.assertEqual((root / "android/app/google-services.json").exists(), expected)
                self.assertEqual((root / "ios/Runner/GoogleService-Info.plist").exists(), expected)


if __name__ == "__main__":
    unittest.main()
