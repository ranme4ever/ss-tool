import { Command } from 'commander';
import chalk from 'chalk';
import { EnvModule } from '../modules/env/manager.js';
import { AliasModule } from '../modules/alias/registry.js';
import { ShellModule } from '../modules/shell/parser.js';
import { PluginModule } from '../modules/plugins/loader.js';
import { SyncModule } from '../modules/sync/index.js';
import { ConfigManager } from './config.js';
import { Logger } from '../utils/logger.js';
import { getVersion } from '../utils/version.js';

export class CLI {
  constructor() {
    this.program = new Command();
    this.logger = new Logger();
    this.config = new ConfigManager();
    this.modules = new Map();
    
    this.setupProgram();
    this.registerModules();
  }

  setupProgram() {
    this.program
      .name('ss')
      .description('智能命令行工具 - 环境变量管理、命令别名、自然语言shell')
      .version(getVersion());

    // 全局帮助
    this.program
      .option('-v, --verbose', '显示详细信息')
      .option('-d, --debug', '调试模式');
  }

  registerModules() {
    // 注册核心模块
    this.modules.set('env', new EnvModule(this));
    this.modules.set('alias', new AliasModule(this));
    this.modules.set('shell', new ShellModule(this));
    this.modules.set('plugins', new PluginModule(this));
    this.modules.set('sync', new SyncModule(this));

    // 让每个模块注册自己的命令
    for (const [name, module] of this.modules) {
      module.register(this.program);
    }

    // 添加默认的shell命令
    this.program
      .command('shell')
      .description('启动自然语言shell交互模式')
      .action(async () => {
        const shell = this.modules.get('shell');
        await shell.startInteractive();
      });

    // 支持直接环境切换: ss env_name
    this.program
      .argument('[env_name]', '环境名称或命令')
      .argument('[command...]', '附加命令参数')
      .action(async (envName, command) => {
        if (!envName) {
          // 没有参数时显示帮助
          this.program.help();
        } else if (!command || command.length === 0) {
          // 检查是否为环境名称
          const envManager = this.modules.get('env');
          const envConfig = this.config.get('env', {});
          const profiles = envConfig.profiles || {};
          
          if (profiles[envName]) {
            await envManager.switchEnvironment(envName);
          } else {
            // 如果是命令则执行
            const shell = this.modules.get('shell');
            await shell.execute(envName);
          }
        } else if (envName && command && command.length > 0) {
          // 合并所有参数作为命令
          const fullCommand = [envName, ...command].join(' ');
          const shell = this.modules.get('shell');
          await shell.execute(fullCommand);
        }
      });
  }

  async run(argv) {
    try {
      await this.config.load();
      
      if (argv.includes('--debug')) {
        this.logger.setLevel('debug');
      }
      
      await this.program.parseAsync(argv);
    } catch (error) {
      console.error(chalk.red('❌ 错误:'), error.message);
      if (argv.includes('--debug')) {
        console.error(error.stack);
      }
      process.exit(1);
    }
  }

  getModule(name) {
    return this.modules.get(name);
  }
}