import winston from 'winston';
import chalk from 'chalk';
import { join } from 'path';
import { homedir } from 'os';
import { mkdirSync, existsSync } from 'fs';

const customFormat = winston.format.combine(
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const colorize = {
      error: chalk.red,
      warn: chalk.yellow,
      info: chalk.blue,
      debug: chalk.gray,
      verbose: chalk.cyan
    };

    const coloredLevel = colorize[level](level.toUpperCase());
    const coloredTimestamp = chalk.gray(timestamp);
    
    let output = `${coloredTimestamp} ${coloredLevel}: ${message}`;
    
    if (Object.keys(meta).length > 0) {
      output += ` ${chalk.gray(JSON.stringify(meta))}`;
    }
    
    return output;
  })
);

export class Logger {
  constructor() {
    // 确保 .ss 目录存在
    const logDir = join(homedir(), '.ss');
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }

    this.logger = winston.createLogger({
      level: 'info',
      format: customFormat,
      transports: [
        new winston.transports.Console(),
        new winston.transports.File({ 
          filename: join(logDir, 'ss-tool.log'),
          format: winston.format.json()
        })
      ]
    });
  }

  setLevel(level) {
    this.logger.level = level;
  }

  error(message, meta) {
    this.logger.error(message, meta);
  }

  warn(message, meta) {
    this.logger.warn(message, meta);
  }

  info(message, meta) {
    this.logger.info(message, meta);
  }

  debug(message, meta) {
    this.logger.debug(message, meta);
  }

  verbose(message, meta) {
    this.logger.verbose(message, meta);
  }

  // 便捷的CLI输出方法
  success(message) {
    console.log(chalk.green('✅'), message);
  }

  warning(message) {
    console.log(chalk.yellow('⚠️'), message);
  }

  tip(message) {
    console.log(chalk.blue('💡'), message);
  }

  command(command, description) {
    console.log(chalk.cyan('$'), chalk.white(command), chalk.gray(description || ''));
  }
}