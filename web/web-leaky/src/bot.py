import os
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from time import sleep

def visit(url):
    options = Options()
    options.add_argument('--headless')
    options.add_argument('--disable-extensions')
    options.add_argument('--disable-gpu')
    options.add_argument('--disable-software-rasterizer')
    options.add_argument('--disable-dev-shm-usage')
    options.add_argument("--disable-dev-tools")
    options.add_argument('--no-sandbox')
    options.add_argument('--js-flags=--noexpose_wasm,--jitless')

    prefs = {
        "download_restrictions": 3,
        "safebrowsing.enabled": "true"
    }

    options.add_experimental_option("prefs", prefs)

    driver = webdriver.Chrome(options=options)

    try:
        driver.get(url)
        sleep(3)
        driver.close()
        driver.quit()
    except Exception as e:
        print(e)
        return False

    return True