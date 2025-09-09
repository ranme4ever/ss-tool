import { Command } from "commander";
import chalk from "chalk";
import inquirer from "inquirer";
import { spawn } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";

export class ShellModule {
  constructor(cli) {
    this.cli = cli;
    this.config = cli.config;
    this.history = [];
    this.historyFile = path.join(os.homedir(), ".ss", "shell-history.json");
    this.loadHistory();
  }

  async loadHistory() {
    try {
      const data = await fs.readFile(this.historyFile, "utf8");
      this.history = JSON.parse(data);
    } catch (error) {
      this.history = [];
    }
  }

  async saveHistory() {
    try {
      await fs.mkdir(path.dirname(this.historyFile), { recursive: true });
      await fs.writeFile(
        this.historyFile,
        JSON.stringify(this.history.slice(-1000), null, 2)
      );
    } catch (error) {
      console.error("保存历史记录失败:", error.message);
    }
  }

  register(program) {
    const shellCmd = program
      .command("shell")
      .description("自然语言shell交互模式")
      .option("-i, --interactive", "交互模式", true)
      .option("-c, --command <cmd>", "执行单条自然语言命令")
      .action(async (options) => {
        if (options.command) {
          await this.execute(options.command);
        } else {
          await this.startInteractive();
        }
      });

    shellCmd
      .command("translate <text>")
      .description("将自然语言转换为shell命令")
      .action(async (text) => {
        const command = await this.naturalToShell(text);
        console.log(chalk.green("🎯 转换结果:"), chalk.white(command));
      });

    shellCmd
      .command("history")
      .description("查看命令历史")
      .option("-n, --number <count>", "显示最近几条", "10")
      .action(async (options) => {
        await this.showHistory(parseInt(options.number));
      });
  }

  async startInteractive() {
    console.log(chalk.blue('\n🚀 SS-Tool 自然语言 Shell (输入 "exit" 退出)\n'));

    while (true) {
      try {
        const { input } = await inquirer.prompt([
          {
            type: "input",
            name: "input",
            message: chalk.cyan("ss-shell"),
            prefix: "🤖",
          },
        ]);

        if (input.toLowerCase() === "exit" || input.toLowerCase() === "quit") {
          console.log(chalk.green("👋 再见!"));
          break;
        }

        if (input.trim()) {
          await this.execute(input);
          this.history.push({
            natural: input,
            timestamp: new Date().toISOString(),
          });
          await this.saveHistory();
        }
      } catch (error) {
        console.error(chalk.red("❌ 错误:"), error.message);
      }
    }
  }

  async execute(naturalText) {
    try {
      console.log(chalk.gray("🔄 正在解析..."));

      const command = await this.naturalToShell(naturalText);

      if (!command) {
        console.log(chalk.yellow("⚠️  无法解析命令"));
        return;
      }

      console.log(chalk.blue("💡 解析结果:"), chalk.white(command));

      const { shouldExecute } = await inquirer.prompt([
        {
          type: "confirm",
          name: "shouldExecute",
          message: "是否执行此命令?",
          default: true,
        },
      ]);

      if (shouldExecute) {
        await this.executeCommand(command);
      }
    } catch (error) {
      console.error(chalk.red("❌ 执行失败:"), error.message);
    }
  }

  async naturalToShell(naturalText) {
    // 简单的自然语言到shell命令的映射
    const patterns = [
      // 文件操作
      { pattern: /^列出.*文件$/i, command: "ls -la" },
      { pattern: /^显示.*当前.*目录$/i, command: "pwd" },
      { pattern: /^创建.*文件夹\s+(.+)$/i, command: 'mkdir "$1"' },
      { pattern: /^删除.*文件夹\s+(.+)$/i, command: 'rm -rf "$1"' },
      { pattern: /^复制.*文件\s+(.+)\s+到\s+(.+)$/i, command: 'cp "$1" "$2"' },
      { pattern: /^移动.*文件\s+(.+)\s+到\s+(.+)$/i, command: 'mv "$1" "$2"' },

      // Git操作
      { pattern: /^git.*状态$/i, command: "git status" },
      {
        pattern: /^git.*提交.*所有$/i,
        command: 'git add . && git commit -m "update"',
      },
      { pattern: /^git.*推送$/i, command: "git push" },
      { pattern: /^git.*拉取$/i, command: "git pull" },
      { pattern: /^git.*日志$/i, command: "git log --oneline" },

      // 系统操作
      { pattern: /^清理$/i, command: "clear" },
      { pattern: /^清屏$/i, command: "clear" },
      { pattern: /^显示.*进程$/i, command: "ps aux" },
      { pattern: /^杀死.*进程\s+(\d+)$/i, command: "kill $1" },

      // 网络操作
      { pattern: /^ping\s+(.+)$/i, command: 'ping "$1"' },
      { pattern: /^curl.*获取\s+(.+)$/i, command: 'curl "$1"' },

      // 包管理
      { pattern: /^安装.*依赖$/i, command: "npm install" },
      { pattern: /^运行.*开发服务器$/i, command: "npm run dev" },
      { pattern: /^构建.*项目$/i, command: "npm run build" },
      { pattern: /^运行.*测试$/i, command: "npm test" },

      // 文件内容
      { pattern: /^查看.*文件\s+(.+)$/i, command: 'cat "$1"' },
      { pattern: /^编辑.*文件\s+(.+)$/i, command: 'nano "$1"' },
      { pattern: /^搜索.*文件.*包含\s+(.+)$/i, command: 'grep -r "$1" .' },
    ];

    // 优先匹配精确模式
    for (const { pattern, command } of patterns) {
      const match = naturalText.match(pattern);
      if (match) {
        let result = command;
        for (let i = 1; i < match.length; i++) {
          result = result.replace(new RegExp(`\\$${i}`, "g"), match[i]);
        }
        return result;
      }
    }

    // 更复杂的自然语言处理
    return await this.advancedParse(naturalText);
  }

  async advancedParse(text) {
    // 这里可以集成OpenAI API或其他NLP服务
    // 目前使用简单的关键词匹配和模板替换

    const keywords = {
      列出: "ls",
      显示: "cat",
      创建: "touch",
      删除: "rm",
      复制: "cp",
      移动: "mv",
      查找: "find",
      搜索: "grep",
      安装: "npm install",
      运行: "npm run",
      构建: "npm run build",
      测试: "npm test",
      提交: "git commit",
      推送: "git push",
      拉取: "git pull",
      状态: "git status",
      日志: "git log",
    };

    // 简单的关键词替换
    let command = text.toLowerCase();

    for (const [keyword, shellCmd] of Object.entries(keywords)) {
      if (command.includes(keyword.toLowerCase())) {
        // 提取参数
        const args = text.replace(new RegExp(keyword, "gi"), "").trim();
        return `${shellCmd} ${args}`.trim();
      }
    }

    return null;
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      console.log(chalk.gray(`$ ${command}`));

      const child = spawn("sh", ["-c", command], {
        stdio: "inherit",
        shell: true,
      });

      child.on("close", (code) => {
        if (code === 0) {
          console.log(chalk.green("✅ 执行完成"));
          resolve();
        } else {
          reject(new Error(`命令退出码: ${code}`));
        }
      });

      child.on("error", reject);
    });
  }

  async showHistory(count = 10) {
    const recent = this.history.slice(-count);

    if (recent.length === 0) {
      console.log(chalk.yellow("⚠️  暂无历史记录"));
      return;
    }

    console.log(chalk.blue(`\n📜 最近 ${recent.length} 条命令历史:\n`));

    recent.forEach((entry, index) => {
      const time = new Date(entry.timestamp).toLocaleTimeString();
      console.log(`  ${chalk.gray(time)} ${entry.natural}`);
    });
  }

  // 交互式命令补全
  async getCompletions(input) {
    const commonCommands = [
      "ls -la",
      "pwd",
      "cd",
      "mkdir",
      "rm",
      "cp",
      "mv",
      "cat",
      "grep",
      "git status",
      "git add",
      "git commit",
      "git push",
      "git pull",
      "npm install",
      "npm run dev",
      "npm run build",
      "npm test",
      "docker ps",
      "docker images",
      "docker-compose up",
    ];

    return commonCommands.filter((cmd) =>
      cmd.toLowerCase().includes(input.toLowerCase())
    );
  }

  // 命令解释功能
  async explainCommand(command) {
    const explanations = {
      "ls -la": "列出当前目录下所有文件和文件夹的详细信息，包括隐藏文件",
      pwd: "显示当前工作目录的完整路径",
      "git status": "显示Git仓库的当前状态，包括修改的文件",
      "npm install": "安装项目依赖包",
      "npm run dev": "启动开发服务器",
      "docker ps": "列出正在运行的Docker容器",
    };

    return explanations[command] || `执行命令: ${command}`;
  }
}
