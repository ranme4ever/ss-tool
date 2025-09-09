# SS-Tool - 智能命令行工具 🚀

SS-Tool 是一个基于 Node.js 的智能命令行工具，提供环境变量管理、命令别名、自然语言 shell 交互等功能。

## 功能特性

### 🌍 环境变量管理
- **多环境切换**: 轻松在开发、测试、生产环境间切换
- **变量模板**: 支持环境变量模板化配置
- **一键导出**: 导出环境配置到 .env 文件

### 📝 命令别名系统
- **智能别名**: 创建常用命令的快捷方式
- **参数支持**: 别名支持参数传递 (`ll $1`)
- **自动建议**: 基于使用习惯智能推荐别名

### 🤖 自然语言 Shell
- **智能解析**: 将自然语言转换为 shell 命令
- **交互模式**: 提供友好的交互式 shell 体验
- **命令解释**: 自动解释复杂命令的含义

### 🔌 插件系统
- **动态加载**: 支持热插拔插件
- **扩展性强**: 易于开发和集成新功能
- **社区支持**: 支持第三方插件生态

## 快速开始

### 安装

```bash
# 全局安装
npm install -g ss-tool

# 本地开发
npm install
npm link
```

### 基础使用

```bash
# 查看帮助
ss --help

# 环境管理
ss env list                    # 列出所有环境
ss env switch production       # 切换到生产环境
ss env create staging          # 创建新环境

# 别名管理
ss alias list                  # 列出所有别名
ss alias add ll "ls -la"       # 添加别名
ss ll                          # 使用别名

# 自然语言 shell
ss shell                       # 启动交互模式
ss shell "列出所有文件"        # 直接执行
```

## 详细文档

### 环境变量管理

#### 查看环境
```bash
# 列出所有环境配置
ss env list

# 显示当前环境
ss env current
```

#### 环境切换
```bash
# 切换到指定环境
ss env switch development
ss env use production

# 创建新环境
ss env create test-env
# 交互式创建，可以设置变量
```

#### 设置环境变量
```bash
# 为特定环境设置变量
ss env set development NODE_ENV=production DB_HOST=localhost

# 导出环境到 .env 文件
ss env export development --output .env.local
```

### 命令别名系统

#### 管理别名
```bash
# 添加别名
ss alias add build "npm run build"
ss alias add deploy "npm run build && npm run deploy"

# 使用参数
ss alias add backup "cp -r $1 $1_backup_$(date +%Y%m%d)"
ss backup ./src  # 使用别名

# 列出别名
ss alias list

# 删除别名
ss alias remove build
```

#### 智能别名建议
系统会根据你的命令历史智能推荐常用命令的别名。

### 自然语言 Shell

#### 交互模式
```bash
# 启动交互式 shell
ss shell

# 示例对话:
# 🤖 ss-shell> 列出所有文件
# 💡 解析结果: ls -la
# 是否执行此命令? (Y/n) y
```

#### 直接执行
```bash
# 直接执行自然语言命令
ss shell "显示当前目录"
ss shell "git 提交所有更改"
ss shell "安装项目依赖"
```

#### 支持的命令类型
- **文件操作**: 创建、删除、复制、移动文件和目录
- **Git操作**: 提交、推送、拉取、查看状态
- **系统操作**: 清屏、查看进程、系统信息
- **包管理**: npm/yarn 相关命令
- **网络操作**: ping、curl 等

### 插件系统

#### 使用现有插件
```bash
# 列出插件
ss plugin list

# 安装插件
ss plugin install git-tools

# 启用/禁用插件
ss plugin enable git-tools
ss plugin disable git-tools
```

#### 开发插件

创建新插件模板：
```bash
ss plugin create my-plugin
```

插件文件将创建在 `~/.ss-tool/plugins/my-plugin.js`，包含完整的插件模板：

```javascript
// 插件基类
class Plugin {
  constructor(context) {
    this.config = context.config;
    this.logger = context.logger;
  }

  register(program) {
    // 注册命令
    program
      .command('my-plugin')
      .description('我的插件')
      .action(() => this.execute());
  }

  async execute() {
    console.log('执行我的插件');
  }
}

export default Plugin;
```

## 配置文件

### 配置文件位置
- **全局配置**: `~/.ss-tool/config.json`
- **项目配置**: `.ssrc.json` 或 `package.json` 中的 `"ss"` 字段

### 配置示例

```json
{
  "env": {
    "current": "development",
    "profiles": {
      "development": {
        "name": "开发环境",
        "vars": {
          "NODE_ENV": "development",
          "DEBUG": "true",
          "API_URL": "http://localhost:3000"
        }
      },
      "production": {
        "name": "生产环境",
        "vars": {
          "NODE_ENV": "production",
          "DEBUG": "false",
          "API_URL": "https://api.example.com"
        }
      }
    }
  },
  "aliases": {
    "ll": "ls -la",
    "dev": "npm run dev",
    "build": "npm run build",
    "deploy": "npm run deploy"
  },
  "plugins": ["git-tools", "docker-helpers"],
  "shell": {
    "interactive": true,
    "history": 1000,
    "safeMode": true
  }
}
```

## 高级用法

### 环境变量模板
```bash
# 创建带变量的环境
ss env create production
# 设置变量
ss env set production API_KEY=$API_KEY DB_URL=$DB_URL
```

### 批量操作
```bash
# 批量设置别名
ss alias add dev "npm run dev"
ss alias add build "npm run build"
ss alias add test "npm run test"

# 批量切换环境
ss env switch development && ss alias run dev
```

### 插件开发最佳实践

1. **命名规范**: 使用 `ss-plugin-{name}` 格式
2. **错误处理**: 提供友好的错误信息
3. **配置支持**: 使用 this.config 获取用户配置
4. **日志记录**: 使用 this.logger 记录日志

## 故障排除

### 常见问题

1. **命令找不到**
   ```bash
   # 确保已全局安装
   npm list -g ss-tool
   
   # 重新安装
   npm install -g ss-tool
   ```

2. **权限问题**
   ```bash
   # 使用管理员权限安装（macOS/Linux）
   sudo npm install -g ss-tool
   
   # Windows 使用管理员权限的 PowerShell
   npm install -g ss-tool
   ```

3. **配置文件损坏**
   ```bash
   # 重置配置
   rm ~/.ss-tool/config.json
   ss env list  # 自动创建默认配置
   ```

## 开发指南

### 本地开发

```bash
# 克隆项目
git clone <repository-url>
cd ss-tool

# 安装依赖
npm install

# 本地链接测试
npm link

# 运行测试
npm test

# 开发模式
npm run dev
```

### 发布新版本

```bash
# 更新版本
npm version patch|minor|major

# 发布到npm
npm publish
```

## 贡献指南

欢迎贡献代码！请遵循以下步骤：

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

## 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

## 支持

如有问题，请：
- 创建 GitHub Issue
- 查看 [故障排除](#故障排除) 部分
- 检查配置文件的完整性