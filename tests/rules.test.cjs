// 兼容 Workers Builds 保存的旧命令。所有构建改为 npm test 后即可移除。
// npm test 只收集 tests/*.test.js，不会再次运行本入口。
require('node:child_process').execSync('npm test', { cwd: __dirname + '/..', stdio: 'inherit' });
