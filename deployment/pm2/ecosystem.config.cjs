module.exports = {
    apps: [
        {
            name: "spotify-top-api",
            cwd: "/srv/app/spotify-top-api",
            script: "src/server.js",
            interpreter: "node",
            node_args: "--env-file-if-exists=.env",
            instances: 1,
            exec_mode: "fork",
            autorestart: true,
            max_memory_restart: "1024M",
            out_file: "/var/log/spotify-top-api/spotify-top-api.out.log",
            error_file: "/var/log/spotify-top-api/spotify-top-api.err.log",
            log_date_format: "YYYY-MM-DD HH:mm:ss Z"
        }
    ]
};
