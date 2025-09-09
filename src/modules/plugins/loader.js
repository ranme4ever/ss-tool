import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import fs from 'fs/promises';
import path from 'path';
import { homedir } from 'os';

export class PluginModule {
  constructor(cli) {
    this.cli = cli;
    this.config = cli.config;
    this.plugins = new Map();
    this.pluginDir = path.join(homedir(), '.ss', 'plugins');
    this.initPluginDir();
  }

  async initPluginDir() {
    try {
      await fs.mkdir(this.pluginDir, { recursive: true });
    } catch (error) {
      console.error('创建插件目录失败:', error.message);
    }
  }

  register(program) {
    const pluginCmd = program
      .command('plugin')
      .description('插件管理');

    pluginCmd
      .command('list')
      .alias('ls')
      .description('列出所有插件')
      .action(() => this.listPlugins());

    pluginCmd
      .command('install <name>')
      .description('安装插件')
      .action((name) => this.installPlugin(name));

    pluginCmd
      .command('remove <name>')
      .alias('rm')
      .description('移除插件')
      .action((name) => this.removePlugin(name));

    pluginCmd
      .command('create <name>')
      .description('创建新插件模板')
      .action((name) => this.createPluginTemplate(name));

    pluginCmd
      .command('enable <name>')
      .description('启用插件')
      .action((name) => this.enablePlugin(name));

    pluginCmd
      .command('disable <name>')
      .description('禁用插件')
      .action((name) => this.disablePlugin(name));

    pluginCmd
      .command('reload')
      .description('重新加载所有插件')
      .action(() => this.reloadPlugins());

    // 加载已启用的插件
    this.loadEnabledPlugins(program);
  }

  async loadEnabledPlugins(program) {
    const enabledPlugins = this.config.get('plugins', []);
    
    for (const pluginName of enabledPlugins) {
      try {
        await this.loadPlugin(pluginName, program);
      } catch (error) {
        console.error(chalk.red(`❌ 加载插件 ${pluginName} 失败:`), error.message);
      }
    }
  }

  async loadPlugin(pluginName, program) {
    const pluginPath = path.join(this.pluginDir, `${pluginName}.js`);
    
    try {
      await fs.access(pluginPath);
      
      // 动态导入插件
      const pluginModule = await import(pluginPath);
      const PluginClass = pluginModule.default || pluginModule;
      
      const plugin = new PluginClass({
        config: this.config,
        logger: this.cli.logger,
        pluginDir: this.pluginDir
      });

      this.plugins.set(pluginName, plugin);
      
      // 注册插件命令
      if (plugin.register) {
        plugin.register(program);
      }

      console.log(chalk.green(`✅ 插件加载成功: ${pluginName}`));
      
    } catch (error) {
      throw new Error(`插件文件不存在或加载失败: ${error.message}`);
    }
  }

  async listPlugins() {
    try {
      const files = await fs.readdir(this.pluginDir);
      const plugins = files.filter(f => f.endsWith('.js')).map(f => f.replace('.js', ''));
      const enabled = this.config.get('plugins', []);

      if (plugins.length === 0) {
        console.log(chalk.yellow('⚠️  暂无插件'));
        return;
      }

      console.log(chalk.blue('\n🔌 插件列表:\n'));
      
      plugins.forEach(plugin => {
        const isEnabled = enabled.includes(plugin);
        const status = isEnabled ? chalk.green('✅ 已启用') : chalk.red('❌ 已禁用');
        console.log(`  ${chalk.white(plugin.padEnd(20))} ${status}`);
      });

    } catch (error) {
      console.error(chalk.red('❌ 获取插件列表失败:'), error.message);
    }
  }

  async installPlugin(pluginName) {
    // 这里可以实现从npm或git安装插件
    console.log(chalk.blue(`📦 正在安装插件: ${pluginName}`));
    
    // 模拟安装过程
    const pluginPath = path.join(this.pluginDir, `${pluginName}.js`);
    
    const template = this.getPluginTemplate(pluginName);
    
    try {
      await fs.writeFile(pluginPath, template);
      
      const enabledPlugins = this.config.get('plugins', []);
      if (!enabledPlugins.includes(pluginName)) {
        enabledPlugins.push(pluginName);
        this.config.set('plugins', enabledPlugins);
        await this.config.save();
      }

      console.log(chalk.green(`✅ 插件 ${pluginName} 安装完成`));
      
    } catch (error) {
      console.error(chalk.red(`❌ 安装失败: ${error.message}`));
    }
  }

  async removePlugin(pluginName) {
    const enabledPlugins = this.config.get('plugins', []);
    const pluginPath = path.join(this.pluginDir, `${pluginName}.js`);

    try {
      await fs.access(pluginPath);
      
      const { confirmed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'confirmed',
          message: `确定要移除插件 ${pluginName} 吗?`,
          default: false
        }
      ]);

      if (confirmed) {
        await fs.unlink(pluginPath);
        
        // 从启用列表中移除
        const updatedPlugins = enabledPlugins.filter(p => p !== pluginName);
        this.config.set('plugins', updatedPlugins);
        await this.config.save();

        this.plugins.delete(pluginName);
        console.log(chalk.green(`✅ 插件 ${pluginName} 已移除`));
      }
    } catch (error) {
      console.error(chalk.red(`❌ 移除失败: ${error.message}`));
    }
  }

  async createPluginTemplate(name) {
    const pluginPath = path.join(this.pluginDir, `${name}.js`);
    
    try {
      await fs.access(pluginPath);
      console.error(chalk.red(`❌ 插件 ${name} 已存在`));
      return;
    } catch {
      // 文件不存在，继续创建
    }

    const template = this.getPluginTemplate(name);
    await fs.writeFile(pluginPath, template);
    
    console.log(chalk.green(`✅ 插件模板 ${name} 已创建`));
    console.log(chalk.gray(`路径: ${pluginPath}`));
  }

  async enablePlugin(pluginName) {
    const enabledPlugins = this.config.get('plugins', []);
    
    if (enabledPlugins.includes(pluginName)) {
      console.log(chalk.yellow(`⚠️ 插件 ${pluginName} 已启用`));
      return;
    }

    const pluginPath = path.join(this.pluginDir, `${pluginName}.js`);
    
    try {
      await fs.access(pluginPath);
      
      enabledPlugins.push(pluginName);
      this.config.set('plugins', enabledPlugins);
      await this.config.save();

      console.log(chalk.green(`✅ 插件 ${pluginName} 已启用`));
      
    } catch (error) {
      console.error(chalk.red(`❌ 插件文件不存在: ${pluginName}`));
    }
  }

  async disablePlugin(pluginName) {
    const enabledPlugins = this.config.get('plugins', []);
    
    if (!enabledPlugins.includes(pluginName)) {
      console.log(chalk.yellow(`⚠️ 插件 ${pluginName} 未启用`));
      return;
    }

    const updatedPlugins = enabledPlugins.filter(p => p !== pluginName);
    this.config.set('plugins', updatedPlugins);
    await this.config.save();

    this.plugins.delete(pluginName);
    console.log(chalk.green(`✅ 插件 ${pluginName} 已禁用`));
  }

  async reloadPlugins() {
    console.log(chalk.blue('🔄 重新加载插件...'));
    this.plugins.clear();
    
    // 重新注册主程序的所有插件
    const enabledPlugins = this.config.get('plugins', []);
    
    for (const pluginName of enabledPlugins) {
      try {
        await this.loadPlugin(pluginName, this.cli.program);
      } catch (error) {
        console.error(chalk.red(`❌ 重载插件 ${pluginName} 失败:`), error.message);
      }
    }
    
    console.log(chalk.green('✅ 插件重载完成'));
  }

  getPluginTemplate(name) {
    return `// ${name} 插件
// 插件基类定义
class Plugin {
  constructor(context) {
    this.context = context;
    this.config = context.config;
    this.logger = context.logger;
  }

  async init() {
    // 插件初始化逻辑
    console.log('${name} 插件已初始化');
  }

  register(program) {
    // 注册插件命令
    program
      .command('${name}')
      .description('${name} 插件命令')
      .action(async () => {
        await this.execute();
      });

    // 可以添加更多子命令
    program
      .command('${name}:info')
      .description('显示${name}插件信息')
      .action(() => {
        console.log('${name} 插件信息');
      });
  }

  async execute(args = []) {
    // 插件主逻辑
    console.log('执行 ${name} 插件');
    console.log('参数:', args);
  }

  async cleanup() {
    // 插件清理逻辑
    console.log('${name} 插件清理');
  }
}

export default Plugin;`;
  }

  getPlugin(name) {
    return this.plugins.get(name);
  }

  getAllPlugins() {
    return Array.from(this.plugins.keys());
  }
}