import log4js, { Configuration } from 'log4js';

const logger = log4js.getLogger();

const defaultConfig: Configuration = {
  appenders: { console: { type: 'console' } },
  categories: { default: { appenders: ['console'], level: 'all' } }
};

function initializeLogger(config: Configuration = defaultConfig) {
  log4js.configure(config);

  console.trace = (...message) => logger.trace(...message);
  console.debug = (...message) => logger.debug(...message);
  console.log = (...message) => logger.info(...message);
  console.info = (...message) => logger.info(...message);
  console.warn = (...message) => logger.warn(...message);
  console.error = (...message) => logger.error(...message);
}

export { initializeLogger };
