import json
import os
import unittest
from urllib.parse import urljoin

from selenium import webdriver
from selenium.webdriver.common.by import By


BASE_URL = os.environ.get("BASE_URL", "http://localhost:8080").rstrip("/") + "/"
SELENIUM_REMOTE_URL = os.environ.get(
    "SELENIUM_REMOTE_URL", "http://localhost:4444"
)


class ShaadiBazaarSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        options = webdriver.ChromeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        cls.driver = webdriver.Remote(
            command_executor=SELENIUM_REMOTE_URL,
            options=options,
        )
        cls.driver.set_page_load_timeout(30)

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "driver"):
            cls.driver.quit()

    def test_homepage_renders(self):
        self.driver.get(BASE_URL)
        self.assertIn("Shaadi Bazaar", self.driver.title)
        self.assertEqual(
            "Shaadi Bazaar",
            self.driver.find_element(By.CLASS_NAME, "brand-name").text,
        )

    def test_api_is_ready_through_frontend_proxy(self):
        self.driver.get(urljoin(BASE_URL, "api/ready"))
        response = json.loads(self.driver.find_element(By.TAG_NAME, "body").text)
        self.assertEqual("ready", response["status"])


if __name__ == "__main__":
    unittest.main()
