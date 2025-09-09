import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { writeFileSync, existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export class EnvModule {
  constructor(cli) {
    this.cli = cli;
    this.config = cli.config;
  }

  register(program) {
    const envCmd = program
      .command('env')
      .description('环境变量管理');

    envCmd
      .command('list')
      .alias('ls')
      .description('列出所有环境配置')
      .action(() => this.listEnvironments());

    envCmd
      .command('use <environment>')
      .description('切换到指定环境')
      .option('--eval', '以eval模式输出source命令')
      .action((environment, options) => {
        if (options.eval) {
          this.switchEnvironmentEval(environment);
        } else {
          this.switchEnvironment(environment);
        }
      });

    envCmd
      .command('add <environment>')
      .description('创建新环境')
      .action((environment) => this.createEnvironment(environment));

    envCmd
      .command('rm <environment>')
      .description('删除环境')
      .action((environment) => this.removeEnvironment(environment));

    envCmd
      .command('current')
      .description('显示当前环境')
      .action(() => this.showCurrent());

    envCmd
      .command('set <environment> <key=value...>')
      .description('设置环境变量')
      .action((environment, vars) => this.setVariables(environment, vars));

    envCmd
      .command('export <environment>')
      .description('导出环境配置到 .env 文件')
      .option('-o, --output <file>', '输出文件', '.env')
      .action((environment, options) => this.exportEnvironment(environment, options));
  }

  listEnvironments() {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    
    if (Object.keys(profiles).length === 0) {
      console.log(chalk.yellow('⚠️  暂无环境配置'));
      console.log(chalk.gray('使用 "ss env create <name>" 创建环境'));
      return;
    }

    const current = envConfig.current;
    
    console.log(chalk.blue('\n🌍 环境配置列表:\n'));
    
    Object.entries(profiles).forEach(([name, profile]) => {
      const isCurrent = name === current;
      const marker = isCurrent ? chalk.green('→') : ' ';
      const nameColor = isCurrent ? chalk.green : chalk.white;
      
      console.log(`${marker} ${nameColor(name)} ${isCurrent ? '(当前)' : ''}`);
      
      if (profile.name && profile.name !== name) {
        console.log(`  ${chalk.gray('描述:')} ${profile.name}`);
      }
      
      if (profile.vars && Object.keys(profile.vars).length > 0) {
        const varCount = Object.keys(profile.vars).length;
        console.log(`  ${chalk.blue('环境变量:')} ${chalk.gray(`(${varCount} 个)`)}`);
        
        // 显示所有变量
        Object.entries(profile.vars).forEach(([key, value]) => {
          const displayValue = String(value);
          const paddedKey = key.padEnd(20);
          console.log(`    ${chalk.cyan(paddedKey)} = ${chalk.yellow(displayValue)}`);
        });
      } else {
        console.log(`  ${chalk.gray('环境变量:')} 无`);
      }
      console.log();
    });
  }

  async switchEnvironment(environment) {
    const envConfig = this.config.get('env');
    
    if (!envConfig.profiles || !envConfig.profiles[environment]) {
      console.error(chalk.red(`❌ 环境 "${environment}" 不存在`));
      console.log(chalk.gray('使用 "ss env create" 创建新环境'));
      return;
    }

    const profile = envConfig.profiles[environment];
    const dimension = profile.dimension || 'default';
    
    // 更新当前环境
    this.config.set('env.current', environment);
    await this.config.save();

    // 创建或更新 ~/.ssrc 文件，按维度覆盖
    await this.updateSsrcFile(environment, profile.vars || {}, dimension);

    console.log(chalk.green(`✅ 已切换到环境: ${environment}`));
    console.log(chalk.blue(`维度: ${dimension}`));
    
    if (profile.name) {
      console.log(chalk.blue(`描述: ${profile.name}`));
    }
    
    console.log(chalk.gray('已设置的环境变量:'));
    Object.entries(profile.vars || {}).forEach(([key, value]) => {
      console.log(`  ${key}=${value}`);
    });
    
    // 提供多种方式实现自动source
    const shell = process.env.SHELL || '/bin/zsh';
    const shellName = shell.split('/').pop();
    
    console.log(chalk.blue('\n💡 环境变量已更新，选择以下任一方式生效:'));
    
    // 方式1：直接source
    console.log(chalk.yellow('  source ~/.ssrc'));
    
    // 方式2：使用eval实现自动source（推荐）
    console.log(chalk.blue('\n💡 自动生效（推荐）:'));
    console.log(chalk.yellow('  eval $(ss env use ' + environment + ')'));
    
    // 方式3：一键配置永久自动生效
    const shellConfig = shellName === 'bash' ? '~/.bashrc' : '~/.zshrc';
    console.log(chalk.blue('\n💡 一键配置永久自动生效（只需执行一次）:'));
    console.log(chalk.yellow(`  echo 'source ~/.ssrc' >> ${shellConfig} && source ${shellConfig}`));
    
    // 检测是否支持eval方式
    if (process.stdout.isTTY) {
      // 如果是交互式终端，可以输出source命令供eval使用
      console.log(`source ~/.ssrc`);
    }
  }

  showCurrent() {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    const current = envConfig.current;
    
    if (Object.keys(profiles).length === 0) {
      console.log(chalk.yellow('⚠️  暂无环境配置'));
      console.log(chalk.gray('使用 "ss env create <name>" 创建环境'));
      return;
    }

    console.log(chalk.blue(`\n🎯 当前环境: ${chalk.green(current || '未设置')}`));
    
    console.log(chalk.blue('\n所有环境:'));
    Object.keys(profiles).forEach(name => {
      const marker = name === current ? chalk.green('→') : ' ';
      console.log(`  ${marker} ${name}`);
    });
    
    if (current && profiles[current]) {
      console.log(chalk.gray('\n当前环境变量:'));
      const vars = profiles[current].vars || {};
      Object.entries(vars).forEach(([key, value]) => {
        console.log(`  ${key}=${value}`);
      });
    }

    // 检查.ssrc.sh是否存在
    const ssrcPath = join(homedir(), '.ssrc.sh');
    if (existsSync(ssrcPath)) {
      console.log(chalk.blue('\n💡 环境变量文件: ~/.ssrc.sh 已就绪'));
      if (current) {
        console.log(chalk.gray('  执行 "source ~/.ssrc.sh" 使环境变量生效'));
      }
    } else {
      console.log(chalk.yellow('\n⚠️  环境变量文件: ~/.ssrc.sh 未创建'));
      console.log(chalk.gray('  使用 "ss env switch <环境名>" 创建并激活环境'));
    }
  }

  async createEnvironment(environment) {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    
    if (profiles[environment]) {
      console.error(chalk.red(`❌ 环境 "${environment}" 已存在`));
      return;
    }

    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'description',
        message: '环境描述:',
        default: environment
      },
      {
        type: 'confirm',
        name: 'addVars',
        message: '是否添加环境变量?',
        default: true
      }
    ]);

    let newProfile = {
      name: answers.description,
      vars: {}
    };

    if (answers.addVars) {
      const { vars } = await inquirer.prompt([
        {
          type: 'input',
          name: 'vars',
          message: '环境变量 (格式: KEY=value, 多个用逗号分隔):',
          filter: (input) => {
            const vars = {};
            input.split(',').forEach(pair => {
              const [key, ...valueParts] = pair.trim().split('=');
              if (key && valueParts.length > 0) {
                vars[key.trim()] = valueParts.join('=').trim();
              }
            });
            return vars;
          }
        }
      ]);
      newProfile.vars = vars;
    }

    profiles[environment] = newProfile;
    this.config.set('env.profiles', profiles);
    
    // 如果是第一个环境，设置为当前环境
    if (!this.config.get('env.current')) {
      this.config.set('env.current', environment);
      await this.updateSsrcFile(environment, newProfile.vars || {});
    }
    
    await this.config.save();
    console.log(chalk.green(`✅ 环境 "${environment}" 已创建`));
  }

  async setVariables(environment, vars) {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    
    if (!profiles[environment]) {
      console.error(chalk.red(`❌ 环境 "${environment}" 不存在`));
      return;
    }

    const variables = {};
    vars.forEach(varStr => {
      const [key, ...valueParts] = varStr.split('=');
      if (key && valueParts.length > 0) {
        variables[key] = valueParts.join('=');
      }
    });

    // 更新环境变量
    profiles[environment].vars = {
      ...profiles[environment].vars,
      ...variables
    };

    this.config.set('env.profiles', profiles);
    await this.config.save();
    
    // 如果当前设置的是当前激活的环境，更新.ssrc.sh
    if (this.config.get('env.current') === environment) {
      await this.updateSsrcFile(environment, profiles[environment].vars || {});
    }
    
    console.log(chalk.green(`✅ 环境变量已更新: ${environment}`));
    
    // 显示更新后的变量
    console.log(chalk.gray('更新后的变量:'));
    Object.entries(profiles[environment].vars || {}).forEach(([key, value]) => {
      console.log(`  ${key}=${value}`);
    });
    
    if (this.config.get('env.current') === environment) {
      console.log(chalk.blue('\n💡 执行以下命令使环境变量生效:'));
      console.log(chalk.yellow('  source ~/.ssrc.sh'));
    }
  }

  async removeEnvironment(environment) {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    
    if (!profiles[environment]) {
      console.error(chalk.red(`❌ 环境 "${environment}" 不存在`));
      return;
    }

    const { confirmed } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirmed',
        message: `确定要删除环境 "${environment}" 吗?`,
        default: false
      }
    ]);

    if (confirmed) {
      delete profiles[environment];
      
      // 如果是当前环境，清空当前环境
      if (this.config.get('env.current') === environment) {
        this.config.set('env.current', null);
      }
      
      this.config.set('env.profiles', profiles);
      await this.config.save();
      console.log(chalk.green(`✅ 环境 "${environment}" 已删除`));
    }
  }

async updateSsrcFile(environment, vars, dimension = 'default') {
    const ssrcPath = join(homedir(), '.ssrc');
    
    // 读取当前文件内容，保留其他维度的变量和别名配置
    let existingContent = '';
    try {
      const fs = await import('fs');
      existingContent = fs.readFileSync(ssrcPath, 'utf8');
    } catch (error) {
      // 文件不存在，创建新的
    }

    // 解析现有内容，按维度分组
    const dimensionSections = this.parseSsrcByDimension(existingContent);
    
    // 提取别名配置
    const aliasContent = this.extractAliasContent(existingContent);
    
    // 更新当前维度的变量
    dimensionSections[dimension] = {
      environment,
      vars,
      timestamp: new Date().toLocaleString()
    };

    // 重新构建文件内容
    let newContent = `# SS-Tool 环境变量配置文件
# 由 ss env 命令自动生成，请勿手动编辑

`;

    // 添加所有维度的环境变量
    Object.entries(dimensionSections).forEach(([dim, data]) => {
      if (data.vars && Object.keys(data.vars).length > 0) {
        newContent += `# 维度: ${dim} (环境: ${data.environment})\n`;
        Object.entries(data.vars).forEach(([key, value]) => {
          newContent += `export ${key}="${value}"\n`;
        });
        newContent += '\n';
      }
    });

    newContent += `# 当前激活的环境\nexport SS_CURRENT_ENV="${environment}"\nexport SS_CURRENT_DIMENSION="${dimension}"\n`;

    // 保留别名配置
    if (aliasContent.trim()) {
      newContent += '\n' + aliasContent;
    }

    writeFileSync(ssrcPath, newContent);
    

    // 检查并更新 .zshrc
    await this.updateZshrc();
  }

  // 提取别名配置内容
  extractAliasContent(content) {
    const lines = content.split('\n');
    let aliasContent = '';
    let inAliasSection = false;
    
    for (const line of lines) {
      if (line.includes('# SS-Tool 别名配置')) {
        inAliasSection = true;
        aliasContent += line + '\n';
        continue;
      }
      
      if (inAliasSection) {
        aliasContent += line + '\n';
        // 如果遇到非注释、非alias、非空行，说明别名部分结束
        if (line.trim() && !line.startsWith('#') && !line.startsWith('alias ') && !line.includes('alias ')) {
          break;
        }
      }
    }
    
    return aliasContent;
  }

  parseSsrcByDimension(content) {
    const sections = {};
    const lines = content.split('\n');
    let currentDimension = 'default';
    
    for (const line of lines) {
      const dimMatch = line.match(/^# 维度: (\w+) \((环境: .*)\)/);
      if (dimMatch) {
        currentDimension = dimMatch[1];
        if (!sections[currentDimension]) {
          sections[currentDimension] = { vars: {} };
        }
        continue;
      }

      const exportMatch = line.match(/^export (\w+)="([^"]*)"/);
      if (exportMatch && sections[currentDimension]) {
        sections[currentDimension].vars[exportMatch[1]] = exportMatch[2];
      }
    }
    
    return sections;
  }

  async updateZshrc() {
    const zshrcPath = join(homedir(), '.zshrc');
    const ssrcSourceLine = 'source ~/.ssrc';
    
    try {
      const fs = await import('fs');
      let zshrcContent = '';
      
      try {
        zshrcContent = fs.readFileSync(zshrcPath, 'utf8');
      } catch (error) {
        // 如果.zshrc不存在，创建它
        zshrcContent = '';
      }

      // 检查是否已经包含.ssrc.sh引用
      if (!zshrcContent.includes(ssrcSourceLine)) {
        const newContent = zshrcContent + 
          `\n# SS-Tool 环境变量配置\n${ssrcSourceLine}\n`;
        fs.writeFileSync(zshrcPath, newContent);
        console.log(chalk.green('✅ 已更新 ~/.zshrc 添加 .ssrc 引用'));
        console.log(chalk.blue('💡 请执行 "source ~/.zshrc" 使配置生效'));
      }
    } catch (error) {
      console.log(chalk.yellow('⚠️  无法自动更新 ~/.zshrc，请手动添加:'));
      console.log(chalk.white(`  echo 'source ~/.ssrc' >> ~/.zshrc`));
    }
  }

  async switchEnvironmentEval(environment) {
    // eval模式：只输出source命令，不产生其他输出
    const envConfig = this.config.get('env');
    
    if (!envConfig.profiles || !envConfig.profiles[environment]) {
      console.error(`echo "❌ 环境 '${environment}' 不存在" >&2`);
      return;
    }

    const profile = envConfig.profiles[environment];
    const dimension = profile.dimension || 'default';
    
    // 更新当前环境
    this.config.set('env.current', environment);
    await this.config.save();

    // 创建或更新 ~/.ssrc.sh 文件，按维度覆盖
    await this.updateSsrcFile(environment, profile.vars || {}, dimension);

    // 只输出source命令，供eval使用
    console.log('source ~/.ssrc');
  }

  exportEnvironment(environment, options) {
    const envConfig = this.config.get('env', {});
    const profiles = envConfig.profiles || {};
    const profile = profiles[environment];
    
    if (!profile) {
      console.error(chalk.red(`❌ 环境 "${environment}" 不存在`));
      return;
    }

    const envContent = Object.entries(profile.vars || {})
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    writeFileSync(options.output, envContent);
    console.log(chalk.green(`✅ 环境配置已导出到: ${options.output}`));
  }
}