import { Command } from "commander";
import chalk from "chalk";
import { writeFileSync, existsSync, readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

export class SyncModule {
  constructor(cli) {
    this.cli = cli;
    this.config = cli.config;
  }

  register(program) {
    const syncCmd = program
      .command('sync')
      .description('从配置同步环境变量和别名到 ~/.ssrc 文件')
      .option('-f, --force', '强制覆盖 ~/.ssrc 文件，不保留原有内容')
      .option('-d, --dry-run', '显示将要生成的内容，不实际写入文件')
      .action((options) => this.syncConfig(options));
  }

  async syncConfig(options = {}) {
    try {
      console.log(chalk.blue('🔄 开始同步配置到 ~/.ssrc...'));

      // 重新加载配置确保是最新的
      await this.config.load();

      // 生成新的配置文件内容
      const newContent = this.generateSsrcContent(options);

      if (options.dryRun) {
        console.log(chalk.blue('\n📋 将要生成的内容:'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(newContent);
        console.log(chalk.gray('─'.repeat(50)));
        return;
      }

      const ssrcPath = join(homedir(), '.ssrc');
      
      // 备份原始文件（如果不强制覆盖）
      if (!options.force && existsSync(ssrcPath)) {
        this.backupSsrc(ssrcPath);
      }

      // 写入新的配置文件
      writeFileSync(ssrcPath, newContent);

      console.log(chalk.green('✅ 配置同步完成！'));
      console.log(chalk.blue(`📁 配置文件已更新: ${ssrcPath}`));
      console.log(chalk.gray('\n💡 执行以下命令使配置生效:'));
      console.log(chalk.yellow('  source ~/.ssrc'));

      // 检查并更新 shell 配置文件
      await this.updateShellConfig();

    } catch (error) {
      console.error(chalk.red(`❌ 同步失败: ${error.message}`));
      process.exit(1);
    }
  }

  generateSsrcContent(options = {}) {
    let content = '';

    // 添加文件头
    content += `# SS-Tool 配置文件
`;
    content += `# 由 ss sync 命令自动生成，请勿手动编辑
`;
    content += `# 生成时间: ${new Date().toLocaleString()}
`;
    content += `#
`;
    content += `# 此文件包含:
`;
    content += `# 1. 环境变量配置
`;
    content += `# 2. 命令别名配置
`;
    content += `# 3. 当前环境信息
`;
    content += `#
`;
    content += `# 使用方法:
`;
    content += `#   source ~/.ssrc
`;
    content += `#
\n`;

    // 添加环境变量部分
    content += this.generateEnvSection();

    // 添加别名部分
    content += this.generateAliasSection();

    // 添加环境信息
    content += this.generateEnvInfoSection();

    return content;
  }

  generateEnvSection() {
    let content = '';
    content += `# =============================================================================
`;
    content += `# 环境变量配置
`;
    content += `# =============================================================================
`;

    const envConfig = this.config.get('env', {});
    const currentEnv = envConfig.current;
    const profiles = envConfig.profiles || {};

    if (currentEnv && profiles[currentEnv]) {
      const currentProfile = profiles[currentEnv];
      const vars = currentProfile.vars || {};

      content += `# 当前环境: ${currentEnv}
`;
      if (currentProfile.name) {
        content += `# 描述: ${currentProfile.name}\n`;
      }
      content += `#\n`;

      if (Object.keys(vars).length > 0) {
        Object.entries(vars).forEach(([key, value]) => {
          // 转义引号
          const escapedValue = String(value).replace(/"/g, '\\"');
          content += `export ${key}="${escapedValue}"\n`;
        });
      } else {
        content += `# 当前环境暂无环境变量\n`;
      }
    } else {
      content += `# 暂无激活的环境\n`;
    }

    content += `\n`;
    return content;
  }

  generateAliasSection() {
    let content = '';
    content += `# =============================================================================
`;
    content += `# 命令别名配置
`;
    content += `# =============================================================================
`;

    const aliases = this.config.get('aliases', {});

    if (Object.keys(aliases).length > 0) {
      Object.entries(aliases).forEach(([name, command]) => {
        // 转义命令中的特殊字符
        const escapedCommand = command.replace(/"/g, '\\"');
        content += `alias ${name}="${escapedCommand}"\n`;
      });
    } else {
      content += `# 暂无别名配置\n`;
    }

    content += `\n`;
    return content;
  }

  generateEnvInfoSection() {
    let content = '';
    content += `# =============================================================================
`;
    content += `# 环境信息
`;
    content += `# =============================================================================
`;

    const envConfig = this.config.get('env', {});
    const currentEnv = envConfig.current;
    const aliases = this.config.get('aliases', {});

    content += `# 当前激活的环境: ${currentEnv || '未设置'}\n`;
    content += `# 环境数量: ${Object.keys(envConfig.profiles || {}).length}\n`;
    content += `# 别名数量: ${Object.keys(aliases).length}\n`;
    content += `#\n`;
    content += `# 可用环境: ${Object.keys(envConfig.profiles || {}).join(', ') || '无'}\n`;

    return content;
  }

  backupSsrc(ssrcPath) {
    try {
      const backupPath = `${ssrcPath}.backup.${Date.now()}`;
      const content = readFileSync(ssrcPath, 'utf8');
      writeFileSync(backupPath, content);
      console.log(chalk.blue(`💾 已备份原始文件: ${backupPath}`));
    } catch (error) {
      console.warn(chalk.yellow(`⚠️  备份文件失败: ${error.message}`));
    }
  }

  async updateShellConfig() {
    const shell = process.env.SHELL || '/bin/zsh';
    const shellName = shell.split('/').pop();
    const shellConfigPath = join(
      homedir(),
      shellName === 'bash' ? '.bashrc' : '.zshrc'
    );
    const ssrcSourceLine = 'source ~/.ssrc';

    try {
      let shellConfigContent = '';
      
      try {
        shellConfigContent = readFileSync(shellConfigPath, 'utf8');
      } catch (error) {
        // 如果配置文件不存在，创建它
        shellConfigContent = '';
      }

      // 检查是否已经包含 .ssrc 引用
      if (!shellConfigContent.includes(ssrcSourceLine)) {
        const newContent = shellConfigContent + 
          `\n# SS-Tool 配置\n${ssrcSourceLine}\n`;
        writeFileSync(shellConfigPath, newContent);
        console.log(chalk.green(`✅ 已更新 ${shellName === 'bash' ? '~/.bashrc' : '~/.zshrc'} 添加 .ssrc 引用`));
      }
    } catch (error) {
      console.log(chalk.yellow(`⚠️  无法自动更新 shell 配置文件，请手动添加:`));
      console.log(chalk.white(`  echo 'source ~/.ssrc' >> ${shellName === 'bash' ? '~/.bashrc' : '~/.zshrc'}`));
    }
  }
}