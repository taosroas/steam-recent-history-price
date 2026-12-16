"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const I18n = require("../extension/src/i18n.js");

test("resolveLocale maps system/browser languages to en, zh_TW, or zh_CN", () => {
  assert.equal(I18n.resolveLocale("auto", "en-US"), "en");
  assert.equal(I18n.resolveLocale("auto", "ja"), "en");
  assert.equal(I18n.resolveLocale("auto", "fr-FR"), "en");

  assert.equal(I18n.resolveLocale("auto", "zh-TW"), "zh_TW");
  assert.equal(I18n.resolveLocale("auto", "zh_HK"), "zh_TW");
  assert.equal(I18n.resolveLocale("auto", "zh-Hant"), "zh_TW");
  assert.equal(I18n.resolveLocale("auto", "zh-MO"), "zh_TW");

  assert.equal(I18n.resolveLocale("auto", "zh-CN"), "zh_CN");
  assert.equal(I18n.resolveLocale("auto", "zh-SG"), "zh_CN");
  assert.equal(I18n.resolveLocale("auto", "zh-Hans"), "zh_CN");
  assert.equal(I18n.resolveLocale("auto", "zh"), "zh_CN");

  // Explicit overrides take precedence over browser language
  assert.equal(I18n.resolveLocale("en", "zh-TW"), "en");
  assert.equal(I18n.resolveLocale("zh_CN", "en-US"), "zh_CN");
  assert.equal(I18n.resolveLocale("zh_TW", "en-US"), "zh_TW");
});

test("MESSAGES dictionaries have identical non-empty keys across en, zh_TW, zh_CN", () => {
  const enKeys = Object.keys(I18n.MESSAGES.en).sort();
  for (const locale of I18n.SUPPORTED_LOCALES) {
    const dict = I18n.MESSAGES[locale];
    assert.ok(dict, `Missing MESSAGES for ${locale}`);
    const keys = Object.keys(dict).sort();
    assert.deepEqual(keys, enKeys, `Key mismatch in ${locale}`);
    for (const k of keys) {
      assert.equal(typeof dict[k], "string", `Non-string message ${locale}.${k}`);
      assert.ok(dict[k].trim().length > 0, `Empty message ${locale}.${k}`);
    }
  }
});

test("t() interpolates placeholders cleanly across locales", () => {
  assert.equal(
    I18n.t("en", "reachedDate", { date: "2024/04/08" }),
    "Reached: 2024/04/08"
  );
  assert.equal(
    I18n.t("zh_TW", "reachedDate", { date: "2024/04/08" }),
    "達成日：2024/04/08"
  );
  assert.equal(
    I18n.t("zh_CN", "reachedDate", { date: "2024/04/08" }),
    "达成日：2024/04/08"
  );
  assert.equal(I18n.t("en", "allTimeLowNow"), "✨ All-time low now");
  assert.equal(I18n.t("zh_TW", "allTimeLowNow"), "✨ 目前即史低");
  assert.equal(I18n.t("zh_CN", "allTimeLowNow"), "✨ 当前即史低");
});

test("Chrome _locales messages.json files are valid and match manifest keys", () => {
  const expectedKeys = ["actionTitle", "extDescription", "extName", "extShortName"];
  for (const locale of I18n.SUPPORTED_LOCALES) {
    const filePath = path.join(
      __dirname,
      "..",
      "extension",
      "_locales",
      locale,
      "messages.json"
    );
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    assert.deepEqual(Object.keys(parsed).sort(), expectedKeys);
    for (const k of expectedKeys) {
      assert.ok(parsed[k] && typeof parsed[k].message === "string" && parsed[k].message.trim().length > 0);
    }
  }
});
