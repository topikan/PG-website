# Сгенерировано deploy/caddy.sh — правки вносить в deploy/Caddyfile.tpl
gorodensky.net {
	encode zstd gzip

	request_body {
		max_size 45MB
	}

	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "strict-origin-when-cross-origin"
		Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
		Content-Security-Policy "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"
		-Server
		__ROBOTS__
	}

	__GATE__

	# картинки из админки: только файлы вида <хеш>.webp|jpg|png
	handle_path /media/img/* {
		root * /srv/pg-media/img
		@bad not path_regexp ^/[a-f0-9]{32}\.(webp|jpg|png)$
		respond @bad 404
		header Cache-Control "public, max-age=31536000, immutable"
		file_server
	}

	handle {
		reverse_proxy 127.0.0.1:3000
	}
}

www.gorodensky.net {
	redir https://gorodensky.net{uri} permanent
}
