
module.exports = {
  apps: [{
    name: 'ranking-dashboard-api',
    cwd: '/var/www/ranking-dashboard/server',
    script: 'server.js',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_memory_restart: '800M',
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '5003'
    }
  }]
}
