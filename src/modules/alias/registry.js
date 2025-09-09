import { Command } from "commander";
import chalk from "chalk";
import inquirer from "inquirer";
import { spawn } from "child_process";
import { promisify } from "util";
import { writeFileSync, existsSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const exec = promisify(spawn);

export class AliasModule {
  constructor(cli) {
    this.cli = cli;
    this.config = cli.config;
    this.aliases = new Map();
    this.loadAliases();
  }

  loadAliases() {
    const aliases = this.config.get("aliases", {});
    for (const [name, command] of Object.entries(aliases)) {
      this.aliases.set(name, command);
    }
  }

  register(program) {
    const aliasCmd = program.command("alias").description("命令别名管理");

    aliasCmd
      .command("list")
      .alias("ls")
      .description("列出所有别名")
      .action(() => this.listAliases());

    aliasCmd
      .command("add <name> <command...>")
      .description("添加新别名")
      .action((name, command) => this.addAlias(name, command.join(" ")));

    aliasCmd
      .command("remove <name>")
      .alias("rm")
      .description("删除别名")
      .action((name) => this.removeAlias(name));

    aliasCmd
      .command("run <name> [args...]")
      .description("执行别名命令")
      .action((name, args) => this.runAlias(name, args));

    aliasCmd
      .command("edit <name>")
      .description("编辑别名")
      .action((name) => this.editAlias(name));

    aliasCmd
      .command("sync")
      .description("同步别名到 shell 配置文件")
      .action(() => this.syncAliasesToShell());

    // 注册所有别名作为顶层命令
    this.registerAliases(program);
  }

  registerAliases(program) {
    for (const [name, command] of this.aliases) {
      program
        .command(name)
        .allowUnknownOption()
        .description(`别名: ${command}`)
        .action(async (args, options) => {
          await this.executeAlias(name, args, options);
        });
    }
  }

  listAliases() {
    const aliases = this.config.get("aliases", {});

    if (Object.keys(aliases).length === 0) {
      console.log(chalk.yellow("⚠️  暂无别名配置"));
      return;
    }

    console.log(chalk.blue("\n📝 命令别名列表:\n"));

    Object.entries(aliases).forEach(([name, command]) => {
      console.log(
        `  ${chalk.green(name.padEnd(15))} ${chalk.gray("→")} ${chalk.white(command)}`
      );
    });
    console.log();
  }

  async addAlias(name, command) {
    if (this.aliases.has(name)) {
      const { overwrite } = await inquirer.prompt([
        {
          type: "confirm",
          name: "overwrite",
          message: `别名 "${name}" 已存在，是否覆盖?`,
          default: false,
        },
      ]);

      if (!overwrite) {
        console.log(chalk.gray("❌ 操作已取消"));
        return;
      }
    }

    const aliases = this.config.get("aliases", {});
    aliases[name] = command;

    this.config.set("aliases", aliases);
    await this.config.save();

    this.aliases.set(name, command);

    // 同步别名到 ~/.ssrc
    await this.syncAliasesToShell();

    console.log(chalk.green(`✅ 别名已添加: ${name} → ${command}`));
    console.log(chalk.blue('💡 执行 "source ~/.ssrc" 使命令别名生效'));
  }

  async removeAlias(name) {
    // 重新加载配置，确保是最新的
    await this.config.load();
    this.loadAliases();

    if (!this.aliases.has(name)) {
      console.error(chalk.red(`❌ 别名 "${name}" 不存在`));
      return;
    }

    const { confirmed } = await inquirer.prompt([
      {
        type: "confirm",
        name: "confirmed",
        message: `确定要删除别名 "${name}" 吗?`,
        default: false,
      },
    ]);

    if (confirmed) {
      const aliases = this.config.get("aliases", {});
      delete aliases[name];

      this.config.set("aliases", aliases);
      await this.config.save();

      this.aliases.delete(name);

      // 同步别名到 ~/.ssrc
      await this.syncAliasesToShell();

      console.log(chalk.green(`✅ 别名 "${name}" 已删除`));
      console.log(chalk.blue('💡 执行 "source ~/.ssrc" 使更改生效'));
    }
  }

  async editAlias(name) {
    if (!this.aliases.has(name)) {
      console.error(chalk.red(`❌ 别名 "${name}" 不存在`));
      return;
    }

    const currentCommand = this.aliases.get(name);

    const { newCommand } = await inquirer.prompt([
      {
        type: "input",
        name: "newCommand",
        message: `编辑别名 "${name}":`,
        default: currentCommand,
      },
    ]);

    if (newCommand !== currentCommand) {
      await this.addAlias(name, newCommand);
    } else {
      console.log(chalk.gray("❌ 未做任何修改"));
    }
  }

  async runAlias(name, args = []) {
    if (!this.aliases.has(name)) {
      console.error(chalk.red(`❌ 别名 "${name}" 不存在`));
      return;
    }

    const command = this.aliases.get(name);
    await this.executeAlias(name, args);
  }

  async executeAlias(name, args = []) {
    const command = this.aliases.get(name);
    if (!command) {
      console.error(chalk.red(`❌ 别名 "${name}" 不存在`));
      return;
    }

    // 替换参数占位符
    let finalCommand = command;
    args.forEach((arg, index) => {
      finalCommand = finalCommand.replace(
        new RegExp(`\\$${index + 1}`, "g"),
        arg
      );
    });

    // 处理剩余参数
    const remainingArgs = args.slice(
      (finalCommand.match(/\$\d+/g) || []).length
    );
    if (remainingArgs.length > 0) {
      finalCommand += " " + remainingArgs.join(" ");
    }

    console.log(chalk.blue(`🚀 执行别名: ${name}`));
    console.log(chalk.gray(`命令: ${finalCommand}`));

    try {
      await this.executeCommand(finalCommand);
    } catch (error) {
      console.error(chalk.red(`❌ 执行失败: ${error.message}`));
    }
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      const child = spawn("sh", ["-c", command], {
        stdio: "inherit",
        shell: true,
      });

      child.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`命令退出码: ${code}`));
        }
      });

      child.on("error", reject);
    });
  }

  // 同步别名到 shell 配置文件
  async syncAliasesToShell() {
    const ssrcPath = join(homedir(), ".ssrc");
    const aliases = this.config.get("aliases", {});

    // 读取当前文件内容
    let existingContent = "";
    try {
      const fs = await import("fs");
      existingContent = fs.readFileSync(ssrcPath, "utf8");
    } catch (error) {
      // 文件不存在，创建新的
    }

    // 分离环境变量和别名部分
    const lines = existingContent.split("\n");
    const envSection = [];
    let inAliasSection = false;

    for (const line of lines) {
      if (line.includes("# SS-Tool 别名配置")) {
        inAliasSection = true;
        continue;
      }
      if (inAliasSection && line.startsWith("#")) {
        inAliasSection = false;
      }

      if (!inAliasSection && !line.includes("alias ")) {
        envSection.push(line);
      }
    }

    // 构建新的别名配置
    let newContent = envSection.filter((line) => line.trim() !== "").join("\n");
    if (newContent && !newContent.endsWith("\n")) {
      newContent += "\n";
    }

    newContent += `
# SS-Tool 别名配置
# 由 ss alias 命令自动生成，请勿手动编辑

`;

    // 添加所有别名
    Object.entries(aliases).forEach(([name, command]) => {
      // 转义命令中的特殊字符
      const escapedCommand = command.replace(/"/g, '\\"');
      newContent += `alias ${name}="${escapedCommand}"\n`;
    });

    writeFileSync(ssrcPath, newContent);

    // 检查并更新 .zshrc 或 .bashrc
    await this.updateShellConfig();
  }

  // 更新 shell 配置文件
  async updateShellConfig() {
    const shell = process.env.SHELL || "/bin/zsh";
    const shellName = shell.split("/").pop();
    const shellConfigPath = join(
      homedir(),
      shellName === "bash" ? ".bashrc" : ".zshrc"
    );
    const ssrcSourceLine = "source ~/.ssrc";

    try {
      const fs = await import("fs");
      let shellConfigContent = "";

      try {
        shellConfigContent = fs.readFileSync(shellConfigPath, "utf8");
      } catch (error) {
        // 如果配置文件不存在，创建它
        shellConfigContent = "";
      }

      // 检查是否已经包含 .ssrc 引用
      if (!shellConfigContent.includes(ssrcSourceLine)) {
        const newContent =
          shellConfigContent +
          `\n# SS-Tool 配置
${ssrcSourceLine}\n`;
        fs.writeFileSync(shellConfigPath, newContent);
      }
    } catch (error) {
      // 静默失败，不要求必须有 shell 配置文件
    }
  }

  // 智能别名建议
  async suggestAlias(command) {
    const suggestions = [
      { name: "ll", command: "ls -la" },
      { name: "la", command: "ls -la" },
      { name: "gitlog", command: "git log --oneline --graph --decorate" },
      { name: "gitst", command: "git status" },
      { name: "gitp", command: "git push" },
      { name: "gitpl", command: "git pull" },
      { name: "dev", command: "npm run dev" },
      { name: "build", command: "npm run build" },
      { name: "test", command: "npm test" },
      { name: "start", command: "npm start" },
    ];

    const matching = suggestions.filter(
      (s) => command.includes(s.command) || s.command.includes(command)
    );

    if (matching.length > 0) {
      console.log(chalk.blue("\n💡 建议的别名:"));
      matching.forEach((s) => {
        console.log(`  ${chalk.green(s.name)} → ${s.command}`);
      });

      const { createAlias } = await inquirer.prompt([
        {
          type: "confirm",
          name: "createAlias",
          message: "是否创建这些别名?",
          default: false,
        },
      ]);

      if (createAlias) {
        for (const suggestion of matching) {
          if (!this.aliases.has(suggestion.name)) {
            await this.addAlias(suggestion.name, suggestion.command);
          }
        }
      }
    }
  }
}
