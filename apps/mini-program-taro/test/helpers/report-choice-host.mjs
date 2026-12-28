import fs from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import * as notes from "../../src/staff-daily/report-note.ts";

const ts = createRequire(new URL("../../package.json", import.meta.url))("typescript");
const file = new URL("../../src/components/report-choices.tsx", import.meta.url);
const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

export function reportChoiceHost(hooks, jsx, session) {
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require(name) {
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "@tarojs/components") return { Button: "Button", Input: "Input", Picker: "Picker", Text: "Text", View: "View" };
      if (name === "../campus/current-campus") return { selectedCampus: () => session.campus };
      if (name === "../staff-daily/report-note") return notes;
      if (name.endsWith(".css")) return {};
      throw Error("Unexpected picker import: " + name);
    },
  }, { filename: "report-choices.js" });
  return exports;
}
