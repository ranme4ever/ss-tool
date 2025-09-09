import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export class ConfigManager {
  constructor() {
    this.config = null;
    this.configPath = null;
    this.globalConfigDir = join(homedir(), ".ss");
    this.globalConfigPath = join(this.globalConfigDir, "config.json");

    this.initGlobalConfig();
  }

  initGlobalConfig() {
    if (!existsSync(this.globalConfigDir)) {
      mkdirSync(this.globalConfigDir, { recursive: true });
    }

    if (!existsSync(this.globalConfigPath)) {
      this.saveGlobalConfig(this.getDefaultConfig());
    }
  }

  getDefaultConfig() {
    return {
      env: {
        current: "default",
        profiles: {
          default: {
            name: "default",
            vars: {},
          },
        },
      },
      aliases: {
        ll: "ls -la",
        "..": "cd ..",
        "...": "cd ../..",
        dev: "npm run dev",
        build: "npm run build",
      },
      plugins: [],
      openai: {
        apiKey: process.env.OPENAI_API_KEY,
        model: "gpt-3.5-turbo",
        maxTokens: 150,
      },
      shell: {
        interactive: true,
        history: 1000,
        safeMode: true,
      },
    };
  }

  async load() {
    try {
      // 加载全局配置
      const globalConfig = JSON.parse(
        readFileSync(this.globalConfigPath, "utf8")
      );

      // 合并配置
      this.config = {
        ...this.getDefaultConfig(),
        ...globalConfig,
      };
      this.configPath = this.globalConfigPath;
    } catch (error) {
      console.warn("⚠️  配置文件加载失败，使用默认配置");
      this.config = this.getDefaultConfig();
    }
  }

  get() {
    return this.config;
  }

  get(key, defaultValue = null) {
    const keys = key.split(".");
    let value = this.config;

    for (const k of keys) {
      if (value && typeof value === "object" && k in value) {
        value = value[k];
      } else {
        return defaultValue;
      }
    }

    return value;
  }

  set(key, value) {
    const keys = key.split(".");
    const lastKey = keys.pop();
    let target = this.config;

    for (const k of keys) {
      if (!(k in target) || typeof target[k] !== "object") {
        target[k] = {};
      }
      target = target[k];
    }

    target[lastKey] = value;
  }

  async save() {
    try {
      writeFileSync(
        this.globalConfigPath,
        JSON.stringify(this.config, null, 2)
      );
    } catch (error) {
      console.error("❌ 配置保存失败:", error.message);
    }
  }

  saveGlobalConfig(config) {
    writeFileSync(this.globalConfigPath, JSON.stringify(config, null, 2));
  }

  getConfigDir() {
    return this.globalConfigDir;
  }
}
