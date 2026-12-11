import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { english, formatMessage, sourceTypeLabel, translateError } from "@/lib/i18n/messages";

const japanese = /[\u3040-\u30ff\u3400-\u9fff]/u;
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(resolve(dir, entry.name)) : entry.name.endsWith(".tsx") ? [resolve(dir, entry.name)] : []);
}
const screens = [...files(resolve("src/app")), resolve("src/lib/i18n/provider.tsx")];

it("does not leave hardcoded Japanese in UI text or attributes outside the bilingual language selector", () => {
  const missing: string[] = [];
  for (const file of screens) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node: ts.Node) {
      const ui = ts.isJsxText(node) || (ts.isStringLiteral(node) && ts.isJsxAttribute(node.parent));
      if (ui && japanese.test((node as ts.JsxText | ts.StringLiteral).text)) {
        const value = (node as ts.JsxText | ts.StringLiteral).text.trim();
        if (!(file.endsWith("provider.tsx") && ["Language / 言語", "日本語"].includes(value))) missing.push(`${relative(process.cwd(), file)}: ${value}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  expect(missing).toEqual([]);
});

it("has English entries for every static translation key and Japanese UI notice", () => {
  const missing: string[] = [];
  for (const file of screens) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && ["t", "format", "setNotice", "setMessage"].includes(node.expression.getText(source))) {
        const key = node.arguments[0];
        if (key && ts.isStringLiteral(key) && japanese.test(key.text) && !Object.hasOwn(english, key.text)) missing.push(key.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  expect([...new Set(missing)]).toEqual([]);
});

it("keeps user text verbatim when formatting translated confirmations and notices", () => {
  const title = "私の{name} $&\n資料";
  const key = "「{title}」を削除しますか？\nファイル・メモ・抽出履歴も削除されます。";
  expect(formatMessage(key, { title }, "en")).toBe(`Delete “${title}”?\nIts files, notes, and extraction history will also be deleted.`);
  expect(formatMessage(key, { title }, "ja")).toContain(`「${title}」`);
});

it("localizes unknown provider errors without exposing raw diagnostic strings", () => {
  const diagnostic = "unexpected internal host private.example";
  expect(translateError(diagnostic, "en")).toBe("The operation failed. Please try again.");
  expect(translateError(diagnostic, "ja")).toBe("処理に失敗しました。もう一度お試しください。");
  expect(sourceTypeLabel("note", "ja")).toBe("ノート");
  expect(sourceTypeLabel("note", "en")).toBe("Note");
});
