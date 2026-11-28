#!/usr/bin/env node
/**
 * 把 `global/` 同步到 OpenCode 全局插件目录。
 *
 * 只新增、覆盖同名文件，不删除目标目录里已有的其他文件；缓存写在
 * `~/.local/share/opencode/`，不在插件目录内，因此不受影响。
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../global", import.meta.url));
const configRoot =
  process.env.OPENCODE_CONFIG_DIR ??
  path.join(process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"), "opencode");
const target = path.join(configRoot, "plugins", "opencode-cny-cost");

if (!existsSync(source) || !statSync(source).isDirectory()) {
  throw new Error(`源码目录不存在：${source}`);
}
if (path.resolve(target) === path.resolve(source)) {
  throw new Error(`目标目录不能与源码目录相同：${target}`);
}

/**
 * 递归复制目录内容；目标目录不存在时创建，已存在的其他文件原样保留。
 * @param {string} from
 * @param {string} to
 */
function copyDirectory(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(src, dest);
    } else if (entry.isFile()) {
      copyFileSync(src, dest);
    }
  }
}

copyDirectory(source, target);
console.log(`已同步插件到 ${target}`);
